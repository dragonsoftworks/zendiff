package com.northwind.harbor.webhooks;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;

import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class WebhookRetryScheduler {

    private static final int MAX_ATTEMPTS = 8;

    private final WebhookDeliveryRepository deliveries;
    private final WebhookSender sender;
    private final Clock clock;

    WebhookRetryScheduler(WebhookDeliveryRepository deliveries, WebhookSender sender, Clock clock) {
        this.deliveries = deliveries;
        this.sender = sender;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${harbor.webhooks.retry-delay:30s}")
    void retryDue() {
        List<WebhookDelivery> due = deliveries.findDue(Instant.now(clock));
        for (WebhookDelivery delivery : due) {
            WebhookEndpoint endpoint = delivery.endpoint();
            if (endpoint == null || endpoint.url() == null) {
                delivery.giveUp();
                deliveries.save(delivery);
                continue;
            }
            if (delivery.attempts() >= MAX_ATTEMPTS) {
                delivery.giveUp();
                continue;
            }
            boolean ok = sender.send(endpoint, delivery.payload());
            delivery.recordAttempt(ok, Instant.now(clock), backoff(delivery.attempts()));
            deliveries.save(delivery);
        }
    }

    private static Duration backoff(int attempts) {
        return Duration.ofSeconds(30L * (1L << Math.min(attempts, 10)));
    }
}
