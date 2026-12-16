package com.buffalo.billing.web;

import com.buffalo.billing.model.*;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/** Request / response shapes of the REST API. */
public final class Dto {
    private Dto() {}

    // ---------- parts ----------

    public record PartRequest(
            @NotBlank(message = "Part number is required") @Size(max = 60) String partNumber,
            @NotBlank(message = "Name is required") @Size(max = 200) String name,
            @Size(max = 1000) String description,
            @NotNull(message = "Price is required") @DecimalMin(value = "0.00", message = "Price cannot be negative") BigDecimal unitPrice,
            @Min(value = 0, message = "Quantity cannot be negative") int quantity,
            @Min(value = 0, message = "Reorder level cannot be negative") int reorderLevel) {}

    public record PartResponse(Long id, String partNumber, String name, String description,
                               BigDecimal unitPrice, int quantity, int reorderLevel,
                               StockStatus status, Instant updatedAt) {
        public static PartResponse of(Part p) {
            return new PartResponse(p.getId(), p.getPartNumber(), p.getName(), p.getDescription(),
                    p.getUnitPrice(), p.getQuantity(), p.getReorderLevel(), p.getStatus(), p.getUpdatedAt());
        }
    }

    public record StockAdjustRequest(
            int change,
            @NotBlank(message = "Please give a reason") @Size(max = 255) String reason) {}

    public record StockMovementResponse(Long id, int change, int balanceAfter, String reason, String createdBy, Instant createdAt) {
        public static StockMovementResponse of(StockMovement m) {
            return new StockMovementResponse(m.getId(), m.getChange(), m.getBalanceAfter(), m.getReason(),
                    m.getCreatedBy(), m.getCreatedAt());
        }
    }

    // ---------- documents ----------

    public record LineRequest(
            Long partId,
            @Size(max = 300) String description,
            @Min(value = 1, message = "Quantity must be at least 1") int quantity,
            @DecimalMin(value = "0.00", message = "Price cannot be negative") BigDecimal unitPrice) {}

    public record DocumentRequest(
            @NotNull DocumentType type,
            @NotNull LocalDate date,
            LocalDate dueDate,
            @NotBlank(message = "Customer name is required") @Size(max = 200) String customerName,
            @Size(max = 50) String customerPhone,
            @Size(max = 200) String customerEmail,
            @Size(max = 500) String customerAddress,
            @DecimalMin(value = "0.00", message = "Discount cannot be negative") BigDecimal discount,
            boolean vatEnabled,
            @Size(max = 1000) String notes,
            DocumentStatus status,
            @NotEmpty(message = "Add at least one item") List<@Valid LineRequest> lines) {}

    public record StatusRequest(@NotNull DocumentStatus status) {}

    public record LineResponse(Long id, Long partId, String partNumber, String description,
                               int quantity, BigDecimal unitPrice, BigDecimal amount) {
        public static LineResponse of(DocumentLine l) {
            Part p = l.getPart();
            return new LineResponse(l.getId(), p == null ? null : p.getId(), p == null ? null : p.getPartNumber(),
                    l.getDescription(), l.getQuantity(), l.getUnitPrice(), l.getAmount());
        }
    }

    public record DocumentResponse(Long id, DocumentType type, int number, String displayNumber,
                                   LocalDate date, LocalDate dueDate,
                                   String customerName, String customerPhone, String customerEmail, String customerAddress,
                                   BigDecimal discount, boolean vatEnabled, BigDecimal vatRate,
                                   BigDecimal subtotal, BigDecimal vatAmount, BigDecimal total,
                                   String notes, DocumentStatus status, String fromQuote, String convertedInvoice,
                                   List<LineResponse> lines, String createdBy, Instant createdAt) {
        public static DocumentResponse of(SalesDocument d, String convertedInvoice) {
            return new DocumentResponse(d.getId(), d.getType(), d.getNumber(), d.getDisplayNumber(),
                    d.getDate(), d.getDueDate(),
                    d.getCustomerName(), d.getCustomerPhone(), d.getCustomerEmail(), d.getCustomerAddress(),
                    d.getDiscount(), d.isVatEnabled(), d.getVatRate(),
                    d.getSubtotal(), d.getVatAmount(), d.getTotal(),
                    d.getNotes(), d.getStatus(),
                    d.getFromQuoteNumber() == null ? null : String.format("Q%03d", d.getFromQuoteNumber()),
                    convertedInvoice,
                    d.getLines().stream().map(LineResponse::of).toList(), d.getCreatedBy(), d.getCreatedAt());
        }
    }

    // ---------- dashboard ----------

    public record Dashboard(long invoiceCount, BigDecimal totalInvoiced, BigDecimal totalPaid,
                            BigDecimal outstanding, long openQuotes,
                            long partsInStock, long partsLowStock, long partsOutOfStock) {}
}
