package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoicePdfRenderer {

    private final InvoicePdfRendererRepository repository;

    public InvoicePdfRenderer(InvoicePdfRendererRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
