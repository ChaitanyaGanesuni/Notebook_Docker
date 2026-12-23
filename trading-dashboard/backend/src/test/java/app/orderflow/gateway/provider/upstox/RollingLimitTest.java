package app.orderflow.gateway.provider.upstox;

import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import app.orderflow.gateway.provider.ProviderException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class RollingLimitTest {
    private Instant now = Instant.parse("2025-12-11T06:51:00Z");
    private final Clock clock = new Clock() {
        @Override
        public Instant instant() {
            return now;
        }

        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }
    };

    @Test
    void leavesRoomForChartsAndRefillsAsRequestsAge() {
        RollingLimit limit = new RollingLimit(10, Duration.ofMinutes(30), clock);
        for (int i = 0; i < 8; i++) {
            limit.take(2);
            now = now.plusSeconds(60);
        }
        assertThatThrownBy(() -> limit.take(2)).isInstanceOf(ProviderException.class).hasMessageContaining("about 22 min");
        limit.take(0);
        limit.take(0);
        assertThatThrownBy(() -> limit.take(0)).isInstanceOf(ProviderException.class);
        now = now.plus(Duration.ofMinutes(24));
        assertThatCode(() -> limit.take(2)).doesNotThrowAnyException();
    }
}
