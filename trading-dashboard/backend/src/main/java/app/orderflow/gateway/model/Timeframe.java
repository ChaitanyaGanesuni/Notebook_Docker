package app.orderflow.gateway.model;

import java.time.Duration;
import java.util.Arrays;

public enum Timeframe {
    M1("1m", Duration.ofSeconds(20)),
    M5("5m", Duration.ofSeconds(60)),
    M15("15m", Duration.ofMinutes(2)),
    H1("1h", Duration.ofMinutes(5)),
    D1("1D", Duration.ofMinutes(30)),
    W1("1W", Duration.ofMinutes(30));

    public final String code;
    /** How long a fetched history may be reused. */
    public final Duration ttl;

    Timeframe(String code, Duration ttl) {
        this.code = code;
        this.ttl = ttl;
    }

    public static Timeframe of(String code) {
        return Arrays.stream(values()).filter(t -> t.code.equals(code)).findFirst().orElseThrow(() -> new IllegalArgumentException("Unknown timeframe"));
    }
}
