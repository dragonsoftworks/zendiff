package com.dragonsoftworks.zendiff.shared.provider;

import com.dragonsoftworks.zendiff.shared.provider.ConnectionCheck.Outcome;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.Semaphore;

/**
 * Runs provider calls in parallel on virtual threads, at most {@code parallelism} at a time. {@link
 * #join()} returns when every call has finished; the first failure cancels (interrupts) the others
 * and is rethrown at once, without waiting for them to stop. One thread forks, then joins.
 */
public final class ProviderFanOut {

    private final Semaphore permits;
    private final BlockingQueue<Future<?>> finished = new LinkedBlockingQueue<>();
    private final List<Future<?>> forked = new ArrayList<>();

    public ProviderFanOut(int parallelism) {
        if (parallelism < 1) {
            throw new IllegalArgumentException("parallelism must be at least 1");
        }
        this.permits = new Semaphore(parallelism);
    }

    /**
     * Starts {@code call}; read its value with {@link Future#resultNow()} after {@link #join()}.
     */
    public <T> Future<T> fork(Callable<T> call) {
        Task<T> task = new Task<>(() -> bounded(call), finished);
        forked.add(task);
        Thread.ofVirtual().start(task);
        return task;
    }

    /**
     * Waits for every forked call. A failed call's exception is rethrown as is when unchecked;
     * interruption becomes an {@link Outcome#UNREACHABLE} {@link ProviderFailure}.
     */
    public void join() {
        try {
            for (Future<?> ignored : forked) {
                Future<?> next = finished.take();
                if (next.state() == Future.State.FAILED) {
                    cancelAll();
                    throw unchecked(next.exceptionNow());
                }
            }
        } catch (InterruptedException e) {
            cancelAll();
            Thread.currentThread().interrupt();
            throw new ProviderFailure(Outcome.UNREACHABLE, "interrupted", e);
        }
    }

    private <T> T bounded(Callable<T> call) throws Exception {
        permits.acquire();
        try {
            return call.call();
        } finally {
            permits.release();
        }
    }

    private void cancelAll() {
        forked.forEach(f -> f.cancel(true));
    }

    private static RuntimeException unchecked(Throwable failure) {
        return failure instanceof RuntimeException runtime
                ? runtime
                : new IllegalStateException("Provider call failed", failure);
    }

    /** Puts itself on the queue when done, so join sees the first failure first. */
    private static final class Task<T> extends FutureTask<T> {

        private final BlockingQueue<Future<?>> finished;

        Task(Callable<T> call, BlockingQueue<Future<?>> finished) {
            super(call);
            this.finished = finished;
        }

        @Override
        protected void done() {
            finished.add(this);
        }
    }
}
