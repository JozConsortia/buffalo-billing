package com.buffalo.billing.web;

import com.buffalo.billing.model.DocumentStatus;
import com.buffalo.billing.model.DocumentType;
import com.buffalo.billing.model.SalesDocument;
import com.buffalo.billing.model.StockStatus;
import com.buffalo.billing.service.DocumentService;
import com.buffalo.billing.service.PartService;
import com.buffalo.billing.web.Dto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.time.YearMonth;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Predicate;

@RestController
@Transactional // responses read lazily-loaded parts, so build them inside the transaction
@RequestMapping("/api")
public class DocumentController {

    private final DocumentService service;
    private final PartService partService;

    public DocumentController(DocumentService service, PartService partService) {
        this.service = service;
        this.partService = partService;
    }

    @GetMapping("/documents")
    public List<DocumentResponse> list() {
        List<SalesDocument> docs = service.list();
        Map<Integer, SalesDocument> invoicesByQuote = new HashMap<>();
        for (SalesDocument d : docs) {
            if (d.getType() == DocumentType.INVOICE && d.getFromQuoteNumber() != null) {
                invoicesByQuote.merge(d.getFromQuoteNumber(), d,
                        (first, second) -> first.getId() > second.getId() ? first : second);
            }
        }
        return docs.stream().map(d -> {
            SalesDocument invoice = d.getType() == DocumentType.QUOTE ? invoicesByQuote.get(d.getNumber()) : null;
            return DocumentResponse.of(d,
                    invoice != null && invoice.getId() > d.getId() ? invoice.getDisplayNumber() : null);
        }).toList();
    }

    @GetMapping("/documents/{id}")
    public DocumentResponse get(@PathVariable Long id) {
        return response(service.get(id));
    }

    @PostMapping("/documents")
    @ResponseStatus(HttpStatus.CREATED)
    public DocumentResponse create(@Valid @RequestBody DocumentRequest req) {
        return DocumentResponse.of(service.create(req), null);
    }

    @PutMapping("/documents/{id}")
    public DocumentResponse update(@PathVariable Long id, @Valid @RequestBody DocumentRequest req) {
        return response(service.update(id, req));
    }

    @PatchMapping("/documents/{id}/status")
    public DocumentResponse status(@PathVariable Long id, @Valid @RequestBody StatusRequest req) {
        return response(service.changeStatus(id, req.status()));
    }

    @PostMapping("/documents/{id}/convert")
    @Transactional(isolation = Isolation.READ_COMMITTED)
    public DocumentResponse convert(@PathVariable Long id) {
        return DocumentResponse.of(service.convertToInvoice(id), null);
    }

    @PostMapping("/documents/{id}/payments")
    public DocumentResponse recordPayment(@PathVariable Long id, @Valid @RequestBody PaymentRequest req) {
        return DocumentResponse.of(service.recordPayment(id, req), null);
    }

    @DeleteMapping("/documents/{id}/payments/{paymentId}")
    public DocumentResponse voidPayment(@PathVariable Long id, @PathVariable Long paymentId) {
        return DocumentResponse.of(service.voidPayment(id, paymentId), null);
    }

    @DeleteMapping("/documents/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }

    @GetMapping("/dashboard")
    public Dashboard dashboard() {
        List<SalesDocument> docs = service.list();
        List<SalesDocument> invoices = docs.stream()
                .filter(d -> d.getType() == DocumentType.INVOICE && d.getStatus() != DocumentStatus.CANCELLED)
                .toList();
        var parts = partService.list();
        YearMonth month = YearMonth.now();
        return new Dashboard(
                invoices.size(),
                sum(invoices, d -> true),
                invoices.stream().map(SalesDocument::amountPaid).reduce(BigDecimal.ZERO, BigDecimal::add),
                invoices.stream().map(SalesDocument::balanceDue).reduce(BigDecimal.ZERO, BigDecimal::add),
                invoices.stream().filter(d -> YearMonth.from(d.getDate()).equals(month))
                        .map(SalesDocument::getVatAmount).reduce(BigDecimal.ZERO, BigDecimal::add),
                docs.stream().filter(d -> d.getType() == DocumentType.QUOTE && d.getStatus() == DocumentStatus.SENT).count(),
                parts.stream().filter(p -> p.getStatus() == StockStatus.IN_STOCK).count(),
                parts.stream().filter(p -> p.getStatus() == StockStatus.LOW_STOCK).count(),
                parts.stream().filter(p -> p.getStatus() == StockStatus.OUT_OF_STOCK).count());
    }

    private DocumentResponse response(SalesDocument d) {
        String convertedInvoice = d.getType() == DocumentType.QUOTE
                ? service.findInvoiceFromQuote(d).map(SalesDocument::getDisplayNumber).orElse(null)
                : null;
        return DocumentResponse.of(d, convertedInvoice);
    }

    private static BigDecimal sum(List<SalesDocument> docs, Predicate<SalesDocument> filter) {
        return docs.stream().filter(filter).map(SalesDocument::getTotal).reduce(BigDecimal.ZERO, BigDecimal::add);
    }
}
