package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoiceNumberGenerator {

    private final InvoiceNumberGeneratorRepository repository;

    public InvoiceNumberGenerator(InvoiceNumberGeneratorRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
