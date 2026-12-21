package com.northwind.harbor.billing;

import java.util.List;

import org.springframework.stereotype.Service;

public class InvoiceServiceTest {

    private final InvoiceTestRepository repository;

    public InvoiceServiceTest(InvoiceTestRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
