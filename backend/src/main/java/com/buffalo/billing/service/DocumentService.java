package com.buffalo.billing.service;

import com.buffalo.billing.model.*;
import com.buffalo.billing.repo.CompanySettingsRepository;
import com.buffalo.billing.repo.PartRepository;
import com.buffalo.billing.repo.SalesDocumentRepository;
import com.buffalo.billing.security.CurrentUser;
import com.buffalo.billing.web.Dto.DocumentRequest;
import com.buffalo.billing.web.Dto.LineRequest;
import com.buffalo.billing.web.Dto.PaymentRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.util.*;

/**
 * Invoices and quotations.
 *
 * Stock rules:
 *  - A quotation may only contain parts that are currently in stock in the quoted quantity.
 *    It does not take stock off the shelf.
 *  - An invoice takes the parts off the shelf when it is saved. Editing it adjusts stock by the
 *    difference; cancelling or deleting it puts the parts back.
 *  - Service lines (no part, e.g. labour) never touch stock.
 */
@Service
public class DocumentService {

    private static final BigDecimal HUNDRED = new BigDecimal("100");

    private final SalesDocumentRepository documents;
    private final PartRepository parts;
    private final CompanySettingsRepository settingsRepo;
    private final PartService partService;
    private final SettingsService settingsService;

    public DocumentService(SalesDocumentRepository documents, PartRepository parts,
                           CompanySettingsRepository settingsRepo, PartService partService,
                           SettingsService settingsService) {
        this.documents = documents;
        this.parts = parts;
        this.settingsRepo = settingsRepo;
        this.partService = partService;
        this.settingsService = settingsService;
    }

    @Transactional(readOnly = true)
    public List<SalesDocument> list() {
        List<SalesDocument> all = documents.findAllByOrderByCreatedAtDescIdDesc();
        all.forEach(d -> d.getLines().size()); // load lines inside the transaction
        return all;
    }

    @Transactional(readOnly = true)
    public SalesDocument get(Long id) {
        SalesDocument d = find(id);
        d.getLines().forEach(l -> { if (l.getPart() != null) l.getPart().getPartNumber(); });
        return d;
    }

    @Transactional(readOnly = true)
    public Optional<SalesDocument> findInvoiceFromQuote(SalesDocument quote) {
        // Settings can reuse a deleted quote's number. Its invoices have IDs older than the replacement quote.
        return documents.findFirstByTypeAndFromQuoteNumberAndIdGreaterThanOrderByIdDesc(
                DocumentType.INVOICE, quote.getNumber(), quote.getId());
    }

    @Transactional
    public SalesDocument create(DocumentRequest req) {
        return create(req, null);
    }

    private SalesDocument create(DocumentRequest req, SalesDocument sourceQuote) {
        settingsService.ensureExists();
        CompanySettings s = settingsRepo.findForUpdate().orElseThrow();

        SalesDocument d = new SalesDocument();
        d.setType(req.type());
        d.setCreatedBy(CurrentUser.username());
        d.setVatRate(sourceQuote == null ? s.getVatRate() : sourceQuote.getVatRate());
        if (sourceQuote != null) d.setFromQuoteNumber(sourceQuote.getNumber());
        d.setStatus(DocumentStatus.initialFor(req.type()));
        if (req.type() == DocumentType.INVOICE) {
            d.setNumber(s.getNextInvoiceNo());
            s.setNextInvoiceNo(s.getNextInvoiceNo() + 1);
        } else {
            d.setNumber(s.getNextQuoteNo());
            s.setNextQuoteNo(s.getNextQuoteNo() + 1);
        }
        fill(d, req, s, Map.of());
        syncStock(d, Map.of(), "Invoice " + d.getDisplayNumber());
        return documents.save(d);
    }

