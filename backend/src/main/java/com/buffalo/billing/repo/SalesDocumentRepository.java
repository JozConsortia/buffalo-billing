package com.buffalo.billing.repo;

import com.buffalo.billing.model.DocumentLine;
import com.buffalo.billing.model.DocumentType;
import com.buffalo.billing.model.SalesDocument;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface SalesDocumentRepository extends JpaRepository<SalesDocument, Long> {

    List<SalesDocument> findAllByOrderByCreatedAtDescIdDesc();

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select d from SalesDocument d where d.id = :id")
    Optional<SalesDocument> findByIdForUpdate(@Param("id") Long id);

    Optional<SalesDocument> findFirstByTypeAndFromQuoteNumberAndIdGreaterThanOrderByIdDesc(
            DocumentType type, int fromQuoteNumber, Long quoteId);

    @Query("select count(l) > 0 from DocumentLine l where l.part.id = :partId")
    boolean isPartUsed(@Param("partId") Long partId);

    @Query("select l from DocumentLine l where l.document.id = :docId order by l.lineNo")
    List<DocumentLine> findLines(@Param("docId") Long docId);
}
