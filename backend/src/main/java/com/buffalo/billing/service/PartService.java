package com.buffalo.billing.service;

import com.buffalo.billing.model.Part;
import com.buffalo.billing.model.StockMovement;
import com.buffalo.billing.repo.PartRepository;
import com.buffalo.billing.repo.SalesDocumentRepository;
import com.buffalo.billing.repo.StockMovementRepository;
import com.buffalo.billing.web.Dto.PartRequest;
import com.buffalo.billing.web.Dto.PriceListRow;
import com.buffalo.billing.web.Dto.PriceListResult;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.RoundingMode;
import java.util.List;
import java.util.Locale;
import java.util.TreeMap;

@Service
public class PartService {

    private final PartRepository parts;
    private final StockMovementRepository movements;
    private final SalesDocumentRepository documents;

    public PartService(PartRepository parts, StockMovementRepository movements, SalesDocumentRepository documents) {
        this.parts = parts;
        this.movements = movements;
        this.documents = documents;
    }

    @Transactional(readOnly = true)
    public List<Part> list() {
        return parts.findByActiveTrueOrderByNameAsc();
    }

    @Transactional(readOnly = true)
    public Part get(Long id) {
        return parts.findById(id).filter(Part::isActive)
                .orElseThrow(() -> new NotFoundException("Part not found"));
    }

    @Transactional
    public Part create(PartRequest req) {
        String number = req.partNumber().trim();
        if (parts.existsByPartNumberIgnoreCase(number)) {
            throw new BusinessException("Part number " + number + " already exists");
        }
        Part p = new Part();
        apply(p, req);
        p.setQuantity(req.quantity());
        p = parts.save(p);
        if (req.quantity() > 0) {
            movements.save(new StockMovement(p, req.quantity(), "Opening stock"));
        }
        return p;
    }

    @Transactional
    public Part update(Long id, PartRequest req) {
        Part p = parts.findByIdForUpdate(id).filter(Part::isActive)
                .orElseThrow(() -> new NotFoundException("Part not found"));
        String number = req.partNumber().trim();
        if (parts.existsByPartNumberIgnoreCaseAndIdNot(number, id)) {
            throw new BusinessException("Part number " + number + " already exists");
        }
        apply(p, req);
        int delta = req.quantity() - p.getQuantity();
        if (delta != 0) {
            changeStock(p, delta, "Stock count corrected");
        }
        return p;
    }

    /** Match by part number and keep existing stock and its movement history. */
    @Transactional
    public PriceListResult importPrices(List<PriceListRow> rows) {
        var byNumber = new TreeMap<String, PriceListRow>();
        for (PriceListRow row : rows) {
            if (byNumber.putIfAbsent(row.partNumber().trim().toUpperCase(Locale.ROOT), row) != null) {
                throw new BusinessException("Part number " + row.partNumber().trim() + " appears more than once");
            }
        }
        int added = 0;
        for (PriceListRow row : byNumber.values()) {
            String number = row.partNumber().trim();
            var existing = parts.findByPartNumberIgnoreCase(number);
            if (existing.isEmpty()) {
                if (row.name() == null || row.name().isBlank()) {
                    throw new BusinessException("New part " + number + " needs a name");
                }
                create(new PartRequest(number, row.name(), row.description(), row.unitPrice(),
                        row.quantity() == null ? 0 : row.quantity(), row.reorderLevel() == null ? 2 : row.reorderLevel()));
                added++;
            } else {
                Part part = existing.get();
                if (!part.isActive()) throw new BusinessException("Part " + number + " is inactive");
                if (row.name() != null && !row.name().isBlank()) part.setName(row.name().trim());
                if (row.description() != null) part.setDescription(row.description().trim());
                if (row.reorderLevel() != null) part.setReorderLevel(row.reorderLevel());
                part.setUnitPrice(row.unitPrice().setScale(2, RoundingMode.UNNECESSARY));
            }
        }
        return new PriceListResult(added, rows.size() - added);
    }

    /** Add stock (delivery) or remove it (damaged, lost…). */
    @Transactional
    public Part adjust(Long id, int change, String reason) {
        if (change == 0) throw new BusinessException("Enter a quantity to add or remove");
        Part p = parts.findByIdForUpdate(id).filter(Part::isActive)
                .orElseThrow(() -> new NotFoundException("Part not found"));
        if (p.getQuantity() + change < 0) {
            throw new BusinessException("Cannot remove " + (-change) + " – only " + p.getQuantity() + " in stock");
        }
        changeStock(p, change, reason.trim());
        return p;
    }

    @Transactional
    public void delete(Long id) {
        Part p = get(id);
        if (documents.isPartUsed(id)) {
            // keep it for the history of old invoices, but hide it and free its part number
            p.setActive(false);
            p.setPartNumber(p.getPartNumber() + " (deleted " + p.getId() + ")");
        } else {
            movements.deleteAll(movements.findByPartIdOrderByCreatedAtDescIdDesc(id));
            parts.delete(p);
        }
    }

    @Transactional(readOnly = true)
    public List<StockMovement> movements(Long partId) {
        get(partId);
        return movements.findByPartIdOrderByCreatedAtDescIdDesc(partId);
    }

    /** Caller must hold a lock on the part (see PartRepository.findByIdForUpdate). */
    void changeStock(Part p, int delta, String reason) {
        p.setQuantity(p.getQuantity() + delta);
        movements.save(new StockMovement(p, delta, reason));
    }

    private static void apply(Part p, PartRequest req) {
        p.setPartNumber(req.partNumber().trim());
        p.setName(req.name().trim());
        p.setDescription(req.description() == null ? null : req.description().trim());
        p.setUnitPrice(req.unitPrice().setScale(2, RoundingMode.HALF_UP));
        p.setReorderLevel(req.reorderLevel());
    }
}
