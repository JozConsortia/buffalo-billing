package com.buffalo.billing.repo;

import com.buffalo.billing.model.CompanySettings;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;

import java.util.Optional;

public interface CompanySettingsRepository extends JpaRepository<CompanySettings, Long> {

    /** Locked read used when handing out the next invoice / quote number. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from CompanySettings s where s.id = 1")
    Optional<CompanySettings> findForUpdate();
}
