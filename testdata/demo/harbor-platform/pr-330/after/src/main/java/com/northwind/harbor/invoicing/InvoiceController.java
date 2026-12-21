package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoiceController {

    private final InvoiceControllerRepository repository;

    public InvoiceController(InvoiceControllerRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
