package app.orderflow.gateway.provider.kite;

import app.orderflow.gateway.config.GatewayProperties;
import app.orderflow.gateway.market.MarketBook;
import app.orderflow.gateway.market.SeriesState;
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
import java.nio.ByteBuffer;
import java.time.Clock;
import java.time.DayOfWeek;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.temporal.TemporalAdjusters;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import java.util.function.Consumer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** NSE and BSE through Zerodha Kite Connect: history over REST, then live binary ticks. */
@Component
@Order(1)
public class KiteProvider implements MarketDataProvider {
    private static final Logger log = LoggerFactory.getLogger(KiteProvider.class);
    private static final int HISTORY_DAYS = 6;

    /** Where a token's ticks go. */
    private record Route(MarketBook book, String symbol, boolean future) {}

    private final KiteCredentials credentials;
    private final KiteClient client;
    private final GatewayProperties.Kite props;
    private final Clock clock;
    private final Map<Long, Route> routes = new ConcurrentHashMap<>();
    private final Map<MarketId, MarketBook> books = new ConcurrentHashMap<>();
    private final Map<MarketId, Map<String, Long>> tokens = new ConcurrentHashMap<>();
    private ReconnectingSocket socket;
    private volatile Consumer<String> send;
    private volatile boolean ticking;
    private volatile long droppedAt;
    /** Markets whose bars have a hole because the stream was down. */
    private final Set<MarketId> gaps = ConcurrentHashMap.newKeySet();
    private final ReentrantLock indexLock = new ReentrantLock();
    private volatile List<IndexQuote> indexCache = List.of();
    private volatile long indexAt;

    public KiteProvider(GatewayProperties props, JsonMapper json, Clock clock) {
        this.props = props.kite();
        this.clock = clock;
        this.credentials = new KiteCredentials(this.props);
        this.client = new KiteClient(this.props.baseUrl(), credentials, json, this.props.historicalPerSecond());
    }

    @Override
    public String id() {
        return "Kite Connect";
    }

    @Override
    public Set<MarketId> markets() {
        return Set.of(MarketId.NSE, MarketId.BSE);
    }

