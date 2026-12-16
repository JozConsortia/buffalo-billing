package com.buffalo.billing.model;

import jakarta.persistence.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** An invoice or a quotation. */
@Entity
@Table(name = "documents", uniqueConstraints = @UniqueConstraint(columnNames = {"doc_type", "doc_number"}))
public class SalesDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Enumerated(EnumType.STRING)
    @Column(name = "doc_type", nullable = false, length = 10)
    private DocumentType type;

    @Column(name = "doc_number", nullable = false)
    private int number;

    @Column(name = "doc_date", nullable = false)
    private LocalDate date;

    /** Invoice: due date. Quotation: valid-until date. */
    @Column(name = "due_date")
    private LocalDate dueDate;

    @Column(name = "customer_name", nullable = false, length = 200)
    private String customerName;
    @Column(name = "customer_phone", length = 50)
    private String customerPhone;
    @Column(name = "customer_email", length = 200)
    private String customerEmail;
    @Column(name = "customer_address", length = 500)
    private String customerAddress;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal discount = BigDecimal.ZERO;

    @Column(name = "vat_enabled", nullable = false)
    private boolean vatEnabled;

    @Column(name = "vat_rate", nullable = false, precision = 5, scale = 2)
    private BigDecimal vatRate = BigDecimal.ZERO;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal subtotal = BigDecimal.ZERO;

    @Column(name = "vat_amount", nullable = false, precision = 12, scale = 2)
    private BigDecimal vatAmount = BigDecimal.ZERO;

    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal total = BigDecimal.ZERO;

    @Column(length = 1000)
    private String notes;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 12)
    private DocumentStatus status;

    /** Set on an invoice that was created from a quotation. */
    @Column(name = "from_quote_number")
    private Integer fromQuoteNumber;

    @OneToMany(mappedBy = "document", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("lineNo")
    private List<DocumentLine> lines = new ArrayList<>();

    /** Username of the cashier / sales person who created it. */
    @Column(name = "created_by", length = 50, updatable = false)
    private String createdBy;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt = Instant.now();

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt = Instant.now();

    @PreUpdate
    void touch() {
        updatedAt = Instant.now();
    }

    public String getDisplayNumber() {
        String n = String.format("%03d", number);
        return type == DocumentType.QUOTE ? "Q" + n : n;
    }

    /** True when this invoice currently holds stock (i.e. stock was deducted for it). */
    public boolean holdsStock() {
        return type == DocumentType.INVOICE && status != DocumentStatus.CANCELLED;
    }

    public Long getId() { return id; }
    public DocumentType getType() { return type; }
    public void setType(DocumentType type) { this.type = type; }
    public int getNumber() { return number; }
    public void setNumber(int number) { this.number = number; }
    public LocalDate getDate() { return date; }
    public void setDate(LocalDate date) { this.date = date; }
    public LocalDate getDueDate() { return dueDate; }
    public void setDueDate(LocalDate dueDate) { this.dueDate = dueDate; }
    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }
    public String getCustomerPhone() { return customerPhone; }
    public void setCustomerPhone(String customerPhone) { this.customerPhone = customerPhone; }
    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }
    public String getCustomerAddress() { return customerAddress; }
    public void setCustomerAddress(String customerAddress) { this.customerAddress = customerAddress; }
    public BigDecimal getDiscount() { return discount; }
    public void setDiscount(BigDecimal discount) { this.discount = discount; }
    public boolean isVatEnabled() { return vatEnabled; }
    public void setVatEnabled(boolean vatEnabled) { this.vatEnabled = vatEnabled; }
    public BigDecimal getVatRate() { return vatRate; }
    public void setVatRate(BigDecimal vatRate) { this.vatRate = vatRate; }
    public BigDecimal getSubtotal() { return subtotal; }
    public void setSubtotal(BigDecimal subtotal) { this.subtotal = subtotal; }
    public BigDecimal getVatAmount() { return vatAmount; }
    public void setVatAmount(BigDecimal vatAmount) { this.vatAmount = vatAmount; }
    public BigDecimal getTotal() { return total; }
    public void setTotal(BigDecimal total) { this.total = total; }
    public String getNotes() { return notes; }
    public void setNotes(String notes) { this.notes = notes; }
    public DocumentStatus getStatus() { return status; }
    public void setStatus(DocumentStatus status) { this.status = status; }
    public Integer getFromQuoteNumber() { return fromQuoteNumber; }
    public void setFromQuoteNumber(Integer fromQuoteNumber) { this.fromQuoteNumber = fromQuoteNumber; }
    public List<DocumentLine> getLines() { return lines; }
    public String getCreatedBy() { return createdBy; }
    public void setCreatedBy(String createdBy) { this.createdBy = createdBy; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
