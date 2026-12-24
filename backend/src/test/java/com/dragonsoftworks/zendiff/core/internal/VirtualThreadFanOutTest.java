package com.dragonsoftworks.zendiff.core.internal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.Timeout;

import java.io.IOException;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.stream.IntStream;

@Timeout(10)
class VirtualThreadFanOutTest {

    @Test
    void joinsAllResultsInForkOrder() {
        VirtualThreadFanOut fanOut = new VirtualThreadFanOut(3);
        List<Future<Integer>> results =
                IntStream.range(0, 20).mapToObj(i -> fanOut.fork(() -> i * i)).toList();

        fanOut.join(IllegalStateException::new);

        assertThat(results.stream().map(Future::resultNow).toList())
                .isEqualTo(IntStream.range(0, 20).map(i -> i * i).boxed().toList());
    }

    @Test
    void neverRunsMoreThanTheParallelismAtOnce() {
        VirtualThreadFanOut fanOut = new VirtualThreadFanOut(2);
        CountDownLatch twoAtOnce = new CountDownLatch(2);
        AtomicInteger running = new AtomicInteger();
        AtomicInteger peak = new AtomicInteger();
        for (int i = 0; i < 6; i++) {
            fanOut.fork(() -> {
                peak.accumulateAndGet(running.incrementAndGet(), Math::max);
                twoAtOnce.countDown();
                twoAtOnce.await();
                running.decrementAndGet();
                return null;
            });
        }

        fanOut.join(IllegalStateException::new);

        assertThat(peak.get()).isEqualTo(2);
        assertThat(fanOut.peakWorkers()).isLessThanOrEqualTo(2);
    }

    @Test
    void neverSpawnsMoreWorkersThanParallelismForManyQueuedItems() {
        VirtualThreadFanOut fanOut = new VirtualThreadFanOut(2);
        List<Future<Integer>> results =
                IntStream.range(0, 100).mapToObj(i -> fanOut.fork(() -> i + 1)).toList();

        fanOut.join(IllegalStateException::new);

        assertThat(fanOut.peakWorkers()).isLessThanOrEqualTo(2);
        assertThat(results.stream().map(Future::resultNow).toList())
                .hasSize(100)
                .first()
                .isEqualTo(1);
    }

    @Test
    void firstFailureIsRethrownAndInterruptsTheOthers() throws InterruptedException {
        VirtualThreadFanOut fanOut = new VirtualThreadFanOut(4);
        CountDownLatch started = new CountDownLatch(1);
        CountDownLatch interrupted = new CountDownLatch(1);
        Future<String> blocked =
                fanOut.fork(() -> {
                    started.countDown();
                    try {
                        new CountDownLatch(1).await();
                    } catch (InterruptedException e) {
                        interrupted.countDown();
                        throw e;
                    }
                    return "never";
                });
        IllegalArgumentException failure = new IllegalArgumentException("403");
        fanOut.fork(() -> {
            started.await();
            throw failure;
        });

        assertThatThrownBy(() -> fanOut.join(IllegalStateException::new)).isSameAs(failure);
        assertThat(interrupted.await(5, TimeUnit.SECONDS)).isTrue();
        assertThat(blocked.isCancelled()).isTrue();
    }

    @Test
    void checkedFailuresAreWrapped() {
        VirtualThreadFanOut fanOut = new VirtualThreadFanOut(1);
        fanOut.fork(() -> {
            throw new IOException("disk");
        });

        assertThatThrownBy(() -> fanOut.join(IllegalStateException::new))
                .isInstanceOf(IllegalStateException.class)
                .hasCauseInstanceOf(IOException.class);
    }

    @Test
    void joinWithoutForksReturnsAtOnce() {
        assertThatCode(() -> new VirtualThreadFanOut(1).join(IllegalStateException::new))
                .doesNotThrowAnyException();
    }

    @Test
    void rejectsAParallelismBelowOne() {
        assertThatThrownBy(() -> new VirtualThreadFanOut(0))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
