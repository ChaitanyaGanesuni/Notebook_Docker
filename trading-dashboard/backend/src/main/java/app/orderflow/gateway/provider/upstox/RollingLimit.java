package app.orderflow.gateway.provider.upstox;

import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;

/** Refuses requests beyond a number in any rolling window. Upstox suspends access after repeated breaches. */
final class RollingLimit {
    private final int max;
    private final Duration window;
    private final Clock clock;
    private final ArrayDeque<Long> used = new ArrayDeque<>();

    RollingLimit(int max, Duration window, Clock clock) {
        this.max = max;
        this.window = window;
        this.clock = clock;
    }

    /** @param keep requests to leave for something more important */
    synchronized void take(int keep) {
        long now = clock.millis();
        while (!used.isEmpty() && now - used.peek() >= window.toMillis()) used.poll();
        if (used.size() >= max - keep) {
            // Room returns when the oldest requests leave the window.
            long wait = used.stream().skip(used.size() - (max - keep)).findFirst().orElse(now) + window.toMillis() - now;
            throw new ProviderException(Kind.RATE_LIMIT, "Upstox's request limit is nearly used up. Loading continues in about " + Math.max(1, Math.ceilDiv(wait, 60_000)) + " min");
        }
        used.add(now);
    }
}
