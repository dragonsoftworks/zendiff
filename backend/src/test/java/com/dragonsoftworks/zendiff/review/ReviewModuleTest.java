package com.dragonsoftworks.zendiff.review;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.when;

import com.dragonsoftworks.zendiff.connections.ActiveConnection;
import com.dragonsoftworks.zendiff.connections.ActiveConnectionService;
import com.dragonsoftworks.zendiff.shared.provider.ConnectionTarget;
import com.dragonsoftworks.zendiff.shared.provider.ProviderKind;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

import java.util.Optional;
import java.util.UUID;

/** The review module boots with core alone and wires its real service and mapper. */
@ApplicationModuleTest
class ReviewModuleTest {

    @MockitoBean private ActiveConnectionService connections;
    @Autowired private ReviewService review;

    @Test
    void serviceAnswersWithoutAnActiveConnection() {
        when(connections.active()).thenReturn(Optional.empty());

        assertThatThrownBy(review::openPullRequests).isInstanceOf(ReviewNotFound.class);
    }

    @Test
    void noProviderModuleIsLoadedSoAnyProviderIsUnknown() {
        when(connections.active())
                .thenReturn(
                        Optional.of(
                                new ActiveConnection(
                                        UUID.randomUUID(),
                                        ProviderKind.AZURE_DEVOPS,
                                        new ConnectionTarget("https://dev.azure.com/acme", "Web"),
                                        "pat")));

        assertThatThrownBy(review::openPullRequests)
                .isInstanceOfSatisfying(
                        ReviewUnavailable.class,
                        e -> assertThat(e.getCode()).isEqualTo("review.unavailable"));
    }
}
