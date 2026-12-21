package com.northwind.harbor.billing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoiceRepository {

    private final InvoiceRepositoryRepository repository;

    public InvoiceRepository(InvoiceRepositoryRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