    @Transactional
    public SalesDocument update(Long id, DocumentRequest req) {
        SalesDocument d = lockDocument(id);
        if (req.type() != d.getType()) {
            throw new BusinessException("An invoice cannot be changed into a quotation (or the other way round)");
        }
        if (d.getType() == DocumentType.INVOICE && d.getStatus() == DocumentStatus.CANCELLED) {
            throw new BusinessException("Cancelled invoices cannot be edited");
        }
        Map<Long, Integer> before = stockHeld(d);
        fill(d, req, settingsService.get(), usage(d));
        if (!d.getPayments().isEmpty()) {
            if (d.recordedPayments().compareTo(d.getTotal()) > 0) {
                throw new BusinessException("The invoice total cannot be lower than the payments already recorded");
            }
            updatePaymentStatus(d);
        }
        syncStock(d, before, "Invoice " + d.getDisplayNumber() + " changed");
        return d;
    }

    @Transactional
    public SalesDocument changeStatus(Long id, DocumentStatus status) {
        SalesDocument d = lockDocument(id);
        checkStatus(d.getType(), status);
        if (status == d.getStatus()) return d;
        if ((status == DocumentStatus.CANCELLED || status == DocumentStatus.UNPAID)
                && d.recordedPayments().signum() > 0) {
            throw new BusinessException("Reverse the recorded payments before changing this status");
        }
        Map<Long, Integer> before = stockHeld(d);
        DocumentStatus old = d.getStatus();
        if (status == DocumentStatus.PAID) {
            BigDecimal remaining = d.getTotal().subtract(d.recordedPayments());
            if (remaining.signum() > 0) {
                d.getPayments().add(new InvoicePayment(d, remaining, LocalDate.now(), null, null));
            }
        }
        d.setStatus(status);
        String reason = status == DocumentStatus.CANCELLED
                ? "Invoice " + d.getDisplayNumber() + " cancelled"
                : "Invoice " + d.getDisplayNumber() + " re-activated (was " + old.name().toLowerCase() + ")";
        syncStock(d, before, reason);
        return status == DocumentStatus.PAID ? documents.saveAndFlush(d) : d;
    }

    @Transactional
    public SalesDocument recordPayment(Long id, PaymentRequest req) {
        SalesDocument invoice = activeInvoiceForUpdate(id);
        for (InvoicePayment current : invoice.getPayments()) {
            if (req.requestId().equals(current.getRequestId())) {
                if (current.getAmount().compareTo(req.amount()) != 0
                        || !current.getReceivedOn().equals(req.receivedOn())
                        || !Objects.equals(current.getReference(), trim(req.reference()))) {
                    throw new BusinessException("This payment request has already been used");
                }
                return invoice;
            }
        }
        if (req.amount().signum() <= 0 || req.amount().compareTo(invoice.balanceDue()) > 0) {
            throw new BusinessException("Enter a positive amount up to the outstanding balance");
        }
        invoice.getPayments().add(new InvoicePayment(invoice, req.amount(), req.receivedOn(),
                trim(req.reference()), req.requestId()));
        updatePaymentStatus(invoice);
        return documents.saveAndFlush(invoice);
    }

    @Transactional
    public SalesDocument voidPayment(Long id, Long paymentId) {
        SalesDocument invoice = activeInvoiceForUpdate(id);
        InvoicePayment payment = invoice.getPayments().stream().filter(p -> p.getId().equals(paymentId))
                .findFirst().orElseThrow(() -> new NotFoundException("Payment not found"));
        if (payment.getVoidedAt() == null) payment.voidPayment();
        updatePaymentStatus(invoice);
        return invoice;
    }

    private static void updatePaymentStatus(SalesDocument invoice) {
        invoice.setStatus(invoice.recordedPayments().compareTo(invoice.getTotal()) == 0
                ? DocumentStatus.PAID : DocumentStatus.UNPAID);
    }

    private SalesDocument activeInvoiceForUpdate(Long id) {
        SalesDocument d = lockDocument(id);
        if (!d.holdsStock()) throw new BusinessException("Payments can only be recorded on active invoices");
        return d;
    }

