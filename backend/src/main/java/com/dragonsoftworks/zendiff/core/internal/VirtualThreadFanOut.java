package com.dragonsoftworks.zendiff.core.internal;

import com.dragonsoftworks.zendiff.core.BoundedFanOut;

import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.Callable;
import java.util.concurrent.Future;
import java.util.concurrent.FutureTask;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.function.Function;

/** The {@link BoundedFanOut} on virtual threads; no parked threads for queued items. */
public final class VirtualThreadFanOut implements BoundedFanOut {

    private final int parallelism;
    private final Object lock = new Object();
    private final Deque<Task<?>> queue = new ArrayDeque<>();
    private final BlockingQueue<Future<?>> finished = new LinkedBlockingQueue<>();
    private final List<Future<?>> forked = new ArrayList<>();
    private int activeWorkers;
    private int peakWorkers;

    public VirtualThreadFanOut(int parallelism) {
        if (parallelism < 1) {
            throw new IllegalArgumentException("parallelism must be at least 1");
        }
        this.parallelism = parallelism;
    }

    @Override
    public <T> Future<T> fork(Callable<T> call) {
        Task<T> task = new Task<>(call, finished);
        forked.add(task);
        boolean spawn;
        synchronized (lock) {
            queue.addLast(task);
            spawn = activeWorkers < parallelism;
            if (spawn) {
                activeWorkers++;
                peakWorkers = Math.max(peakWorkers, activeWorkers);
            }
        }
        if (spawn) {
            Thread.ofVirtual().start(this::drain);
        }
        return task;
    }

    /** Most workers alive at once; a worker that drained the queue may be replaced later. */
    int peakWorkers() {
        synchronized (lock) {
            return peakWorkers;
        }
    }

    @Override
    public void join(Function<InterruptedException, ? extends RuntimeException> onInterrupt) {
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
            throw onInterrupt.apply(e);
        }
    }

    private void drain() {
        while (true) {
            Task<?> next;
            synchronized (lock) {
                next = queue.pollFirst();
                if (next == null) {
                    activeWorkers--;
                    return;
                }
            }
            next.run();
        }
    }

    private void cancelAll() {
        synchronized (lock) {
            queue.clear();
        }
        forked.forEach(f -> f.cancel(true));
    }

    private static RuntimeException unchecked(Throwable failure) {
        return failure instanceof RuntimeException runtime
                ? runtime
                : new IllegalStateException("Fan-out call failed", failure);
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
