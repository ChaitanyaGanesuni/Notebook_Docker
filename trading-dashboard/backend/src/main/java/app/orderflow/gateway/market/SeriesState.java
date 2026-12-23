package app.orderflow.gateway.market;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;

/** Today's five-minute bars and latest quote for one instrument. */
public final class SeriesState {
    public static final int BAR_SECONDS = 300;

    public record Snapshot(String symbol, double ltp, double prevClose, double volume, Double oiPct, long ts, List<Candle> candles) {}

    private final String symbol;
    private final MarketId market;
    private final List<Candle> bars = new ArrayList<>();
    private double ltp;
    private double prevClose;
    private double volume;
    private Double oiBase;
    private Double oi;
    private long ts;
    /** Market date on which history was last fetched. */
    private LocalDate fetchedOn;
    private boolean dirty;

    public SeriesState(String symbol, MarketId market) {
        this.symbol = symbol;
        this.market = market;
    }

    /**
     * Replace the bars with provider history that may span several days: the latest day becomes the session.
     *
     * @param officialClose the exchange's previous close when known, otherwise the last earlier bar is used
     */
    public synchronized void load(List<Candle> history, Double officialClose) {
        if (history.isEmpty()) return;
        LocalDate day = market.dateOf(history.getLast().t());
        if (!bars.isEmpty() && !day.equals(sessionDate())) volume = 0;
        double before = 0;
        double traded = 0;
        bars.clear();
        for (Candle c : history) {
            if (market.dateOf(c.t()).equals(day)) {
                bars.add(c);
                traded += c.v();
            } else {
                before = c.c();
            }
        }
        if (officialClose != null && officialClose > 0) prevClose = officialClose;
        else if (before > 0) prevClose = before;
        else if (prevClose == 0) prevClose = bars.getFirst().o();
        long barTime = bars.getLast().t() * 1000;
        // A tick that arrived while history was loading is newer than the last bar's close.
        if (ts < barTime) {
            ltp = bars.getLast().c();
            ts = barTime;
        }
        volume = Math.max(volume, traded);
        dirty = true;
    }

    /** Price known before history arrives. Does not create a bar. */
    public synchronized void quote(double price, double cumulativeVolume) {
        ltp = price;
        volume = Math.max(volume, cumulativeVolume);
    }

    /**
     * The exchange's own last price and volume for the day already loaded. They can differ from the bars, because the
     * opening and closing auctions fall outside them. Does not move the clock.
     */
    public synchronized void settle(double price, double cumulativeVolume) {
        if (bars.isEmpty() || price <= 0 || (price == ltp && cumulativeVolume <= volume)) return;
        ltp = price;
        volume = Math.max(volume, cumulativeVolume);
        dirty = true;
    }

    /**
     * @param cumulativeVolume the day's volume, or a negative number when the feed has none
     * @param officialClose the previous close when the feed sends it, otherwise 0
     * @return true when this tick opened a new trading day
     */
    public synchronized boolean tick(double price, double cumulativeVolume, double officialClose, long tsMs) {
        if (price <= 0 || tsMs < ts) return false;
        if (!market.inSession(tsMs)) {
            // Closing snapshots must not move the clock or open a bar outside trading hours.
            if (bars.isEmpty()) ltp = price;
            return false;
        }
        if (!bars.isEmpty() && market.dateOf(tsMs / 1000).isAfter(sessionDate())) {
            // On a holiday the feed only repeats old values, so ask for proof of trading: volume that started again.
            boolean traded = cumulativeVolume < 0 ? price != ltp : cumulativeVolume > 0 && cumulativeVolume < volume;
            if (!traded) return false;
            prevClose = officialClose > 0 ? officialClose : ltp;
            if (oi != null) oiBase = oi;
            bars.clear();
            bars.add(new Candle(tsMs / 1000 / BAR_SECONDS * BAR_SECONDS, price, price, price, price, Math.max(0, cumulativeVolume)));
            volume = Math.max(0, cumulativeVolume);
            ltp = price;
            ts = tsMs;
            dirty = true;
            return true;
        }
        double added = cumulativeVolume < 0 ? 0 : Math.max(0, cumulativeVolume - volume);
        if (price == ltp && added == 0) {
            ts = tsMs;
            return false;
        }
        if (!bars.isEmpty()) {
            long t = tsMs / 1000 / BAR_SECONDS * BAR_SECONDS;
            Candle last = bars.getLast();
            if (t > last.t()) bars.add(new Candle(t, last.c(), last.c(), last.c(), last.c(), 0).with(price, added));
            else bars.set(bars.size() - 1, last.with(price, added));
        }
        ltp = price;
        volume += added;
        ts = tsMs;
        dirty = true;
        return false;
    }

    public synchronized void openInterest(double value) {
        if (value > 0 && (oi == null || oi != value)) {
            oi = value;
            dirty = dirty || oiBase != null;
        }
    }

    public synchronized void openInterestBase(double value) {
        if (value > 0) {
            oiBase = value;
            dirty = true;
        }
    }

    private Double oiPct() {
        return oi == null || oiBase == null ? null : Math.round((oi / oiBase - 1) * 10_000) / 100.0;
    }

    public synchronized boolean loaded() {
        return !bars.isEmpty();
    }

    public synchronized void fetched(LocalDate on) {
        fetchedOn = on;
    }

    /** True when other instruments have moved on to {@code newest} and this one has not been fetched since. */
    public synchronized boolean behind(LocalDate newest) {
        return !bars.isEmpty() && sessionDate().isBefore(newest) && (fetchedOn == null || fetchedOn.isBefore(newest));
    }

    public synchronized LocalDate sessionDate() {
        return bars.isEmpty() ? null : market.dateOf(bars.getLast().t());
    }

    public synchronized Snapshot snapshot() {
        return new Snapshot(symbol, ltp, prevClose, volume, oiPct(), ts, List.copyOf(bars));
    }

    /** {@code [symbol, ltp, volume, oiPct, ts]}, or null when nothing changed since the last call. */
    public synchronized Object[] drain() {
        if (!dirty || bars.isEmpty()) return null;
        dirty = false;
        return new Object[] {symbol, ltp, volume, oiPct(), ts};
    }
}
