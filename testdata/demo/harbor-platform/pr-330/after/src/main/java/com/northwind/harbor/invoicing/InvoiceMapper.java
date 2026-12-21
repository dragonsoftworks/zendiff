package com.northwind.harbor.invoicing;

import java.util.List;

import org.springframework.stereotype.Component;

@Component
public class InvoiceMapper {

    private final InvoiceMapperRepository repository;

    public InvoiceMapper(InvoiceMapperRepository repository) {
        this.repository = repository;
    }

    public List<String> ids() {
        return repository.findAllIds();
    }
}
