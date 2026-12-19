package com.buffalo.billing;

import com.buffalo.billing.model.CompanySettings;
import com.buffalo.billing.service.BusinessException;
import com.buffalo.billing.service.SettingsService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.transaction.annotation.Transactional;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@Transactional
class SettingsTest {

    @Autowired SettingsService settings;

    private CompanySettings copyWith(String whatsapp) {
        CompanySettings cur = settings.get();
        CompanySettings in = new CompanySettings();
        in.setNextInvoiceNo(cur.getNextInvoiceNo());
        in.setNextQuoteNo(cur.getNextQuoteNo());
        in.setVatRate(cur.getVatRate());
        in.setWhatsappNumber(whatsapp);
        return in;
    }

    @Test
    void documentsGoToTheCompanyWhatsAppNumberByDefault() {
        assertThat(settings.get().getWhatsappNumber()).isEqualTo("065 708 3067");
    }

    @Test
    void whatsAppNumberCanBeChangedOrCleared() {
        assertThat(settings.update(copyWith(" +27 65 708 3067 ")).getWhatsappNumber()).isEqualTo("+27 65 708 3067");
        assertThat(settings.update(copyWith("")).getWhatsappNumber()).isEmpty();
    }

    @Test
    void anInvalidWhatsAppNumberIsRefused() {
        assertThatThrownBy(() -> settings.update(copyWith("call Thabo")))
                .isInstanceOf(BusinessException.class)
                .hasMessageContaining("WhatsApp number");
    }
}