    /** Turns a quotation into an invoice. Stock is checked and taken at this moment. */
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public SalesDocument convertToInvoice(Long quoteId) {
        // Serialize conversions of this quote and see any invoice committed by the previous caller.
        SalesDocument q = lockDocument(quoteId);
        if (q.getType() != DocumentType.QUOTE) throw new BusinessException("Only quotations can be converted");
        if (findInvoiceFromQuote(q).isPresent()) {
            throw new BusinessException("Quotation " + q.getDisplayNumber() + " was already converted to an invoice");
        }
        List<LineRequest> lines = q.getLines().stream()
                .map(l -> new LineRequest(l.getPart() == null ? null : l.getPart().getId(),
                        l.getDescription(), l.getQuantity(), l.getUnitPrice()))
                .toList();
        DocumentRequest req = new DocumentRequest(DocumentType.INVOICE, LocalDate.now(), null,
                q.getCustomerName(), q.getCustomerPhone(), q.getCustomerEmail(), q.getCustomerAddress(),
                q.getDiscount(), q.isVatEnabled(), q.getNotes(), null, lines, q.getVehicle(), q.isVatInclusive());
        SalesDocument inv = create(req, q);
        q.setStatus(DocumentStatus.ACCEPTED);
        return inv;
    }

    @Transactional
    public void delete(Long id) {
        SalesDocument d = lockDocument(id);
        if (!d.getPayments().isEmpty()) throw new BusinessException("Invoices with payment history cannot be deleted");
        Map<Long, Integer> before = stockHeld(d);
        d.setStatus(d.getType() == DocumentType.INVOICE ? DocumentStatus.CANCELLED : d.getStatus());
        syncStock(d, before, "Invoice " + d.getDisplayNumber() + " deleted");
        documents.delete(d);
    }

    // ------------------------------------------------------------------

    private SalesDocument find(Long id) {
        return documents.findById(id).orElseThrow(() -> new NotFoundException("Document not found"));
    }

    private SalesDocument lockDocument(Long id) {
        return documents.findByIdForUpdate(id).orElseThrow(() -> new NotFoundException("Document not found"));
    }

    private static void checkStatus(DocumentType type, DocumentStatus status) {
        if (!status.allowedFor(type)) {
            throw new BusinessException("Status " + status + " is not valid for a " + (type == DocumentType.INVOICE ? "invoice" : "quotation"));
        }
    }

    /** Copies the request onto the document, rebuilding its lines and totals. */
    private void fill(SalesDocument d, DocumentRequest req, CompanySettings s, Map<Long, Integer> alreadyOnDoc) {
        if (req.status() != null) {
            checkStatus(d.getType(), req.status());
            if (req.status() == DocumentStatus.CANCELLED) {
                throw new BusinessException("Use the Cancel button to cancel an invoice");
            }
            d.setStatus(req.status());
        }
        d.setDate(req.date());
        // Invoices have no due date; a quotation has a "valid until" date.
        d.setDueDate(d.getType() == DocumentType.INVOICE ? null
                : req.dueDate() != null ? req.dueDate() : req.date().plusDays(s.getQuoteValidDays()));
        d.setCustomerName(req.customerName().trim());
        d.setCustomerPhone(trim(req.customerPhone()));
        d.setCustomerEmail(trim(req.customerEmail()));
        d.setCustomerAddress(trim(req.customerAddress()));
        d.setVehicle(req.vehicle());
        d.setVatEnabled(req.vatEnabled());
        d.setVatInclusive(req.vatEnabled() && Boolean.TRUE.equals(req.vatInclusive()));
        d.setNotes(trim(req.notes()));

        d.getLines().clear();
        int lineNo = 1;
        for (LineRequest lr : req.lines()) {
            DocumentLine line = new DocumentLine();
            line.setDocument(d);
            line.setLineNo(lineNo++);
            line.setQuantity(lr.quantity());
            if (lr.partId() != null) {
                Part p = parts.findByIdForUpdate(lr.partId())
                        .orElseThrow(() -> new BusinessException("Part no longer exists"));
                if (!p.isActive() && !alreadyOnDoc.containsKey(p.getId())) {
                    throw new BusinessException("Part " + p.getName() + " has been removed from the system");
                }
                line.setPart(p);
                line.setDescription(isBlank(lr.description()) ? p.getName() : lr.description().trim());
                line.setUnitPrice(lr.unitPrice() != null ? lr.unitPrice() : p.getUnitPrice());
            } else {
                if (isBlank(lr.description())) throw new BusinessException("Every item needs a description");
                if (lr.unitPrice() == null) throw new BusinessException("Enter a price for " + lr.description().trim());
                line.setDescription(lr.description().trim());
                line.setUnitPrice(lr.unitPrice());
            }
            line.setUnitPrice(line.getUnitPrice().setScale(2, RoundingMode.HALF_UP));
            line.setAmount(line.getUnitPrice().multiply(BigDecimal.valueOf(line.getQuantity())).setScale(2, RoundingMode.HALF_UP));
            d.getLines().add(line);
        }

        if (d.getType() == DocumentType.QUOTE) {
            checkQuoteStock(d);
        }

        BigDecimal sub = d.getLines().stream().map(DocumentLine::getAmount).reduce(BigDecimal.ZERO, BigDecimal::add);
        BigDecimal disc = req.discount() == null ? BigDecimal.ZERO : req.discount().setScale(2, RoundingMode.HALF_UP);
        if (disc.compareTo(sub) > 0) disc = sub;
        BigDecimal taxable = sub.subtract(disc);
        BigDecimal vat = d.isVatEnabled()
                ? taxable.multiply(d.getVatRate())
                        .divide(d.isVatInclusive() ? HUNDRED.add(d.getVatRate()) : HUNDRED, 2, RoundingMode.HALF_UP)
                : BigDecimal.ZERO;
        d.setSubtotal(sub);
        d.setDiscount(disc);
        d.setVatAmount(vat);
        d.setTotal(d.isVatInclusive() ? taxable : taxable.add(vat));
    }

