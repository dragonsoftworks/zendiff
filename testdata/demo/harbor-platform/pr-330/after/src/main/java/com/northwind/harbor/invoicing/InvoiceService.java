package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoiceService {

    private final InvoiceRepository repository;

    public InvoiceService(InvoiceRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
