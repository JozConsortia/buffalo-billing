package com.buffalo.billing.web;

import com.buffalo.billing.service.PartService;
import com.buffalo.billing.web.Dto.*;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/parts")
public class PartController {

    private final PartService service;

    public PartController(PartService service) {
        this.service = service;
    }

    /** All parts. With ?inStockOnly=true only parts that have at least one unit (for quoting/invoicing). */
    @GetMapping
    public List<PartResponse> list(@RequestParam(defaultValue = "false") boolean inStockOnly) {
        return service.list().stream()
                .filter(p -> !inStockOnly || p.getQuantity() > 0)
                .map(PartResponse::of).toList();
    }

    /** Part names for the "Add part" drop-down. */
    @GetMapping("/names")
    public List<String> names() {
        return service.nameChoices();
    }

    /** The part number a new part with this name would get, e.g. ?name=Service kit → SK-001. */
    @GetMapping("/next-number")
    public java.util.Map<String, String> nextNumber(@RequestParam String name) {
        return java.util.Map.of("partNumber", service.nextNumber(name));
    }

    @GetMapping("/{id}")
    public PartResponse get(@PathVariable Long id) {
        return PartResponse.of(service.get(id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public PartResponse create(@Valid @RequestBody PartRequest req) {
        return PartResponse.of(service.create(req));
    }

    @PostMapping("/price-list")
    public PriceListResult importPrices(@Valid @RequestBody PriceListRequest req) {
        return service.importPrices(req.rows());
    }

    @PutMapping("/{id}")
    public PartResponse update(@PathVariable Long id, @Valid @RequestBody PartRequest req) {
        return PartResponse.of(service.update(id, req));
    }

    @PostMapping("/{id}/stock")
    public PartResponse adjustStock(@PathVariable Long id, @Valid @RequestBody StockAdjustRequest req) {
        return PartResponse.of(service.adjust(id, req.change(), req.reason()));
    }

    @GetMapping("/{id}/movements")
    public List<StockMovementResponse> movements(@PathVariable Long id) {
        return service.movements(id).stream().map(StockMovementResponse::of).toList();
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(@PathVariable Long id) {
        service.delete(id);
    }
}
