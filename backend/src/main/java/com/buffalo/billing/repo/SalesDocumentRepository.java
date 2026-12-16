package com.buffalo.billing.repo;

import com.buffalo.billing.model.DocumentLine;
import com.buffalo.billing.model.SalesDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface SalesDocumentRepository extends JpaRepository<SalesDocument, Long> {

    List<SalesDocument> findAllByOrderByCreatedAtDescIdDesc();

    @Query("select count(l) > 0 from DocumentLine l where l.part.id = :partId")
    boolean isPartUsed(@Param("partId") Long partId);

    @Query("select l from DocumentLine l where l.document.id = :docId order by l.lineNo")
    List<DocumentLine> findLines(@Param("docId") Long docId);
}
