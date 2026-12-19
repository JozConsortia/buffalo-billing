package com.buffalo.billing.model;

import jakarta.persistence.*;

import java.math.BigDecimal;

/** Single-row table (id = 1) holding company details, banking details and numbering. */
@Entity
@Table(name = "company_settings")
public class CompanySettings {

    public static final long SINGLETON_ID = 1L;

    @Id
    private Long id = SINGLETON_ID;

    private String name = "BUFFALO BUSINESS ENTERPRISE";
    private String tradingAs = "T/A BUFFALO AUTOMOTIVE EMPORIUM";
    private String tagline = "Power  •  Performance  •  Trust  •  Est. 2016";
    private String registrationNo = "2016/340688/07";
    private String bbbeeStatus = "B-BBEE Level 1 Contributor";
    private String phone = "";
    private String email = "";
    private String address = "";

    /** Quotations and invoices are sent to this WhatsApp number, whose owner passes them on. Blank = send to the customer. */
    public static final String DEFAULT_WHATSAPP = "065 708 3067";
    private String whatsappNumber = DEFAULT_WHATSAPP;

    private String bankName = "Capitec Business Account";
    private String accountHolder = "Buffalo Business Enterprise";
    private String accountNo = "1055976582";
    private String branchCode = "470010  (Universal)";

    private int nextInvoiceNo = 18;
    private int nextQuoteNo = 1;
    private int paymentTermsDays = 7;
    private int quoteValidDays = 30;

    @Column(precision = 5, scale = 2)
    private BigDecimal vatRate = new BigDecimal("15.00");
    private String vatNo = "";

    /** Uploaded logo as a data: URL. Null = use the default logo shipped with the frontend. */
    @Lob
    @Column(length = 16_000_000)
    private String logo;

    public Long getId() { return id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getTradingAs() { return tradingAs; }
    public void setTradingAs(String tradingAs) { this.tradingAs = tradingAs; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public String getRegistrationNo() { return registrationNo; }
    public void setRegistrationNo(String registrationNo) { this.registrationNo = registrationNo; }
    public String getBbbeeStatus() { return bbbeeStatus; }
    public void setBbbeeStatus(String bbbeeStatus) { this.bbbeeStatus = bbbeeStatus; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    /** Rows saved before this setting existed have no value yet: they use the company number. */
    public String getWhatsappNumber() { return whatsappNumber == null ? DEFAULT_WHATSAPP : whatsappNumber; }
    public void setWhatsappNumber(String whatsappNumber) { this.whatsappNumber = whatsappNumber; }
    public String getBankName() { return bankName; }
    public void setBankName(String bankName) { this.bankName = bankName; }
    public String getAccountHolder() { return accountHolder; }
    public void setAccountHolder(String accountHolder) { this.accountHolder = accountHolder; }
    public String getAccountNo() { return accountNo; }
    public void setAccountNo(String accountNo) { this.accountNo = accountNo; }
    public String getBranchCode() { return branchCode; }
    public void setBranchCode(String branchCode) { this.branchCode = branchCode; }
    public int getNextInvoiceNo() { return nextInvoiceNo; }
    public void setNextInvoiceNo(int nextInvoiceNo) { this.nextInvoiceNo = nextInvoiceNo; }
    public int getNextQuoteNo() { return nextQuoteNo; }
    public void setNextQuoteNo(int nextQuoteNo) { this.nextQuoteNo = nextQuoteNo; }
    public int getPaymentTermsDays() { return paymentTermsDays; }
    public void setPaymentTermsDays(int paymentTermsDays) { this.paymentTermsDays = paymentTermsDays; }
    public int getQuoteValidDays() { return quoteValidDays; }
    public void setQuoteValidDays(int quoteValidDays) { this.quoteValidDays = quoteValidDays; }
    public BigDecimal getVatRate() { return vatRate; }
    public void setVatRate(BigDecimal vatRate) { this.vatRate = vatRate; }
    public String getVatNo() { return vatNo; }
    public void setVatNo(String vatNo) { this.vatNo = vatNo; }
    public String getLogo() { return logo; }
    public void setLogo(String logo) { this.logo = logo; }
}
