package com.buffalo.billing.model;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.validation.constraints.Size;

@Embeddable
public record Vehicle(
        @Column(name = "vehicle_make", length = 60) @Size(max = 60) String make,
        @Column(name = "vehicle_model", length = 80) @Size(max = 80) String model,
        @Column(name = "vehicle_year", length = 12) @Size(max = 12) String year,
        @Column(name = "vehicle_registration", length = 40) @Size(max = 40) String registration,
        @Column(name = "vehicle_engine_or_vin", length = 60) @Size(max = 60) String engineOrVin) {}
