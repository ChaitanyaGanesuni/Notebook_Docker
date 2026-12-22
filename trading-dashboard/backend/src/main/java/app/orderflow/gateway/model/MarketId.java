package app.orderflow.gateway.model;

import java.time.DayOfWeek;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.ZonedDateTime;

/** Trading hours match {@code frontend/src/lib/markets.ts}. Exchange holidays are not modelled. */
public enum MarketId {
    NSE("Asia/Kolkata", 555, 930, false),
    BSE("Asia/Kolkata", 555, 930, false),
    US("America/New_York", 570, 960, false),
    CRYPTO("UTC", 0, 1440, true),
    FOREX("UTC", 0, 1440, false),
    COMMODITY("UTC", 0, 1440, false);

    public final ZoneId zone;
    private final int open;
    private final int close;
    private final boolean everyDay;

    MarketId(String zone, int open, int close, boolean everyDay) {
        this.zone = ZoneId.of(zone);
        this.open = open;
        this.close = close;
        this.everyDay = everyDay;
    }

    public boolean roundTheClock() {
        return open == 0;
    }

    public LocalDate dateOf(long epochSecond) {
        return Instant.ofEpochSecond(epochSecond).atZone(zone).toLocalDate();
    }

    public boolean inSession(long epochMs) {
        ZonedDateTime t = Instant.ofEpochMilli(epochMs).atZone(zone);
        int m = t.getHour() * 60 + t.getMinute();
        DayOfWeek d = t.getDayOfWeek();
        boolean tradingDay = everyDay || (d != DayOfWeek.SATURDAY && (d != DayOfWeek.SUNDAY || roundTheClock()));
        return tradingDay && m >= open && m < close;
    }
}