    @Override
    public MarketStatus readiness(MarketId market) {
        String problem = credentials.problem();
        return new MarketStatus(problem == null ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), problem);
    }

    @Override
    public void start(MarketBook book) {
        books.put(book.market(), book);
        Thread.ofVirtual().name("kite-" + book.market()).start(() -> run(book));
    }

    /** Load, then stay alive to retry failures, pick up a new daily token and fill gaps after a lost connection. */
    private void run(MarketBook book) {
        while (true) {
            try {
                String problem = credentials.problem();
                if (problem != null) {
                    book.status(new MarketStatus(DataMode.UNAVAILABLE, id(), problem));
                } else if (book.pending() > 0 || gaps.contains(book.market())) {
                    load(book, gaps.remove(book.market()));
                    book.requestReload();
                }
                if (credentials.problem() == null) publish(book);
                Thread.sleep(3000);
            } catch (InterruptedException e) {
                return;
            } catch (ProviderException e) {
                log.warn("Kite {}: {}", book.market(), e.getMessage());
                boolean some = book.snapshots().size() > 0 && e.kind() != Kind.AUTH;
                book.status(new MarketStatus(some ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), e.getMessage()));
                if (!sleep(e.kind() == Kind.AUTH ? 5_000 : 20_000)) return;
            } catch (RuntimeException e) {
                log.error("Kite {} failed", book.market(), e);
                if (!sleep(30_000)) return;
            }
        }
    }

    private void publish(MarketBook book) {
        book.status(ticking ? new MarketStatus(DataMode.LIVE, id(), null) : new MarketStatus(DataMode.DELAYED, id(), "Kite's live stream is reconnecting. Prices are from the last update"));
    }

    private void load(MarketBook book, boolean again) {
        String exchange = book.market().name();
        Map<String, Long> bySymbol = new HashMap<>();
        Set<String> wanted = Set.copyOf(book.symbols());
        for (KiteClient.Instrument i : client.instruments(exchange)) if (i.type().equals("EQ") && wanted.contains(i.symbol())) bySymbol.put(i.symbol(), i.token());
        tokens.put(book.market(), Map.copyOf(bySymbol));
        for (String s : book.symbols()) if (!bySymbol.containsKey(s)) book.fail(s, "Not listed on " + exchange);
        if (!book.failures().isEmpty()) log.warn("Not found on {}: {}", exchange, book.failures().keySet());

        Map<String, KiteClient.Quote> quotes = client.quotes(bySymbol.keySet().stream().map(s -> exchange + ":" + s).toList());
        for (String s : bySymbol.keySet()) {
            KiteClient.Quote q = quotes.get(exchange + ":" + s);
            if (q != null) book.get(s).quote(q.ltp(), q.volume());
        }
        bySymbol.forEach((s, token) -> routes.put(token, new Route(book, s, false)));
        connect();
        publish(book);

        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), book.market().zone);
        for (String s : book.symbols()) {
            Long token = bySymbol.get(s);
            if (token == null || (book.get(s).loaded() && !again)) continue;
            try {
                List<Candle> bars = client.historical(token, "5minute", now.minusDays(HISTORY_DAYS).toLocalDate().atStartOfDay(), now, false).stream().map(KiteClient.Bar::candle).toList();
                if (bars.isEmpty()) {
                    book.fail(s, "No recent trades");
                    continue;
                }
                // Outside today's session the quote's close may already have rolled over, so use the bars instead.
                boolean today = book.market().dateOf(bars.getLast().t()).equals(now.toLocalDate());
                KiteClient.Quote q = quotes.get(exchange + ":" + s);
                book.get(s).load(bars, today && q != null ? q.close() : null);
            } catch (ProviderException e) {
                if (e.kind() == Kind.AUTH || e.kind() == Kind.NETWORK) throw e;
                book.fail(s, e.getMessage());
            }
        }
        if (book.market() == MarketId.NSE) openInterest(book, now);
    }

    /** Open interest of the nearest future against its value at the previous session's close. */
    private void openInterest(MarketBook book, LocalDateTime now) {
        LocalDate today = now.toLocalDate();
        Map<String, KiteClient.Instrument> near = new HashMap<>();
        for (KiteClient.Instrument i : client.instruments("NFO")) {
            if (!i.type().equals("FUT") || i.expiry() == null || i.expiry().isBefore(today) || book.get(i.name()) == null) continue;
            near.merge(i.name(), i, (a, b) -> a.expiry().isAfter(b.expiry()) ? b : a);
        }
        Map<String, KiteClient.Quote> quotes = client.quotes(near.values().stream().map(i -> "NFO:" + i.symbol()).toList());
        near.forEach((s, i) -> {
            KiteClient.Quote q = quotes.get("NFO:" + i.symbol());
            if (q != null) book.get(s).openInterest(q.openInterest());
            routes.put(i.token(), new Route(book, s, true));
        });
        subscribe();
        for (Map.Entry<String, KiteClient.Instrument> e : near.entrySet()) {
            SeriesState s = book.get(e.getKey());
            LocalDate session = s.sessionDate();
            if (session == null) continue;
            try {
                client.historical(e.getValue().token(), "day", now.minusDays(12).toLocalDate().atStartOfDay(), now, true).stream()
                        .filter(b -> book.market().dateOf(b.candle().t()).isBefore(session))
                        .max(Comparator.comparingLong(b -> b.candle().t()))
                        .ifPresent(b -> s.openInterestBase(b.openInterest()));
            } catch (ProviderException x) {
                if (x.kind() == Kind.AUTH || x.kind() == Kind.NETWORK) throw x;
            }
        }
    }

    /** Opens the stream once. The socket reconnects by itself. */
    private synchronized void connect() {
        if (socket != null) {
            subscribe();
            return;
        }
        socket = new ReconnectingSocket("kite-ticker", () -> credentials.problem() == null ? URI.create(props.wsUrl() + "?api_key=" + Http.enc(credentials.apiKey()) + "&access_token=" + Http.enc(credentials.token())) : null, Duration.ofSeconds(15), null, new ReconnectingSocket.Events() {
            @Override
            public void opened(Consumer<String> out) {
                send = out;
                ticking = true;
                if (droppedAt > 0 && clock.millis() - droppedAt > 120_000) gaps.addAll(books.keySet());
                subscribe();
            }

            @Override
            public void binary(ByteBuffer message) {
                long now = clock.millis();
                for (KitePacket p : KitePacket.decode(message)) route(p, now);
            }

            @Override
            public void closed() {
                if (ticking) droppedAt = clock.millis();
                ticking = false;
                send = null;
            }
        });
    }

    private void route(KitePacket p, long now) {
        Route r = routes.get(p.token());
        if (r == null) return;
        SeriesState s = r.book().get(r.symbol());
        if (r.future()) s.openInterest(p.openInterest());
        else if (s.tick(p.ltp(), p.volume(), p.close(), now)) r.book().requestReload();
    }

    private void subscribe() {
        Consumer<String> out = send;
        if (out == null) return;
        List<Long> spot = new ArrayList<>();
        List<Long> futures = new ArrayList<>();
        routes.forEach((token, r) -> (r.future() ? futures : spot).add(token));
        mode(out, "quote", spot);
        // Only the full packet carries open interest.
        mode(out, "full", futures);
    }

    private static void mode(Consumer<String> out, String mode, List<Long> list) {
        if (list.isEmpty()) return;
        out.accept("{\"a\":\"subscribe\",\"v\":" + list + "}");
        out.accept("{\"a\":\"mode\",\"v\":[\"" + mode + "\"," + list + "]}");
    }

    @Override
    public List<Candle> candles(MarketId market, String symbol, Timeframe tf) {
        Long token = tokens.getOrDefault(market, Map.of()).get(symbol);
        if (token == null) token = client.quotes(List.of(market.name() + ":" + symbol)).values().stream().findFirst().map(KiteClient.Quote::token).orElseThrow(() -> new ProviderException(Kind.NOT_AVAILABLE, "Not listed on " + market));
        LocalDateTime now = LocalDateTime.ofInstant(clock.instant(), market.zone);
        String interval = switch (tf) {
            case M1 -> "minute";
            case M5 -> "5minute";
            case M15 -> "15minute";
            case H1 -> "60minute";
            case D1, W1 -> "day";
        };
        int days = switch (tf) {
            case M1 -> 3;
            case M5 -> 10;
            case M15 -> 25;
            case H1 -> 90;
            case D1 -> 500;
            case W1 -> 1500;
        };
        List<Candle> bars = client.historical(token, interval, now.minusDays(days).toLocalDate().atStartOfDay(), now, false).stream().map(KiteClient.Bar::candle).toList();
        return tf == Timeframe.W1 ? weekly(bars, market) : bars;
    }

    /** Kite has no weekly interval. */
    static List<Candle> weekly(List<Candle> days, MarketId market) {
        List<Candle> out = new ArrayList<>();
        LocalDate week = null;
        for (Candle d : days) {
            LocalDate monday = market.dateOf(d.t()).with(TemporalAdjusters.previousOrSame(DayOfWeek.MONDAY));
            if (monday.equals(week)) {
                Candle w = out.getLast();
                out.set(out.size() - 1, new Candle(w.t(), w.o(), Math.max(w.h(), d.h()), Math.min(w.l(), d.l()), d.c(), w.v() + d.v()));
            } else {
                out.add(d);
                week = monday;
            }
        }
        return out;
    }

    @Override
    public List<IndexQuote> indices(Collection<Universe.Index> wanted) {
        long now = clock.millis();
        if (credentials.problem() != null) return List.of();
        if (now - indexAt < 10_000) return indexCache;
        indexLock.lock();
        try {
            if (now - indexAt < 10_000) return indexCache;
            indexAt = now;
            Map<String, KiteClient.Quote> quotes = client.quotes(wanted.stream().map(Universe.Index::id).toList());
            indexCache = wanted.stream().filter(i -> quotes.containsKey(i.id())).map(i -> new IndexQuote(i.id(), quotes.get(i.id()).ltp(), quotes.get(i.id()).close(), now, DataMode.LIVE)).toList();
        } catch (ProviderException e) {
            log.warn("Kite indices: {}", e.getMessage());
        } finally {
            indexLock.unlock();
        }
        return indexCache;
    }

    private static boolean sleep(long ms) {
        try {
            Thread.sleep(ms);
            return true;
        } catch (InterruptedException e) {
            return false;
        }
    }
}
