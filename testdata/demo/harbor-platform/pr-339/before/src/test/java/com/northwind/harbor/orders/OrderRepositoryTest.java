package com.northwind.harbor.orders;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.util.List;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

@DataJpaTest
class OrderRepositoryTest {

    @Autowired
    OrderRepository repository;

    @Test
    void findsOrdersCreatedToday() {
        repository.save(new Order("A-1", Instant.now()));
        repository.save(new Order("A-2", Instant.now().minusSeconds(86_400)));

        List<Order> today = repository.findCreatedSince(Instant.now().minusSeconds(3_600));

        assertThat(today).extracting(Order::number).containsExactly("A-1");
    }
}
