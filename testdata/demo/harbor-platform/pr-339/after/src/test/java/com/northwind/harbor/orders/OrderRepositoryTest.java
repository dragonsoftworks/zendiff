package com.northwind.harbor.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

@DataJpaTest
class OrderRepositoryTest {

    private static final Instant NOW = Instant.parse("2026-03-10T12:00:00Z");
    private final Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);

    @Autowired
    OrderRepository repository;

    @Test
    void findsOrdersCreatedToday() {
        repository.save(new Order("A-1", NOW));
        repository.save(new Order("A-2", NOW.minusSeconds(86_400)));

        List<Order> today = repository.findCreatedSince(NOW.minusSeconds(3_600));

        assertThat(today).extracting(Order::number).containsExactly("A-1");
    }
}
