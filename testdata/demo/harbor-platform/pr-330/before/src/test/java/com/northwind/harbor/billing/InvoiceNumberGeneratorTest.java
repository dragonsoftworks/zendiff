package com.northwind.harbor.billing;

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
