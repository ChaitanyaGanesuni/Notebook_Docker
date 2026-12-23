package app.orderflow.stub;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.util.concurrent.atomic.AtomicReference;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Primary;

/** A clock that runs at normal speed from wherever a test puts it. */
@TestConfiguration
public class MovingClock {
    private static final AtomicReference<Duration> SHIFT = new AtomicReference<>(Duration.ZERO);

    public static void moveTo(String ist) {
        SHIFT.set(Duration.between(Instant.now(), at(ist)));
    }

    public static Instant at(String ist) {
        return LocalDateTime.parse(ist).atZone(ZoneId.of("Asia/Kolkata")).toInstant();
    }

    @Bean
    @Primary
    Clock testClock() {
        return new Clock() {
            @Override
            public Instant instant() {
                return Instant.now().plus(SHIFT.get());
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
    }
}
