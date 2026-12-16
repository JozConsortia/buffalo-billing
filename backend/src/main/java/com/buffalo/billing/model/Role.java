package com.buffalo.billing.model;

public enum Role {
    /** Can do everything, including managing users and settings. */
    SUPER_ADMIN,
    /** Cashier / sales person: quotations, invoices, stock. Cannot delete or manage users. */
    CASHIER
}
