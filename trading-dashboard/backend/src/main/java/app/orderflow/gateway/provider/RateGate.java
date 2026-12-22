package app.orderflow.gateway.provider;

import java.util.concurrent.TimeUnit;

/** Spaces calls evenly so that a per-second limit is never exceeded. */
public final class RateGate {
    private final long gapNanos;
    private long next = System.nanoTime();

    public RateGate(double perSecond) {
        this.gapNanos = (long) (1e9 / perSecond);
    }

    public void acquire() {
        long wait;
        synchronized (this) {
            long now = System.nanoTime();
            long at = Math.max(now, next);
            next = at + gapNanos;
            wait = at - now;
        }
        if (wait <= 0) return;
        try {
            TimeUnit.NANOSECONDS.sleep(wait);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(ProviderException.Kind.NETWORK, "Request interrupted");
        }
    }
}
