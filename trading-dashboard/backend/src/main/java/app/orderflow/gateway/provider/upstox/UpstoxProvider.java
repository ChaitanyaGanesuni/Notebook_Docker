package app.orderflow.gateway.provider.upstox;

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
import app.orderflow.gateway.provider.Bars;
import app.orderflow.gateway.provider.MarketDataProvider;
import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import app.orderflow.gateway.provider.upstox.UpstoxClient.Listing;
import app.orderflow.gateway.provider.upstox.UpstoxClient.Quote;
import java.time.Clock;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.locks.ReentrantLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * NSE and BSE through Upstox's free read-only token: candles for the board and the charts, then one quote request for
 * hundreds of instruments every few seconds while someone is watching. Reported as delayed, because prices are polled.
 */
@Component
@Order(2)
public class UpstoxProvider implements MarketDataProvider {
    private static final Logger log = LoggerFactory.getLogger(UpstoxProvider.class);
    private static final long POLL_MS = 10_000;
    private static final long CLOSED_POLL_MS = 60_000;
    private static final long WATCHED_MS = 5 * 60_000;
    /** A pause in polling after which the bars are fetched again. */
    private static final long HOLE_MS = 120_000;
    /** How often to look for a finished day that Upstox has not added to its history yet. */
    private static final long PROBE_MS = 10 * 60_000;
    /** Long enough to reach the previous session across a run of holidays. */
    private static final int HISTORY_DAYS = 10;
    /** Candle requests between two rounds of quotes, so that prices keep moving while the rest loads. */
    private static final int PART = 60;

    private static final Map<String, String> INDEX_KEYS = Map.of(
            "NSE:NIFTY 50", "NSE_INDEX|Nifty 50",
            "NSE:NIFTY BANK", "NSE_INDEX|Nifty Bank",
            "NSE:NIFTY MIDCAP 100", "NSE_INDEX|NIFTY MIDCAP 100",
            "NSE:INDIA VIX", "NSE_INDEX|India VIX",
            "BSE:SENSEX", "BSE_INDEX|SENSEX");

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("d MMM", Locale.ENGLISH);

    private record Listed(LocalDate on, Listing listing) {}

    /** What one market's thread remembers between rounds. */
    private static final class Desk {
        final MarketBook book;
        long polledAt;
        long newestTrade;
        /** Part of the bars or open interest is still to be fetched. */
        boolean more;
        /** Time of the last trade already on the board. */
        final Map<String, Long> traded = new HashMap<>();
        /** Loaded instruments whose bars have to be fetched again. */
        final Set<String> redo = new HashSet<>();
        /** Instruments that traded on a later day than their bars show. */
        final Set<String> behind = new LinkedHashSet<>();
        long probedAt;
        /** The future and session that the open-interest base belongs to. */
        final Map<String, String> oiBase = new HashMap<>();

        Desk(MarketBook book) {
            this.book = book;
        }
    }

    private final UpstoxClient client;
    private final Universe universe;
    private final Clock clock;
    private final Map<MarketId, MarketBook> books = new ConcurrentHashMap<>();
    private final Map<MarketId, Listed> lists = new ConcurrentHashMap<>();
    private final ReentrantLock listLock = new ReentrantLock();
    private final ReentrantLock indexLock = new ReentrantLock();
    private volatile List<IndexQuote> indexCache = List.of();
    private volatile long indexAt;
    private final boolean configured;

    public UpstoxProvider(GatewayProperties props, Universe universe, JsonMapper json, Clock clock) {
        this.client = new UpstoxClient(props.upstox(), json, clock);
        this.configured = !props.upstox().token().isBlank();
        this.universe = universe;
        this.clock = clock;
    }

    @Override
    public String id() {
        return "Upstox";
    }

    @Override
    public Set<MarketId> markets() {
        return Set.of(MarketId.NSE, MarketId.BSE);
    }

    @Override
    public boolean configured() {
        return configured;
    }

