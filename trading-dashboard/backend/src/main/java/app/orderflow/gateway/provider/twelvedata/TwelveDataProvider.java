package app.orderflow.gateway.provider.twelvedata;

import app.orderflow.gateway.config.GatewayProperties;
import app.orderflow.gateway.market.MarketBook;
import app.orderflow.gateway.market.Universe;
import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.DataMode;
import app.orderflow.gateway.model.IndexQuote;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import app.orderflow.gateway.model.Timeframe;
import app.orderflow.gateway.provider.Http;
import app.orderflow.gateway.provider.MarketDataProvider;
import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import app.orderflow.gateway.provider.ReconnectingSocket;
import java.net.URI;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * US stocks, crypto, forex and commodities through Twelve Data.
 *
 * <p>Without a streaming plan prices are polled in turn within the credit limit, only while someone is watching, and the
 * market is reported as delayed.
 */
@Component
@Order(3)
public class TwelveDataProvider implements MarketDataProvider {
    private static final Logger log = LoggerFactory.getLogger(TwelveDataProvider.class);
    private static final long WATCHED_MS = 90_000;
    private static final long INDEX_MS = 15 * 60_000;

    private final GatewayProperties.TwelveData props;
    private final TwelveDataClient client;
    private final CreditBudget budget;
    private final JsonMapper json;
    private final Clock clock;
    private final Map<MarketId, MarketBook> books = new ConcurrentHashMap<>();
    private final Map<String, IndexQuote> indexCache = new ConcurrentHashMap<>();
    private volatile long indexAt;
    /** Fetches left to do one symbol at a time, after a batch was refused because of one of its symbols. */
    private final Map<MarketId, Integer> solo = new ConcurrentHashMap<>();
    private volatile boolean soloIndices;
    /** Credits a day held back from background polling so that opening a chart still works. */
    private final int reserve;
    /** Credits a minute that loading and polling may use. The rest is for charts. */
    private final int background;
    private volatile boolean keyRefused;
    private ReconnectingSocket socket;
    private volatile Consumer<String> send;

    public TwelveDataProvider(GatewayProperties props, JsonMapper json, Clock clock) {
        this.props = props.twelveData();
        this.json = json;
        this.clock = clock;
        this.client = new TwelveDataClient(this.props, json);
        this.budget = new CreditBudget(this.props.creditsPerMinute(), this.props.creditsPerDay(), clock);
        this.reserve = this.props.creditsPerDay() / 10;
        this.background = this.props.creditsPerMinute() - this.props.creditsPerMinute() / 4;
    }

    @Override
    public String id() {
        return "Twelve Data";
    }

    @Override
    public Set<MarketId> markets() {
        return Set.of(MarketId.US, MarketId.CRYPTO, MarketId.FOREX, MarketId.COMMODITY);
    }

    @Override
    public boolean configured() {
        return !props.apiKey().isBlank();
    }

    private String problem() {
        if (props.apiKey().isBlank()) return "Twelve Data API key is not set on the gateway";
        return keyRefused ? "Twelve Data refused the API key" : null;
    }

