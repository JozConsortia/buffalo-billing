package com.buffalo.billing;

import com.buffalo.billing.model.*;
import com.buffalo.billing.service.BusinessException;
import com.buffalo.billing.service.DocumentService;
import com.buffalo.billing.service.PartService;
import com.buffalo.billing.service.SettingsService;
import com.buffalo.billing.web.Dto.DocumentRequest;
import com.buffalo.billing.web.Dto.LineRequest;
import com.buffalo.billing.web.Dto.PartRequest;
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
        assertThat(inv.getNumber()).isEqualTo(18);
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
        assertThat(q.getDisplayNumber()).isEqualTo("Q001");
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
}
