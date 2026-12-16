package com.buffalo.billing.repo;

import com.buffalo.billing.model.Part;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PartRepository extends JpaRepository<Part, Long> {

    List<Part> findByActiveTrueOrderByNameAsc();

    boolean existsByPartNumberIgnoreCase(String partNumber);

    boolean existsByPartNumberIgnoreCaseAndIdNot(String partNumber, Long id);

    /** Locks the row so two people cannot sell the last unit at the same time. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select p from Part p where p.id = :id")
    Optional<Part> findByIdForUpdate(@Param("id") Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    Optional<Part> findByPartNumberIgnoreCase(String partNumber);
}
