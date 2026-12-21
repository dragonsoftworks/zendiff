package com.northwind.harbor.catalog;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

import org.springframework.data.redis.core.StringRedisTemplate;
import org.springframework.stereotype.Service;

@Service
public class ProductCatalog {

    private static final Duration TTL = Duration.ofMinutes(5);

    private final ProductRepository repository;
    private final StringRedisTemplate redis;
    private final ProductJson json;

    public ProductCatalog(ProductRepository repository, StringRedisTemplate redis, ProductJson json) {
        this.repository = repository;
        this.redis = redis;
        this.json = json;
    }

    public Optional<Product> find(String sku) {
        String cached = redis.opsForValue().get("catalog:" + sku);
        if (cached != null) {
            return Optional.of(json.read(cached));
        }
        Optional<Product> product = repository.findBySku(sku);
        product.ifPresent(p -> redis.opsForValue().set("catalog:" + sku, json.write(p), TTL));
        return product;
    }

    public List<Product> page(int page, int size) {
        return repository.findAll(page, size);
    }

    public Product update(Product product) {
        Product saved = repository.save(product);
        redis.delete("catalog:" + saved.sku());
        return saved;
    }
}