    /** Quotations may only include parts we actually have, in the quantity quoted. */
    private void checkQuoteStock(SalesDocument d) {
        for (Map.Entry<Long, Integer> e : usage(d).entrySet()) {
            Part p = partOf(d, e.getKey());
            if (p.getQuantity() < e.getValue()) {
                throw new BusinessException(p.getQuantity() <= 0
                        ? p.getName() + " is out of stock and cannot be quoted"
                        : "Only " + p.getQuantity() + " × " + p.getName() + " in stock (quotation asks for " + e.getValue() + ")");
            }
        }
    }

    /** Parts (and quantities) currently taken off the shelf by this document. */
    private static Map<Long, Integer> stockHeld(SalesDocument d) {
        return d.holdsStock() ? usage(d) : Map.of();
    }

    private static Map<Long, Integer> usage(SalesDocument d) {
        Map<Long, Integer> m = new HashMap<>();
        for (DocumentLine l : d.getLines()) {
            if (l.getPart() != null) m.merge(l.getPart().getId(), l.getQuantity(), Integer::sum);
        }
        return m;
    }

    /**
     * Brings stock in line with the document: compares what it held before with what it holds now
     * and moves only the difference. Fails (rolling everything back) if there is not enough stock.
     */
    private void syncStock(SalesDocument d, Map<Long, Integer> before, String reason) {
        Map<Long, Integer> after = stockHeld(d);
        Set<Long> ids = new TreeSet<>(before.keySet()); // sorted → consistent lock order
        ids.addAll(after.keySet());
        for (Long partId : ids) {
            int take = after.getOrDefault(partId, 0) - before.getOrDefault(partId, 0);
            if (take == 0) continue;
            Part p = parts.findByIdForUpdate(partId).orElseThrow();
            if (take > p.getQuantity()) {
                throw new BusinessException(p.getQuantity() <= 0
                        ? p.getName() + " is out of stock"
                        : "Not enough stock: only " + p.getQuantity() + " × " + p.getName() + " available");
            }
            partService.changeStock(p, -take, reason);
        }
    }

    private static Part partOf(SalesDocument d, Long partId) {
        return d.getLines().stream().map(DocumentLine::getPart)
                .filter(p -> p != null && p.getId().equals(partId)).findFirst().orElseThrow();
    }

    private static boolean isBlank(String s) {
        return s == null || s.isBlank();
    }

    private static String trim(String s) {
        return isBlank(s) ? null : s.trim();
    }
}