    @Override
    public MarketStatus readiness(MarketId market) {
        String problem = client.problem();
        return new MarketStatus(problem == null ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), problem);
    }

    @Override
    public void start(MarketBook book) {
        books.put(book.market(), book);
        Thread.ofVirtual().name("upstox-" + book.market()).start(() -> run(new Desk(book)));
    }

    private void run(Desk d) {
        while (true) {
            long wait;
            try {
                wait = step(d);
            } catch (ProviderException e) {
                log.warn("Upstox {}: {}", d.book.market(), e.getMessage());
                boolean some = !d.book.snapshots().isEmpty() && e.kind() != Kind.AUTH;
                d.book.status(new MarketStatus(some ? DataMode.DELAYED : DataMode.UNAVAILABLE, id(), e.getMessage()));
                wait = e.kind() == Kind.RATE_LIMIT ? 60_000 : 20_000;
            } catch (RuntimeException e) {
                log.error("Upstox {} failed", d.book.market(), e);
                wait = 30_000;
            }
            try {
                Thread.sleep(wait);
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    /** One round: quotes for everything, then some of the missing candles. Returns how long to wait, ms. */
    private long step(Desk d) {
        MarketBook book = d.book;
        long now = clock.millis();
        if (client.problem() != null || now - book.lastViewed() > WATCHED_MS) return 1000;
        boolean open = book.market().inSession(now);
        if (!d.more && book.pending() == 0 && d.redo.isEmpty() && now - d.polledAt < (open ? POLL_MS : CLOSED_POLL_MS)) return 500;

        Listing list = listing(book.market());
        for (String s : book.symbols()) if (!list.stocks().containsKey(s) && !book.failures().containsKey(s)) {
            log.warn("{} is not listed on {}", s, book.market());
            book.fail(s, "Not listed on " + book.market());
        }
        Map<String, Quote> quotes = new HashMap<>(client.quotes(list.stocks().values()));
        try {
            quotes.putAll(client.quotes(list.futures().values()));
        } catch (ProviderException e) {
            // The board works without open interest.
            if (e.kind() != Kind.NOT_AVAILABLE) throw e;
            log.warn("Upstox futures quotes: {}", e.getMessage());
        }

        long newest = list.stocks().values().stream().map(quotes::get).filter(q -> q != null).mapToLong(Quote::tradedAt).max().orElse(0);
        if (d.polledAt > 0 && now - d.polledAt > HOLE_MS && newest - d.newestTrade > HOLE_MS) {
            for (String s : list.stocks().keySet()) if (book.get(s).loaded()) d.redo.add(s);
        }
        d.polledAt = now;
        d.newestTrade = Math.max(newest, d.newestTrade);

        prices(d, list, quotes);
        if (!d.behind.isEmpty() && now - d.probedAt > PROBE_MS) {
            // One is enough to find out. When its bars have arrived, the others follow.
            d.probedAt = now;
            d.redo.add(d.behind.iterator().next());
        }
        // Before loading, which takes a while, and after it, because it can change which day is shown.
        book.status(new MarketStatus(DataMode.DELAYED, id(), reason(book, newest)));
        d.more = load(d, list, quotes) || openInterest(d, list, quotes);
        book.status(new MarketStatus(DataMode.DELAYED, id(), reason(book, newest)));
        return d.more ? 0 : 500;
    }

    private String reason(MarketBook book, long newestTrade) {
        MarketId market = book.market();
        long now = clock.millis();
        LocalDate traded = market.dateOf(newestTrade / 1000);
        LocalDate shown = book.newestDay();
        if (!market.inSession(now)) {
            if (shown == null || !shown.isBefore(traded)) return "Market closed. Prices are from the last session";
            return "Market closed. Upstox has not released the bars of " + DAY.format(traded) + " yet, so this is " + DAY.format(shown);
        }
        return traded.equals(market.dateOf(now / 1000)) ? "Prices refresh every " + POLL_MS / 1000 + " seconds" : "No trades yet today. Prices are from the last session";
    }

    /** Put trades that happened since the last round on the board. */
    private void prices(Desk d, Listing list, Map<String, Quote> quotes) {
        MarketId market = d.book.market();
        for (Map.Entry<String, String> e : list.stocks().entrySet()) {
            String symbol = e.getKey();
            SeriesState s = d.book.get(symbol);
            Quote q = quotes.get(e.getValue());
            if (q == null || !s.loaded() || d.redo.contains(symbol) || q.tradedAt() <= d.traded.getOrDefault(symbol, 0L)) continue;
            d.traded.put(symbol, q.tradedAt());
            LocalDate day = market.dateOf(q.tradedAt() / 1000);
            if (!market.inSession(q.tradedAt())) {
                // The closing auction. An opening one belongs to a day that has no bars yet.
                if (day.equals(s.sessionDate())) s.settle(q.ltp(), q.volume());
            } else if (s.tick(q.ltp(), q.volume(), q.prevClose(), q.tradedAt())) {
                d.book.requestReload();
                String future = list.futures().get(symbol);
                // Yesterday's last open interest is now the base, unless the contract has changed as well.
                if (future != null && d.oiBase.getOrDefault(symbol, "").startsWith(future + "@")) d.oiBase.put(symbol, future + "@" + day);
            } else if (day.isAfter(s.sessionDate())) {
                d.redo.add(symbol);
            }
        }
    }

    /** Fetch bars that are missing or out of date. Returns true when some are left for the next round. */
    private boolean load(Desk d, Listing list, Map<String, Quote> quotes) {
        MarketBook book = d.book;
        int done = 0;
        try {
            for (String symbol : book.symbols()) {
                String key = list.stocks().get(symbol);
                boolean needed = !book.get(symbol).loaded() || d.redo.contains(symbol);
                if (key == null || !needed || book.failures().containsKey(symbol)) continue;
                if (done == PART) return true;
                done++;
                try {
                    session(d, symbol, key, quotes.get(key));
                } catch (ProviderException e) {
                    if (e.kind() != Kind.NOT_AVAILABLE) throw e;
                    if (!book.get(symbol).loaded()) book.fail(symbol, e.getMessage());
                }
                d.redo.remove(symbol);
            }
            return false;
        } finally {
            if (done > 0) book.requestReload();
        }
    }

    /** The latest session of one instrument, from today's bars or from history, whichever is newer. */
    private void session(Desk d, String symbol, String key, Quote q) {
        MarketId market = d.book.market();
        SeriesState s = d.book.get(symbol);
        LocalDate today = market.dateOf(clock.millis() / 1000);
        LocalDate traded = q == null || q.tradedAt() == 0 ? null : market.dateOf(q.tradedAt() / 1000);
        boolean live = today.equals(traded);
        List<Candle> bars = fiveMinutes(market, key, today, live);
        if (bars.isEmpty() || (traded != null && day(market, bars).isBefore(traded))) {
            // Just after the open there may be no bar yet, and a finished day takes a while to reach the history.
            List<Candle> other = fiveMinutes(market, key, today, !live);
            if (bars.isEmpty() || (!other.isEmpty() && day(market, other).isAfter(day(market, bars)))) bars = other;
        }
        if (bars.isEmpty()) {
            if (!s.loaded()) d.book.fail(symbol, "No recent trades");
            return;
        }
        LocalDate session = day(market, bars);
        boolean same = session.equals(traded);
        // Before the open Upstox may already have cleared the change, so a zero counts only on the day itself.
        s.load(bars, same && (live || q.change() != 0) ? q.prevClose() : null);
        if (same) s.settle(q.ltp(), q.volume());
        if (q != null) d.traded.put(symbol, q.tradedAt());
        boolean was = d.behind.remove(symbol);
        if (traded != null && session.isBefore(traded)) {
            // Goes to the back, so that one instrument without bars cannot hold up the rest.
            d.behind.add(symbol);
            if (d.probedAt == 0) d.probedAt = clock.millis();
        } else if (was) {
            d.redo.addAll(d.behind);
        }
    }

    private List<Candle> fiveMinutes(MarketId market, String key, LocalDate today, boolean live) {
        List<UpstoxClient.Bar> bars = live ? client.today(key, "minutes/5", false) : client.past(key, "minutes/5", today.minusDays(HISTORY_DAYS), today, false);
        // The board covers trading hours only. The closing auction is added as a price.
        return bars.stream().map(UpstoxClient.Bar::candle).filter(c -> market.inSession(c.t() * 1000)).toList();
    }

    private static LocalDate day(MarketId market, List<Candle> bars) {
        return market.dateOf(bars.getLast().t());
    }

    /** Open interest of the nearest future against its value at the previous session's close. */
    private boolean openInterest(Desk d, Listing list, Map<String, Quote> quotes) {
        MarketId market = d.book.market();
        LocalDate today = market.dateOf(clock.millis() / 1000);
        int done = 0;
        for (Map.Entry<String, String> e : list.futures().entrySet()) {
            SeriesState s = d.book.get(e.getKey());
            LocalDate session = s.sessionDate();
            Quote q = quotes.get(e.getValue());
            if (session == null || q == null) continue;
            s.openInterest(q.openInterest());
            String base = e.getValue() + "@" + session;
            if (base.equals(d.oiBase.get(e.getKey()))) continue;
            if (done++ == PART) return true;
            try {
                client.past(e.getValue(), "days/1", today.minusDays(HISTORY_DAYS + 4), today, false).stream()
                        .filter(b -> market.dateOf(b.candle().t()).isBefore(session))
                        .max(Comparator.comparingLong(b -> b.candle().t()))
                        .ifPresent(b -> s.openInterestBase(b.openInterest()));
            } catch (ProviderException x) {
                if (x.kind() != Kind.NOT_AVAILABLE) throw x;
            }
            d.oiBase.put(e.getKey(), base);
        }
        return false;
    }

    /** Today's instrument keys, downloaded on first use each day. */
    private Listing listing(MarketId market) {
        LocalDate today = market.dateOf(clock.millis() / 1000);
        Listed have = lists.get(market);
        if (have != null && have.on().equals(today)) return have.listing();
        listLock.lock();
        try {
            have = lists.get(market);
            if (have != null && have.on().equals(today)) return have.listing();
            Listing fresh;
            try {
                fresh = client.listing(market, Set.copyOf(universe.symbols(market)), today);
            } catch (ProviderException e) {
                if (have == null) throw e;
                log.warn("Upstox {} instrument list: {}. Using the last one", market, e.getMessage());
                fresh = have.listing();
            }
            lists.put(market, new Listed(today, fresh));
            return fresh;
        } finally {
            listLock.unlock();
        }
    }

    @Override
    public List<Candle> candles(MarketId market, String symbol, Timeframe tf) {
        if (client.problem() != null) throw new ProviderException(Kind.AUTH, client.problem());
        String key = listing(market).stocks().get(symbol);
        if (key == null) throw new ProviderException(Kind.NOT_AVAILABLE, "Not listed on " + market);
        String interval = switch (tf) {
            case M1 -> "minutes/1";
            case M5 -> "minutes/5";
            case M15 -> "minutes/15";
            case H1 -> "hours/1";
            case D1, W1 -> "days/1";
        };
        // Upstox allows one month up to 15 minutes, three months for hours and ten years for days.
        int days = switch (tf) {
            case M1 -> 5;
            case M5 -> 12;
            case M15 -> 28;
            case H1 -> 85;
            case D1 -> 500;
            case W1 -> 1500;
        };
        LocalDate today = market.dateOf(clock.millis() / 1000);
        List<Candle> past = client.past(key, interval, today.minusDays(days), today, true).stream().map(UpstoxClient.Bar::candle).toList();
        List<Candle> now = client.today(key, interval, true).stream().map(UpstoxClient.Bar::candle).toList();
        List<Candle> bars = withBoard(Bars.merge(past, now), market, symbol, tf);
        if (bars.isEmpty()) throw new ProviderException(Kind.NOT_AVAILABLE, "No trades in this period");
        return tf == Timeframe.W1 ? Bars.weekly(bars, market) : bars;
    }

    /** Overnight a finished day can be in neither answer for a while. The board still has it, so build its bars from that. */
    private List<Candle> withBoard(List<Candle> bars, MarketId market, String symbol, Timeframe tf) {
        MarketBook book = books.get(market);
        LocalDate session = book == null ? null : book.get(symbol).sessionDate();
        if (session == null || tf == Timeframe.M1 || (!bars.isEmpty() && !day(market, bars).isBefore(session))) return bars;
        List<Candle> board = book.get(symbol).snapshot().candles();
        int seconds = switch (tf) {
            case M1, M5 -> 300;
            case M15 -> 900;
            case H1 -> 3600;
            case D1, W1 -> 86_400;
        };
        List<Candle> added = Bars.group(board, seconds);
        if (seconds == 86_400) {
            Candle c = added.getFirst();
            added = List.of(new Candle(session.atStartOfDay(market.zone).toEpochSecond(), c.o(), c.h(), c.l(), c.c(), c.v()));
        }
        return Bars.merge(bars, added);
    }

    @Override
    public List<IndexQuote> indices(Collection<Universe.Index> wanted) {
        if (client.problem() != null) return List.of();
        if (clock.millis() - indexAt < POLL_MS) return indexCache;
        indexLock.lock();
        try {
            long now = clock.millis();
            if (now - indexAt < POLL_MS) return indexCache;
            indexAt = now;
            Map<String, Quote> quotes = client.quotes(wanted.stream().map(i -> INDEX_KEYS.get(i.id())).filter(k -> k != null).toList());
            List<IndexQuote> out = new ArrayList<>();
            for (Universe.Index i : wanted) {
                Quote q = quotes.get(INDEX_KEYS.getOrDefault(i.id(), ""));
                if (q != null && q.ltp() > 0) out.add(new IndexQuote(i.id(), q.ltp(), q.prevClose(), q.tradedAt() > 0 ? q.tradedAt() : now, DataMode.DELAYED));
            }
            indexCache = List.copyOf(out);
        } catch (ProviderException e) {
            log.warn("Upstox indices: {}", e.getMessage());
        } finally {
            indexLock.unlock();
        }
        return indexCache;
    }
}
