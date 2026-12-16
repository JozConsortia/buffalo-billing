package com.buffalo.billing.repo;

import com.buffalo.billing.model.StockMovement;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface StockMovementRepository extends JpaRepository<StockMovement, Long> {

    List<StockMovement> findByPartIdOrderByCreatedAtDescIdDesc(Long partId);
}
