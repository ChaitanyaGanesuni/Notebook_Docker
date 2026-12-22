package app.orderflow.gateway.provider.twelvedata;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class CreditBudgetTest {
    private Instant now = Instant.parse("2025-12-11T23:50:00Z");
    private final CreditBudget budget = new CreditBudget(8, 20, new Clock() {
        @Override
        public ZoneId getZone() {
            return ZoneOffset.UTC;
        }

        @Override
        public Clock withZone(ZoneId zone) {
            return this;
        }

        @Override
        public Instant instant() {
            return now;
        }
    });

    @Test
    void staysInsideMinuteAndDay() {
        assertThat(budget.take(8, 0)).isTrue();
        assertThat(budget.take(1, 0)).isFalse();
        now = now.plus(Duration.ofSeconds(62));
        assertThat(budget.take(8, 0)).isTrue();
        now = now.plus(Duration.ofSeconds(62));
        assertThat(budget.available(0)).isEqualTo(4);
        assertThat(budget.available(2)).isEqualTo(2);
        assertThat(budget.take(4, 0)).isTrue();
        assertThat(budget.dayUsedUp(0)).isTrue();
        now = Instant.parse("2025-12-12T00:01:00Z");
        assertThat(budget.available(0)).isEqualTo(8);
    }
}
