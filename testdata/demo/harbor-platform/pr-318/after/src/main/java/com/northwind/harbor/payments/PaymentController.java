package com.northwind.harbor.payments;

import com.northwind.harbor.payments.dto.CaptureRequest;
import com.northwind.harbor.payments.dto.CaptureResponse;

import jakarta.validation.Valid;


import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/payments")
class PaymentController {

    private static final Logger log = LoggerFactory.getLogger(PaymentController.class);

    private final PaymentService payments;
    private final IdempotencyService idempotency;

    PaymentController(PaymentService payments, IdempotencyService idempotency) {
        this.payments = payments;
        this.idempotency = idempotency;
    }

    @PostMapping("/{paymentId}/capture")
    ResponseEntity<CaptureResponse> capture(
            @PathVariable String paymentId,
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody CaptureRequest request) {
        log.info("Capturing payment {} for {} {} (key {})", paymentId, request.amount(), request.currency(), idempotencyKey);
        CaptureResponse response =
                idempotency.execute(idempotencyKey, request.canonicalHash(), CaptureResponse.class, () -> payments.capture(paymentId, request));
        return ResponseEntity.ok(response);
    }

    @PostMapping("/{paymentId}/void")
    ResponseEntity<Void> voidPayment(@PathVariable String paymentId) {
        payments.voidPayment(paymentId);
        return ResponseEntity.noContent().build();
    }
}
