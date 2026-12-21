package com.northwind.harbor.webhooks;

import org.junit.jupiter.api.Test;

class WebhookRetrySchedulerTest {

    @Test
    void givesUpOnDeliveriesWhoseEndpointWasDeleted() {
        WebhookDelivery delivery = WebhookDelivery.orphaned("evt_1");
        scheduler.retryDue();
        assertThat(delivery.status()).isEqualTo(Status.GAVE_UP);
    }
}
