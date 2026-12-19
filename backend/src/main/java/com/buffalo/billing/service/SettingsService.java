package com.buffalo.billing.service;

import com.buffalo.billing.model.CompanySettings;
import com.buffalo.billing.model.DocumentType;
import com.buffalo.billing.model.SalesDocument;
import com.buffalo.billing.repo.CompanySettingsRepository;
import com.buffalo.billing.repo.SalesDocumentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class SettingsService {

    private final CompanySettingsRepository repo;
    private final SalesDocumentRepository documents;

    public SettingsService(CompanySettingsRepository repo, SalesDocumentRepository documents) {
        this.repo = repo;
        this.documents = documents;
    }

    @Transactional
    public CompanySettings ensureExists() {
        return repo.findById(CompanySettings.SINGLETON_ID).orElseGet(() -> repo.save(new CompanySettings()));
    }

    @Transactional
    public CompanySettings get() {
        return ensureExists();
    }

    @Transactional
    public CompanySettings update(CompanySettings in) {
        ensureExists();
        CompanySettings s = repo.findForUpdate().orElseThrow();

        int maxInv = maxNumber(DocumentType.INVOICE);
        int maxQuo = maxNumber(DocumentType.QUOTE);
        if (in.getNextInvoiceNo() <= maxInv) {
            throw new BusinessException("Next invoice number must be higher than " + maxInv + " (already used)");
        }
        if (in.getNextQuoteNo() <= maxQuo) {
            throw new BusinessException("Next quotation number must be higher than " + maxQuo + " (already used)");
        }
        if (in.getVatRate() == null || in.getVatRate().signum() < 0) {
            throw new BusinessException("VAT rate cannot be negative");
        }

        s.setName(in.getName());
        s.setTradingAs(in.getTradingAs());
        s.setTagline(in.getTagline());
        s.setRegistrationNo(in.getRegistrationNo());
        s.setBbbeeStatus(in.getBbbeeStatus());
        s.setPhone(in.getPhone());
        s.setEmail(in.getEmail());
        s.setAddress(in.getAddress());
        String wa = in.getWhatsappNumber() == null ? "" : in.getWhatsappNumber().trim();
        if (!wa.isEmpty() && !wa.matches("\\+?[0-9 ()-]{9,20}")) {
            throw new BusinessException("WhatsApp number should look like 065 708 3067 or +27 65 708 3067");
        }
        s.setWhatsappNumber(wa);
        s.setBankName(in.getBankName());
        s.setAccountHolder(in.getAccountHolder());
        s.setAccountNo(in.getAccountNo());
        s.setBranchCode(in.getBranchCode());
        s.setNextInvoiceNo(in.getNextInvoiceNo());
        s.setNextQuoteNo(in.getNextQuoteNo());
        s.setPaymentTermsDays(Math.max(0, in.getPaymentTermsDays()));
        s.setQuoteValidDays(Math.max(0, in.getQuoteValidDays()));
        s.setVatRate(in.getVatRate());
        s.setVatNo(in.getVatNo());
        s.setLogo(in.getLogo() == null || in.getLogo().isBlank() ? null : in.getLogo());
        return s;
    }

    private int maxNumber(DocumentType type) {
        return documents.findAll().stream()
                .filter(d -> d.getType() == type)
                .mapToInt(SalesDocument::getNumber)
                .max().orElse(0);
    }
}
