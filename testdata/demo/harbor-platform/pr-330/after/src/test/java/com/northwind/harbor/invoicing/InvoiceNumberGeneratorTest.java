package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Service;

public class InvoiceNumberGeneratorTest {

    private final InvoiceNumberGeneratorTestRepository repository;

    public InvoiceNumberGeneratorTest(InvoiceNumberGeneratorTestRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
