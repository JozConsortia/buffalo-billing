package com.buffalo.billing.model;

import com.buffalo.billing.security.CurrentUser;
import jakarta.persistence.*;

import java.time.Instant;

/** Audit trail: every change to a part's quantity is recorded here. */
@Entity
@Table(name = "stock_movements")
public class StockMovement {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(optional = false, fetch = FetchType.LAZY)
    @JoinColumn(name = "part_id")
    private Part part;

    /** Positive = stock added, negative = stock removed. */
    @Column(name = "quantity_change", nullable = false)
    private int change;

    @Column(name = "balance_after", nullable = false)
    private int balanceAfter;

    @Column(nullable = false, length = 255)
    private String reason;

    /** Username of whoever caused the change. */
    @Column(name = "created_by", length = 50)
    private String createdBy = CurrentUser.username();

    @Column(name = "created_at", nullable = false)
    private Instant createdAt = Instant.now();

    protected StockMovement() {}

    public StockMovement(Part part, int change, String reason) {
        this.part = part;
        this.change = change;
        this.balanceAfter = part.getQuantity();
        this.reason = reason;
    }

    public Long getId() { return id; }
    public Part getPart() { return part; }
    public int getChange() { return change; }
    public int getBalanceAfter() { return balanceAfter; }
    public String getReason() { return reason; }
    public String getCreatedBy() { return createdBy; }
    public Instant getCreatedAt() { return createdAt; }
}
