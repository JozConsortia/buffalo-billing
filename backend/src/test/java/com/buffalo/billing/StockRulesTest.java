package com.buffalo.billing;

import com.buffalo.billing.model.*;
import com.buffalo.billing.service.BusinessException;
import com.buffalo.billing.service.DocumentService;
import com.buffalo.billing.service.PartService;
import com.buffalo.billing.service.SettingsService;
import com.buffalo.billing.web.Dto.DocumentRequest;
import com.buffalo.billing.web.Dto.DocumentResponse;
import com.buffalo.billing.web.Dto.LineRequest;
import com.buffalo.billing.web.Dto.PartRequest;
import com.buffalo.billing.web.Dto.PaymentRequest;
import com.buffalo.billing.web.Dto.PriceListRow;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class StockRulesTest {

    @Autowired PartService parts;
    @Autowired DocumentService docs;
    @Autowired SettingsService settings;

    private Part part(String no, int qty) {
        return parts.create(new PartRequest(no, "Part " + no, null, new BigDecimal("100.00"), qty, 2));
    }

    private DocumentRequest req(DocumentType type, LineRequest... lines) {
        return new DocumentRequest(type, LocalDate.of(2026, 12, 16), null, "Mr. Monatle", null, null, null,
                BigDecimal.ZERO, false, null, null, List.of(lines));
    }

    private static LineRequest line(Part p, int qty) {
        return new LineRequest(p.getId(), null, qty, null);
    }

    private int qty(Part p) {
        return parts.get(p.getId()).getQuantity();
    }

    @Test
    void stockStatusFollowsQuantity() {
        assertThat(part("A", 10).getStatus()).isEqualTo(StockStatus.IN_STOCK);
        assertThat(part("B", 2).getStatus()).isEqualTo(StockStatus.LOW_STOCK);
        assertThat(part("C", 0).getStatus()).isEqualTo(StockStatus.OUT_OF_STOCK);
    }

    @Test
    void invoiceTakesStockAndCancelReturnsIt() {
        Part p = part("A", 5);
        SalesDocument inv = docs.create(req(DocumentType.INVOICE, line(p, 3)));
        assertThat(inv.getNumber()).isEqualTo(1);
        assertThat(inv.getDisplayNumber()).isEqualTo("0001");
        assertThat(inv.getTotal()).isEqualByComparingTo("300.00");
        assertThat(qty(p)).isEqualTo(2);

        docs.changeStatus(inv.getId(), DocumentStatus.CANCELLED);
        assertThat(qty(p)).isEqualTo(5);

        docs.changeStatus(inv.getId(), DocumentStatus.PAID); // re-activate takes it again
        assertThat(qty(p)).isEqualTo(2);
    }

    @Test
    void invoiceCannotSellMoreThanInStock() {
        Part p = part("A", 2);
        assertThatThrownBy(() -> docs.create(req(DocumentType.INVOICE, line(p, 3))))
                .isInstanceOf(BusinessException.class).hasMessageContaining("only 2");
    }

    @Test
    void editingInvoiceMovesOnlyTheDifference() {
        Part a = part("A", 10);
        Part b = part("B", 10);
        SalesDocument inv = docs.create(req(DocumentType.INVOICE, line(a, 4)));
        docs.update(inv.getId(), req(DocumentType.INVOICE, line(a, 1), line(b, 2)));
        assertThat(qty(a)).isEqualTo(9);
        assertThat(qty(b)).isEqualTo(8);
    }

    @Test
    void deletingInvoiceReturnsStock() {
        Part p = part("A", 5);
        SalesDocument inv = docs.create(req(DocumentType.INVOICE, line(p, 5)));
        assertThat(qty(p)).isZero();
        docs.delete(inv.getId());
        assertThat(qty(p)).isEqualTo(5);
    }

    @Test
    void quoteOnlyForItemsInStockAndDoesNotTakeStock() {
        Part inStock = part("A", 3);
        Part empty = part("B", 0);

        SalesDocument q = docs.create(req(DocumentType.QUOTE, line(inStock, 3)));
        assertThat(q.getDisplayNumber()).isEqualTo("Q0001");
        assertThat(qty(inStock)).isEqualTo(3);

        assertThatThrownBy(() -> docs.create(req(DocumentType.QUOTE, line(empty, 1))))
                .isInstanceOf(BusinessException.class).hasMessageContaining("out of stock");
        assertThatThrownBy(() -> docs.create(req(DocumentType.QUOTE, line(inStock, 4))))
                .isInstanceOf(BusinessException.class).hasMessageContaining("Only 3");
    }

    @Test
    void acceptedQuoteCanBeInvoicedOnlyOnceEvenIfReopened() {
        Part p = part("A", 5);
        SalesDocument q = docs.create(req(DocumentType.QUOTE, line(p, 2),
                new LineRequest(null, "Labour", 1, new BigDecimal("450"))));
        docs.changeStatus(q.getId(), DocumentStatus.ACCEPTED);
        assertThat(docs.findInvoiceFromQuote(q)).isEmpty();
        SalesDocument inv = docs.convertToInvoice(q.getId());

        assertThat(inv.getType()).isEqualTo(DocumentType.INVOICE);
        assertThat(inv.getFromQuoteNumber()).isEqualTo(q.getNumber());
        assertThat(inv.getTotal()).isEqualByComparingTo("650.00");
        assertThat(q.getStatus()).isEqualTo(DocumentStatus.ACCEPTED);
        assertThat(qty(p)).isEqualTo(3);

        docs.changeStatus(q.getId(), DocumentStatus.SENT);
        assertThatThrownBy(() -> docs.convertToInvoice(q.getId()))
                .isInstanceOf(BusinessException.class).hasMessageContaining("already converted");
        assertThat(docs.findInvoiceFromQuote(q)).contains(inv);
        assertThat(docs.list()).filteredOn(d -> d.getType() == DocumentType.INVOICE).containsExactly(inv);
        assertThat(qty(p)).isEqualTo(3);
    }

    @Test
    void conversionKeepsQuoteVatAndTotalsAfterSettingsChange() {
        Part p = part("A", 7);
        List<LineRequest> lines = List.of(new LineRequest(p.getId(), null, 2, new BigDecimal("99.95")));
        SalesDocument q = docs.create(new DocumentRequest(DocumentType.QUOTE, LocalDate.now(), null,
                "X", null, null, null, new BigDecimal("20.00"), true, null, null, lines));
        CompanySettings current = settings.get();
        current.setVatRate(new BigDecimal("20.00"));
        settings.update(current);

        SalesDocument inv = docs.convertToInvoice(q.getId());
        assertThat(inv.getVatRate()).isEqualByComparingTo("15.00");
        assertThat(inv.getSubtotal()).isEqualByComparingTo(q.getSubtotal());
        assertThat(inv.getDiscount()).isEqualByComparingTo(q.getDiscount());
        assertThat(inv.getVatAmount()).isEqualByComparingTo(q.getVatAmount());
        assertThat(inv.getTotal()).isEqualByComparingTo(q.getTotal());
        assertThat(inv.getLines().getFirst().getUnitPrice()).isEqualByComparingTo("99.95");

        SalesDocument newInvoice = docs.create(new DocumentRequest(DocumentType.INVOICE, LocalDate.now(), null,
                "X", null, null, null, new BigDecimal("20.00"), true, null, null, lines));
        assertThat(newInvoice.getVatRate()).isEqualByComparingTo("20.00");
    }

    @Test
    void recordsPartPaymentAndReversalWithoutTouchingStock() {
        Part part = part("PAY", 3);
        var invoice = docs.create(req(DocumentType.INVOICE,
                new LineRequest(part.getId(), null, 1, new BigDecimal("1000.00"))));
        var input = new PaymentRequest(new BigDecimal("400.00"), LocalDate.now(), "Deposit", "deposit-1");
        var partial = docs.recordPayment(invoice.getId(), input);
        var response = DocumentResponse.of(partial, null);
        assertThat(response.status()).isEqualTo("PART_PAID");
        assertThat(response.amountPaid()).isEqualByComparingTo("400");
        assertThat(response.balanceDue()).isEqualByComparingTo("600");
        assertThat(docs.recordPayment(invoice.getId(), input).getPayments()).hasSize(1);
        var finalPayment = docs.recordPayment(invoice.getId(),
                new PaymentRequest(new BigDecimal("600"), LocalDate.now(), null, "deposit-2"));
        assertThat(finalPayment.getStatus()).isEqualTo(DocumentStatus.PAID);
        assertThat(finalPayment.balanceDue()).isEqualByComparingTo("0");
        var reverted = docs.voidPayment(invoice.getId(), partial.getPayments().stream()
                .filter(p -> "Deposit".equals(p.getReference())).findFirst().orElseThrow().getId());
        assertThat(reverted.balanceDue()).isEqualByComparingTo("400");
        assertThat(reverted.getPayments()).hasSize(2);
        assertThat(qty(part)).isEqualTo(2);
    }

    @Test
    void vatInclusiveQuoteKeepsGrossPriceAndVehicleOnInvoice() {
        Vehicle vehicle = new Vehicle("Toyota", "Corolla", "2015", "ABC123GP", "1.6");
        var quote = docs.create(new DocumentRequest(DocumentType.QUOTE, LocalDate.now(), null,
                "Example", null, null, null, new BigDecimal("15.00"), true, null, null,
                List.of(new LineRequest(null, "Labour", 1, new BigDecimal("115.00"))), vehicle, true));
        assertThat(quote.getTotal()).isEqualByComparingTo("100.00");
        assertThat(quote.getVatAmount()).isEqualByComparingTo("13.04");
        var invoice = docs.convertToInvoice(quote.getId());
        assertThat(invoice.isVatInclusive()).isTrue();
        assertThat(invoice.getVatAmount()).isEqualByComparingTo("13.04");
        assertThat(invoice.getVehicle()).isEqualTo(vehicle);
    }

    @Test
    void priceListUpdatesExistingPricesWithoutChangingStock() {
        Part existing = part("OLD", 8);
        var result = parts.importPrices(List.of(
                new PriceListRow("old", null, null, new BigDecimal("120.00"), 1, null),
                new PriceListRow("NEW", "New filter", null, new BigDecimal("42.25"), 3, null)));
        assertThat(result.added()).isEqualTo(1);
        assertThat(result.updated()).isEqualTo(1);
        assertThat(parts.get(existing.getId()).getUnitPrice()).isEqualByComparingTo("120");
        assertThat(qty(existing)).isEqualTo(8);
        assertThat(parts.list()).filteredOn(p -> "NEW".equals(p.getPartNumber())).singleElement()
                .satisfies(p -> assertThat(p.getQuantity()).isEqualTo(3));
    }

    @Test
    void discountAndVat() {
        Part p = part("A", 10);
        DocumentRequest r = new DocumentRequest(DocumentType.INVOICE, LocalDate.now(), null, "X", null, null, null,
                new BigDecimal("100"), true, null, null,
                List.of(new LineRequest(p.getId(), null, 2, new BigDecimal("1226.50"))));
        SalesDocument d = docs.create(r);
        // 2453.00 - 100 = 2353.00, VAT 15% = 352.95
        assertThat(d.getSubtotal()).isEqualByComparingTo("2453.00");
        assertThat(d.getVatAmount()).isEqualByComparingTo("352.95");
        assertThat(d.getTotal()).isEqualByComparingTo("2705.95");
    }

    @Test
    void manualAdjustmentCannotGoNegative() {
        Part p = part("A", 1);
        parts.adjust(p.getId(), 4, "Delivery");
        assertThat(qty(p)).isEqualTo(5);
        assertThatThrownBy(() -> parts.adjust(p.getId(), -6, "Damaged")).isInstanceOf(BusinessException.class);
        assertThat(parts.movements(p.getId())).hasSize(2);
    }

    // ---------- automatic part numbers ----------

    private Part auto(String name, int qty) {
        return parts.create(new PartRequest(null, name, null, new BigDecimal("50.00"), qty, 2));
    }

    @Test
    void partNumbersAreGeneratedFromTheName() {
        assertThat(auto("Service kit", 3).getPartNumber()).isEqualTo("SK-001");
        assertThat(auto("service KIT", 1).getPartNumber()).isEqualTo("SK-002");
        assertThat(parts.nextNumber("Service kit")).isEqualTo("SK-003");
        assertThat(auto("Gear lever knob", 1).getPartNumber()).isEqualTo("GLK-001");
        assertThat(auto("Bumper", 1).getPartNumber()).isEqualTo("BUM-001");
    }

    @Test
    void generatedNumbersContinueAfterExistingCodes() {
        part("OF-90", 1);                                   // an older, hand-typed code
        assertThat(auto("Oil filter", 1).getPartNumber()).isEqualTo("OF-091");
    }

    @Test
    void numberOfADeletedPartIsNeverReused() {
        Part kit = auto("Service kit", 5);
        docs.create(req(DocumentType.INVOICE, line(kit, 1)));   // used on an invoice, so delete only hides it
        parts.delete(kit.getId());
        assertThat(auto("Service kit", 1).getPartNumber()).isEqualTo("SK-002");
    }

    @Test
    void editingWithoutANumberKeepsTheExistingOne() {
        Part kit = auto("Service kit", 2);
        Part edited = parts.update(kit.getId(), new PartRequest("", "Service kit (Hilux)", null, new BigDecimal("60.00"), 2, 2));
        assertThat(edited.getPartNumber()).isEqualTo("SK-001");
        assertThat(parts.nameChoices()).contains("Service kit", "Service kit (Hilux)");
    }
}
