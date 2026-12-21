package com.northwind.harbor.billing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class LegacyInvoiceExporter {

    private final LegacyInvoiceExporterRepository repository;

    public LegacyInvoiceExporter(LegacyInvoiceExporterRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
