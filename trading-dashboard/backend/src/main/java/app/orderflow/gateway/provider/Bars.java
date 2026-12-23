package app.orderflow.gateway.provider;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import java.time.DayOfWeek;
import java.time.LocalDate;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.TreeMap;

/** Joins and regroups price bars. */
public final class Bars {
    private Bars() {}

    /** One list in time order. Where both have a bar for the same time, the one from {@code newer} is kept. */
    public static List<Candle> merge(Collection<Candle> older, Collection<Candle> newer) {
        TreeMap<Long, Candle> out = new TreeMap<>();
        older.forEach(c -> out.put(c.t(), c));
        newer.forEach(c -> out.put(c.t(), c));
        return List.copyOf(out.values());
    }

    /** Weekly bars from daily ones. A week starts at its first trading day. */
    public static List<Candle> weekly(List<Candle> days, MarketId market) {
        List<Candle> out = new ArrayList<>();
        LocalDate week = null;
        for (Candle d : days) {
            LocalDate monday = market.dateOf(d.t()).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            if (monday.equals(week)) out.add(join(out.removeLast(), d));
            else out.add(d);
            week = monday;
        }
        return out;
    }

    /** Longer bars from one day's short ones, counted from the first bar as Indian exchanges do: 09:15, 10:15 and so on. */
    public static List<Candle> group(List<Candle> day, int seconds) {
        List<Candle> out = new ArrayList<>();
        long part = -1;
        for (Candle c : day) {
            long n = (c.t() - day.getFirst().t()) / seconds;
            if (n == part) out.add(join(out.removeLast(), c));
            else out.add(new Candle(day.getFirst().t() + n * seconds, c.o(), c.h(), c.l(), c.c(), c.v()));
            part = n;
        }
        return out;
    }

    private static Candle join(Candle a, Candle b) {
        return new Candle(a.t(), a.o(), Math.max(a.h(), b.h()), Math.min(a.l(), b.l()), b.c(), a.v() + b.v());
    }
}
