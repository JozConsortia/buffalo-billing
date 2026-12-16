package com.buffalo.billing.model;

import com.buffalo.billing.security.CurrentUser;
import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

@Entity
@Table(name = "invoice_payments")
public class InvoicePayment {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "invoice_id", nullable = false)
    private SalesDocument invoice;
    @Column(nullable = false, precision = 12, scale = 2)
    private BigDecimal amount;
    @Column(nullable = false)
    private LocalDate receivedOn;
    @Column(length = 120)
    private String reference;
    @Column(length = 50)
    private String recordedBy;
    @Column(length = 36)
    private String requestId;
    private Instant voidedAt;
    @Column(length = 50)
    private String voidedBy;

    protected InvoicePayment() {}

    public InvoicePayment(SalesDocument invoice, BigDecimal amount, LocalDate receivedOn,
                          String reference, String requestId) {
        this.invoice = invoice;
        this.amount = amount;
        this.receivedOn = receivedOn;
        this.reference = reference;
        this.requestId = requestId;
        this.recordedBy = CurrentUser.username();
    }

    public void voidPayment() {
        voidedAt = Instant.now();
        voidedBy = CurrentUser.username();
    }

    public Long getId() { return id; }
    public BigDecimal getAmount() { return amount; }
    public LocalDate getReceivedOn() { return receivedOn; }
    public String getReference() { return reference; }
    public String getRecordedBy() { return recordedBy; }
    public String getRequestId() { return requestId; }
    public Instant getVoidedAt() { return voidedAt; }
    public String getVoidedBy() { return voidedBy; }
}
