package com.buffalo.billing.model;

import java.util.Set;

public enum DocumentStatus {
    // invoices
    UNPAID, PAID, CANCELLED,
    // quotations
    SENT, ACCEPTED, DECLINED;

    public static final Set<DocumentStatus> INVOICE_STATUSES = Set.of(UNPAID, PAID, CANCELLED);
    public static final Set<DocumentStatus> QUOTE_STATUSES = Set.of(SENT, ACCEPTED, DECLINED);

    public boolean allowedFor(DocumentType type) {
        return (type == DocumentType.INVOICE ? INVOICE_STATUSES : QUOTE_STATUSES).contains(this);
    }

    public static DocumentStatus initialFor(DocumentType type) {
        return type == DocumentType.INVOICE ? UNPAID : SENT;
    }
}
