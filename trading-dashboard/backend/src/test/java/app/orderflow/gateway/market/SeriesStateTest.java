package app.orderflow.gateway.market;

import static org.assertj.core.api.Assertions.assertThat;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import java.time.ZonedDateTime;
import java.util.List;
import org.junit.jupiter.api.Test;

class SeriesStateTest {
    private static long at(String istTime) {
        return ZonedDateTime.parse(istTime + "+05:30[Asia/Kolkata]").toEpochSecond();
    }

    private static Candle bar(String t, double close, double volume) {
        return new Candle(at(t), close, close, close, close, volume);
    }

    private final SeriesState s = new SeriesState("SWIGGY", MarketId.NSE);

    private void loadThursday() {
        s.load(List.of(bar("2025-12-10T15:25:00", 192.8, 900), bar("2025-12-11T09:15:00", 195, 1000), bar("2025-12-11T09:20:00", 196, 500)), null);
    }

    @Test
    void keepsOnlyTheLatestDayAndDerivesThePreviousClose() {
        loadThursday();
        SeriesState.Snapshot x = s.snapshot();
        assertThat(x.candles()).hasSize(2);
        assertThat(x.prevClose()).isEqualTo(192.8);
        assertThat(x.volume()).isEqualTo(1500);
        assertThat(x.ltp()).isEqualTo(196);
        assertThat(x.oiPct()).isNull();
    }

    @Test
    void ticksGrowTheCurrentBarThenOpenTheNext() {
        loadThursday();
        s.tick(198, 1600, 0, at("2025-12-11T09:22:00") * 1000);
        s.tick(197, 1650, 0, at("2025-12-11T09:25:01") * 1000);
        List<Candle> bars = s.snapshot().candles();
        assertThat(bars).hasSize(3);
        assertThat(bars.get(1)).isEqualTo(new Candle(at("2025-12-11T09:20:00"), 196, 198, 196, 198, 600));
        assertThat(bars.get(2)).isEqualTo(new Candle(at("2025-12-11T09:25:00"), 198, 198, 197, 197, 50));
    }

    @Test
    void ignoresOldTicksAndTicksOutsideTradingHours() {
        loadThursday();
        s.drain();
        s.tick(500, 9999, 0, at("2025-12-11T09:19:00") * 1000);
        s.tick(500, 9999, 0, at("2025-12-11T16:05:00") * 1000);
        assertThat(s.drain()).isNull();
        assertThat(s.snapshot().ltp()).isEqualTo(196);
    }

    @Test
    void aNewDayStartsOnlyWhenTradingIsSeen() {
        loadThursday();
        s.openInterest(1100);
        // A holiday: the feed repeats the last values.
        assertThat(s.tick(196.1, 1500, 192.8, at("2025-12-12T09:30:00") * 1000)).isFalse();
        assertThat(s.snapshot().candles()).hasSize(2);
        // Volume has started again from a small number.
        assertThat(s.tick(199, 40, 196.2, at("2025-12-12T09:30:05") * 1000)).isTrue();
        s.openInterest(1210);
        SeriesState.Snapshot x = s.snapshot();
        assertThat(x.candles()).containsExactly(new Candle(at("2025-12-12T09:30:00"), 199, 199, 199, 199, 40));
        assertThat(x.prevClose()).isEqualTo(196.2);
        assertThat(x.volume()).isEqualTo(40);
        assertThat(x.oiPct()).isEqualTo(10.0);
    }

    @Test
    void sendsEachChangeOnce() {
        loadThursday();
        s.drain();
        assertThat(s.drain()).isNull();
        s.tick(197, 1501, 0, at("2025-12-11T09:21:00") * 1000);
        assertThat(s.drain()).containsExactly("SWIGGY", 197.0, 1501.0, null, at("2025-12-11T09:21:00") * 1000);
        assertThat(s.drain()).isNull();
    }
}
