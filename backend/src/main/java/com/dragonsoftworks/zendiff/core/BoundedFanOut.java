package com.dragonsoftworks.zendiff.core;

import com.dragonsoftworks.zendiff.core.internal.VirtualThreadFanOut;

import java.util.concurrent.Callable;
import java.util.concurrent.Future;
import java.util.function.Function;

/**
 * Runs calls in parallel on a bounded pool of virtual threads, at most {@code parallelism} at a
 * time. {@link #join} returns when every call has finished; the first failure cancels (interrupts)
 * the others and is rethrown at once, without waiting for them to stop. One thread forks, then
 * joins.
 */
public interface BoundedFanOut {

    /** A fan-out that runs at most {@code parallelism} tasks at once; below 1 is rejected. */
    static BoundedFanOut of(int parallelism) {
        return new VirtualThreadFanOut(parallelism);
    }

    /** Starts {@code call}; read its value with {@link Future#resultNow()} after {@link #join}. */
    <T> Future<T> fork(Callable<T> call);

    /**
     * Waits for every forked call. A failed call's exception is rethrown as is when unchecked;
     * interruption becomes the exception built by {@code onInterrupt}.
     */
    void join(Function<InterruptedException, ? extends RuntimeException> onInterrupt);
}
