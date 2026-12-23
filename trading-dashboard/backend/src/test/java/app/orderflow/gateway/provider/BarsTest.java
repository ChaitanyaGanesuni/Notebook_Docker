package app.orderflow.gateway.provider;

import static org.assertj.core.api.Assertions.assertThat;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import java.time.ZonedDateTime;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.Test;

class BarsTest {
    private static long at(String istTime) {
        return ZonedDateTime.parse(istTime + "+05:30[Asia/Kolkata]").toEpochSecond();
    }

    private static Candle day(String date, double close) {
        return new Candle(at(date + "T00:00:00"), close - 1, close + 2, close - 3, close, 10);
    }

    @Test
    void hoursStartAtTheOpen() {
        long open = at("2025-12-11T09:15:00");
        List<Candle> five = IntStream.range(0, 75).mapToObj(i -> new Candle(open + i * 300L, 100 + i, 101 + i, 99 + i, 100.5 + i, 2)).toList();
        List<Candle> hours = Bars.group(five, 3600);
        assertThat(hours).hasSize(7);
        assertThat(hours.getFirst()).isEqualTo(new Candle(open, 100, 112, 99, 111.5, 24));
        assertThat(hours.getLast()).isEqualTo(new Candle(at("2025-12-11T15:15:00"), 172, 175, 171, 174.5, 6));
    }

    @Test
    void weeksStartAtTheirFirstTradingDay() {
        List<Candle> weeks = Bars.weekly(List.of(day("2025-12-04", 50), day("2025-12-05", 52), day("2025-12-09", 40), day("2025-12-10", 45)), MarketId.NSE);
        assertThat(weeks).containsExactly(new Candle(at("2025-12-04T00:00:00"), 49, 54, 47, 52, 20), new Candle(at("2025-12-09T00:00:00"), 39, 47, 37, 45, 20));
    }

    @Test
    void newerBarsReplaceOlderOnes() {
        assertThat(Bars.merge(List.of(day("2025-12-10", 45), day("2025-12-09", 40)), List.of(day("2025-12-10", 46), day("2025-12-11", 47)))).containsExactly(day("2025-12-09", 40), day("2025-12-10", 46), day("2025-12-11", 47));
    }
}
