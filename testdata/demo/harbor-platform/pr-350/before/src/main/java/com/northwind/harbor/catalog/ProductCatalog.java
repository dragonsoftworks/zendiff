package com.northwind.harbor.catalog;

import java.util.List;
import java.util.Optional;

import org.springframework.stereotype.Service;

@Service
public class ProductCatalog {

    private final ProductRepository repository;

    public ProductCatalog(ProductRepository repository) {
        this.repository = repository;
    }

    public Optional<Product> find(String sku) {
        return repository.findBySku(sku);
    }

    public List<Product> page(int page, int size) {
        return repository.findAll(page, size);
    }

    public Product update(Product product) {
        return repository.save(product);
    }
}
