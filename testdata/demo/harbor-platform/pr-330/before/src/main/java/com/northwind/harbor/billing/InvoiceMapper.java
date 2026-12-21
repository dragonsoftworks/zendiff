package com.northwind.harbor.billing;

import java.util.List;

import org.springframework.stereotype.Service;

@Service
public class InvoiceMapper {

    private final InvoiceMapperRepository repository;

    public InvoiceMapper(InvoiceMapperRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