    @Override
    public MarketStatus readiness(MarketId market) {
        String problem = problem();
        return new MarketStatus(problem == null ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), problem);
    }

    @Override
    public void start(MarketBook book) {
        books.put(book.market(), book);
        Thread.ofVirtual().name("twelvedata-" + book.market()).start(() -> run(book));
    }

    private void run(MarketBook book) {
        ArrayDeque<String> queue = new ArrayDeque<>(book.symbols());
        while (!Thread.currentThread().isInterrupted()) {
            long wait = 1000;
            try {
                wait = step(book, queue);
            } catch (ProviderException e) {
                log.warn("Twelve Data {}: {}", book.market(), e.getMessage());
                if (e.kind() == Kind.AUTH) keyRefused = true;
                if (e.kind() == Kind.RATE_LIMIT) budget.exhaustMinute();
                boolean some = !book.snapshots().isEmpty() && e.kind() != Kind.AUTH;
                book.status(new MarketStatus(some ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), e.getMessage()));
                wait = e.kind() == Kind.RATE_LIMIT ? 5_000 : 30_000;
            } catch (RuntimeException e) {
                log.error("Twelve Data {} failed", book.market(), e);
                wait = 30_000;
            }
            try {
                Thread.sleep(wait);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    /** Fetch one batch if the budget allows it. Returns how long to wait before the next step, ms. */
    private long step(MarketBook book, ArrayDeque<String> queue) {
        if (keyRefused) return 60_000;
        long now = clock.millis();
        boolean first = book.pending() > 0;
        publish(book);
        if (!first) {
            if (props.streaming()) connect();
            boolean poll = !streaming() && book.market().inSession(now) && now - book.lastViewed() < WATCHED_MS;
            if (!poll) return 1000;
        }
        int room = budget.available(reserve) - (budget.perMinute() - background);
        // Small leftovers are saved up, so that one request carries a useful batch.
        int alone = solo.getOrDefault(book.market(), 0);
        int want = Math.min(first ? book.pending() : queue.size(), alone > 0 ? 1 : Math.min(8, background));
        if (room < want || want == 0) return 1000;

        List<String> batch = new ArrayList<>();
        for (int i = queue.size(); i > 0 && batch.size() < want; i--) {
            String s = queue.poll();
            boolean failed = book.failures().containsKey(s);
            if (!failed && (!first || !book.get(s).loaded())) batch.add(s);
            if (!failed) queue.add(s);
        }
        if (batch.isEmpty() || !budget.take(batch.size(), reserve)) return 1000;
        LocalDate today = book.market().dateOf(now / 1000);
        Map<String, TwelveDataClient.History> history;
        try {
            history = client.history(book.market(), batch, "5min", book.market().roundTheClock() ? 330 : 170);
        } catch (ProviderException e) {
            if (e.kind() != Kind.NOT_AVAILABLE || batch.size() == 1) throw e;
            log.warn("{}. Asking for {} one at a time", e.getMessage(), batch);
            solo.put(book.market(), batch.size());
            queue.removeAll(batch);
            batch.reversed().forEach(queue::addFirst);
            return 250;
        }
        if (alone > 0) solo.put(book.market(), alone - 1);
        history.forEach((s, h) -> {
            if (h.bars().isEmpty()) {
                log.warn("Twelve Data has no {}: {}", s, h.error());
                if (!book.get(s).loaded()) book.fail(s, h.error());
                return;
            }
            book.get(s).load(h.bars(), null);
            book.get(s).fetched(today);
        });
        book.dropBehind();
        book.requestReload();
        publish(book);
        return 250;
    }

    private boolean streaming() {
        return props.streaming() && send != null;
    }

    private void publish(MarketBook book) {
        if (streaming() && book.pending() == 0) {
            book.status(new MarketStatus(DataMode.LIVE, id(), null));
            return;
        }
        if (budget.dayUsedUp(reserve)) {
            boolean some = !book.snapshots().isEmpty();
            book.status(new MarketStatus(some ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), "Today's Twelve Data credits are used up. Prices resume after 00:00 UTC"));
            return;
        }
        long minutes = Math.max(1, Math.ceilDiv(book.symbols().size() - book.failures().size(), Math.max(1, background)));
        book.status(new MarketStatus(DataMode.DELAYED, id(), "Each price refreshes about every " + (minutes == 1 ? "minute" : minutes + " minutes") + " within the Twelve Data plan limit"));
    }

    private synchronized void connect() {
        if (socket != null) return;
        socket = new ReconnectingSocket("twelvedata-stream", () -> URI.create(props.wsUrl() + "?apikey=" + Http.enc(props.apiKey())), Duration.ofSeconds(60), "{\"action\":\"heartbeat\"}", new ReconnectingSocket.Events() {
            @Override
            public void opened(Consumer<String> out) {
                send = out;
                subscribed.clear();
                books.values().forEach(TwelveDataProvider.this::subscribe);
            }

            @Override
            public void text(String message) {
                price(json.readTree(message));
            }

            @Override
            public void closed() {
                send = null;
            }
        });
    }

    private final Set<MarketId> subscribed = ConcurrentHashMap.newKeySet();

    private void subscribe(MarketBook book) {
        Consumer<String> out = send;
        if (out == null || !subscribed.add(book.market())) return;
        List<String> live = book.symbols().stream().filter(s -> !book.failures().containsKey(s)).toList();
        out.accept("{\"action\":\"subscribe\",\"params\":{\"symbols\":\"" + String.join(",", live) + "\"}}");
    }

    private void price(JsonNode m) {
        if (!m.path("event").asString("").equals("price")) {
            if (m.path("fails").size() > 0) log.warn("Twelve Data does not stream {} of the requested symbols on this plan", m.path("fails").size());
            return;
        }
        String symbol = m.path("symbol").asString("");
        long ts = m.path("timestamp").asLong(0) * 1000;
        double volume = m.has("day_volume") ? m.path("day_volume").asDouble(-1) : -1;
        for (MarketBook b : books.values()) if (b.get(symbol) != null) {
            if (b.get(symbol).tick(m.path("price").asDouble(0), volume, 0, ts > 0 ? ts : clock.millis())) b.requestReload();
        }
    }

    @Override
    public List<Candle> candles(MarketId market, String symbol, Timeframe tf) {
        String problem = problem();
        if (problem != null) throw new ProviderException(Kind.AUTH, problem);
        if (!budget.take(1, 0)) throw new ProviderException(Kind.RATE_LIMIT, "The Twelve Data credit limit was reached. Try again in a minute");
        String interval = switch (tf) {
            case M1 -> "1min";
            case M5 -> "5min";
            case M15 -> "15min";
            case H1 -> "1h";
            case D1 -> "1day";
            case W1 -> "1week";
        };
        TwelveDataClient.History h = client.history(market, List.of(symbol), interval, 500).get(symbol);
        if (h.bars().isEmpty()) throw new ProviderException(Kind.NOT_AVAILABLE, h.error());
        return h.bars();
    }

    /** Returns what is cached and refreshes it in the background, so the header never waits for credits. */
    @Override
    public List<IndexQuote> indices(Collection<Universe.Index> wanted) {
        long now = clock.millis();
        List<String> symbols = wanted.stream().map(Universe.Index::symbol).toList();
        if (problem() == null && now - indexAt > INDEX_MS && budget.take(symbols.size(), reserve)) {
            indexAt = now;
            Thread.ofVirtual().name("twelvedata-indices").start(() -> {
                try {
                    Map<String, TwelveDataClient.Quote> quotes = new HashMap<>();
                    if (soloIndices) for (String s : symbols) quotes.putAll(client.quotes(List.of(s)));
                    else quotes.putAll(client.quotes(symbols));
                    for (Universe.Index i : wanted) {
                        TwelveDataClient.Quote q = quotes.get(i.symbol());
                        if (q != null) indexCache.put(i.id(), new IndexQuote(i.id(), q.ltp(), q.prevClose(), q.tsMs(), DataMode.DELAYED));
                    }
                } catch (RuntimeException e) {
                    log.warn("Twelve Data indices: {}", e.getMessage());
                    if (e instanceof ProviderException p && p.kind() == Kind.NOT_AVAILABLE) {
                        soloIndices = true;
                        indexAt = 0;
                    }
                }
            });
        }
        return wanted.stream().map(i -> indexCache.get(i.id())).filter(q -> q != null).toList();
    }
}
