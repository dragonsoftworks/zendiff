package com.northwind.harbor.payments;

import com.northwind.harbor.payments.dto.CaptureRequest;
import com.northwind.harbor.payments.dto.CaptureResponse;

import java.time.Clock;
import java.time.Instant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class PaymentService {

    private final PaymentRepository repository;
    private final GatewayClient gateway;
    private final Clock clock;

    PaymentService(PaymentRepository repository, GatewayClient gateway, Clock clock) {
        this.repository = repository;
        this.gateway = gateway;
        this.clock = clock;
    }

    @Transactional
    CaptureResponse capture(String paymentId, CaptureRequest request) {
        Payment payment = repository.findById(paymentId).orElseThrow(() -> new PaymentNotFound(paymentId));
        if (payment.captured()) {
            throw new AlreadyCaptured(paymentId);
        }
        GatewayResult result = gateway.capture(payment.gatewayRef(), request.amount(), request.currency());
        payment.markCaptured(result.reference(), Instant.now(clock));
        repository.save(payment);
        return new CaptureResponse(payment.id(), result.reference(), payment.capturedAt());
    }

    @Transactional
    void voidPayment(String paymentId) {
        Payment payment = repository.findById(paymentId).orElseThrow(() -> new PaymentNotFound(paymentId));
        gateway.cancel(payment.gatewayRef());
        payment.markVoided(Instant.now(clock));
        repository.save(payment);
    }
}
