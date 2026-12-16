package com.buffalo.billing.service;

/** A rule was broken (e.g. not enough stock). Shown to the user as-is. */
public class BusinessException extends RuntimeException {
    public BusinessException(String message) {
        super(message);
    }
}
