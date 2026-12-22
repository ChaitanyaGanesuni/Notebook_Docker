package app.orderflow.gateway.market;

import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ConcurrentSkipListMap;
import java.util.concurrent.atomic.AtomicBoolean;

/** Everything the gateway holds for one market. Providers write to it, the API reads from it. */
public final class MarketBook {
    private final MarketId market;
    private final Map<String, SeriesState> series = new ConcurrentSkipListMap<>();
    /** Symbols the provider does not carry or could not return. */
    private final Map<String, String> failed = new ConcurrentHashMap<>();
    private final List<String> symbols;
    private final AtomicBoolean reload = new AtomicBoolean();
    private volatile MarketStatus status;
    private volatile long lastViewed;

    public MarketBook(MarketId market, List<String> symbols, MarketStatus status) {
        this.market = market;
        this.symbols = symbols;
        this.status = status;
        for (String s : symbols) series.put(s, new SeriesState(s, market));
    }

    public MarketId market() {
        return market;
    }

    public List<String> symbols() {
        return symbols;
    }

    public SeriesState get(String symbol) {
        return series.get(symbol);
    }

    public void fail(String symbol, String why) {
        failed.put(symbol, why);
    }

    public Map<String, String> failures() {
        return Map.copyOf(failed);
    }

    public int pending() {
        return (int) series.entrySet().stream().filter(e -> !e.getValue().loaded() && !failed.containsKey(e.getKey())).count();
    }

    public List<SeriesState.Snapshot> snapshots() {
        LocalDate newest = newestDay();
        // One board shows one trading day.
        return series.values().stream().filter(s -> s.loaded() && s.sessionDate().equals(newest)).map(SeriesState::snapshot).toList();
    }

    public LocalDate newestDay() {
        return series.values().stream().map(SeriesState::sessionDate).filter(Objects::nonNull).max(Comparator.naturalOrder()).orElse(null);
    }

    /** Forget instruments still on an earlier day, so that they count as pending again. */
    public void dropBehind() {
        LocalDate newest = newestDay();
        if (newest != null) series.replaceAll((symbol, s) -> s.behind(newest) ? new SeriesState(symbol, market) : s);
    }

    public List<Object[]> drain() {
        List<Object[]> rows = new ArrayList<>();
        for (SeriesState s : series.values()) {
            Object[] row = s.drain();
            if (row != null) rows.add(row);
        }
        return rows;
    }

    /** Ask connected dashboards to fetch the board again. */
    public void requestReload() {
        reload.set(true);
    }

    public boolean takeReload() {
        return reload.getAndSet(false);
    }

    public MarketStatus status() {
        return status;
    }

    public void status(MarketStatus next) {
        this.status = next;
    }

    public void viewed(long nowMs) {
        lastViewed = nowMs;
    }

    public long lastViewed() {
        return lastViewed;
    }
}
