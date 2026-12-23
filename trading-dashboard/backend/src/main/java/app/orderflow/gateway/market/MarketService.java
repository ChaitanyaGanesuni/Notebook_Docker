package app.orderflow.gateway.market;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.DataMode;
import app.orderflow.gateway.model.IndexQuote;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import app.orderflow.gateway.model.Timeframe;
import app.orderflow.gateway.provider.MarketDataProvider;
import app.orderflow.gateway.provider.ProviderException;
import java.time.Clock;
import java.util.ArrayList;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;

/** Chooses a provider per market, starts it on first use and caches chart history. */
@Service
public class MarketService {
    private record Cached(long until, List<Candle> bars) {}

    private final Map<MarketId, MarketDataProvider> providers = new EnumMap<>(MarketId.class);
    /** Markets for which no provider has been set up, and what to say about them. */
    private final Map<MarketId, String> missing = new EnumMap<>(MarketId.class);
    private final Map<MarketId, MarketBook> books = new ConcurrentHashMap<>();
    private final Map<String, Cached> history = new ConcurrentHashMap<>();
    private final Map<String, ReentrantLock> loading = new ConcurrentHashMap<>();
    private final Universe universe;
    private final Clock clock;

    public MarketService(List<MarketDataProvider> found, Universe universe, Clock clock) {
        this.universe = universe;
        this.clock = clock;
        for (MarketId m : MarketId.values()) {
            List<MarketDataProvider> able = found.stream().filter(p -> p.markets().contains(m)).toList();
            if (able.isEmpty()) continue;
            Optional<MarketDataProvider> chosen = able.stream().filter(MarketDataProvider::configured).findFirst();
            providers.put(m, chosen.orElse(able.getFirst()));
            if (chosen.isEmpty()) missing.put(m, "No key is set on the gateway for " + able.stream().map(MarketDataProvider::id).collect(Collectors.joining(" or ")));
        }
    }

    public MarketStatus status(MarketId market) {
        MarketDataProvider p = providers.get(market);
        if (p == null) return new MarketStatus(DataMode.UNAVAILABLE, "", "No provider is set up for this market");
        if (missing.containsKey(market)) return new MarketStatus(DataMode.UNAVAILABLE, "", missing.get(market));
        MarketStatus ready = p.readiness(market);
        MarketBook book = books.get(market);
        return ready.mode() == DataMode.UNAVAILABLE || book == null ? ready : book.status();
    }

    /** The market's book, started if this is the first request for it. */
    public MarketBook open(MarketId market) {
        MarketStatus now = status(market);
        if (now.mode() == DataMode.UNAVAILABLE && !books.containsKey(market)) throw new ProviderException(ProviderException.Kind.NOT_AVAILABLE, now.reason());
        MarketBook book = books.computeIfAbsent(market, m -> {
            MarketBook b = new MarketBook(m, universe.symbols(m), new MarketStatus(DataMode.DELAYED, now.provider(), "Loading"));
            providers.get(m).start(b);
            return b;
        });
        book.viewed(clock.millis());
        return book;
    }

    public MarketBook running(MarketId market) {
        return books.get(market);
    }

    public List<Candle> candles(String id, Timeframe tf) {
        Universe.Ref ref = universe.find(id).orElseThrow(() -> new IllegalArgumentException("Unknown instrument"));
        String key = id + "|" + tf.code;
        // One request per key at a time: others wait for its result instead of spending credits.
        ReentrantLock lock = loading.computeIfAbsent(key, k -> new ReentrantLock());
        lock.lock();
        try {
            Cached hit = history.get(key);
            if (hit != null && clock.millis() < hit.until()) return hit.bars();
            List<Candle> bars = providers.get(ref.market()).candles(ref.market(), ref.symbol(), tf);
            history.put(key, new Cached(clock.millis() + tf.ttl.toMillis(), bars));
            return bars;
        } finally {
            lock.unlock();
        }
    }

    @Scheduled(fixedRate = 60_000)
    void evict() {
        long now = clock.millis();
        history.values().removeIf(c -> now >= c.until());
    }

    public List<IndexQuote> indices() {
        List<IndexQuote> out = new ArrayList<>();
        for (MarketDataProvider p : List.copyOf(new java.util.LinkedHashSet<>(providers.values()))) out.addAll(p.indices(universe.indices().stream().filter(i -> providers.get(i.market()) == p).toList()));
        return out;
    }
}
