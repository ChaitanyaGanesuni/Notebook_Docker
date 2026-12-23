package app.orderflow.gateway.provider.upstox;

import app.orderflow.gateway.config.GatewayProperties;
import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.provider.Http;
import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import app.orderflow.gateway.provider.RateGate;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.util.ArrayList;
import java.util.Collection;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.MappingIterator;
import tools.jackson.databind.PropertyNamingStrategies;
import tools.jackson.databind.annotation.JsonNaming;
import tools.jackson.databind.json.JsonMapper;

/** Read-only Upstox client: instrument lists, quotes and candles. It deliberately has no order, funds or portfolio calls. */
final class UpstoxClient {
    /** Instrument keys by trading symbol. */
    record Listing(Map<String, String> stocks, Map<String, String> futures) {}

    record Quote(double ltp, double change, double volume, double openInterest, long tradedAt) {
        double prevClose() {
            return paise(ltp - change);
        }
    }

    record Bar(Candle candle, double openInterest) {}

    @JsonNaming(PropertyNamingStrategies.SnakeCaseStrategy.class)
    record Row(String segment, String instrumentType, String instrumentKey, String tradingSymbol, String underlyingSymbol, Long expiry) {}

    private static final int QUOTE_LIMIT = 200;
    /** The free plan allows 2,000 in 30 minutes. */
    private static final int HISTORY_LIMIT = 1950;
    private static final int KEPT_FOR_CHARTS = 250;

    private final GatewayProperties.Upstox props;
    private final JsonMapper json;
    private final RateGate quotes = new RateGate(4);
    private final RateGate history;
    private final RollingLimit window;
    private volatile boolean refused;

    UpstoxClient(GatewayProperties.Upstox props, JsonMapper json, Clock clock) {
        this.props = props;
        this.json = json;
        this.history = new RateGate(props.requestsPerSecond());
        this.window = new RollingLimit(HISTORY_LIMIT, Duration.ofMinutes(30), clock);
    }

    /** Null when Upstox can be called, otherwise what the user has to do. */
    String problem() {
        if (props.token().isBlank()) return "Upstox token is not set on the gateway";
        return refused ? "Upstox refused the token. Generate a new one, put it in .env and restart the gateway" : null;
    }

    /** The exchange's stocks, and for NSE the nearest future of each. Keys change, so this is read again every day. */
    Listing listing(MarketId market, Set<String> wanted, LocalDate today) {
        String equity = market.name() + "_EQ";
        String derivative = market.name() + "_FO";
        return Http.read(props.instrumentsUrl() + "/" + market.name() + ".json.gz", in -> {
            Map<String, String> stocks = new HashMap<>();
            Map<String, Row> futures = new HashMap<>();
            // The NSE file is over 40 MB unzipped, so it is never held whole.
            try (MappingIterator<Row> rows = json.readerFor(Row.class).readValues(in)) {
                while (rows.hasNext()) {
                    Row r = rows.next();
                    if (equity.equals(r.segment()) && wanted.contains(r.tradingSymbol())) {
                        // BSE has its own groups. On NSE other types are other securities of the same company.
                        if (market != MarketId.NSE || "EQ".equals(r.instrumentType())) stocks.put(r.tradingSymbol(), r.instrumentKey());
                    } else if (market == MarketId.NSE && derivative.equals(r.segment()) && "FUT".equals(r.instrumentType()) && wanted.contains(r.underlyingSymbol())) {
                        if (r.expiry() != null && !market.dateOf(r.expiry() / 1000).isBefore(today)) futures.merge(r.underlyingSymbol(), r, (a, b) -> a.expiry() <= b.expiry() ? a : b);
                    }
                }
            }
            return new Listing(Map.copyOf(stocks), futures.entrySet().stream().collect(Collectors.toUnmodifiableMap(Map.Entry::getKey, e -> e.getValue().instrumentKey())));
        });
    }

    Map<String, Quote> quotes(Collection<String> keys) {
        Map<String, Quote> out = new HashMap<>();
        List<String> all = List.copyOf(keys);
        for (int i = 0; i < all.size(); i += QUOTE_LIMIT) {
            String list = all.subList(i, Math.min(all.size(), i + QUOTE_LIMIT)).stream().map(UpstoxClient::path).collect(Collectors.joining(","));
            // The answer is keyed by symbol. The instrument key is inside.
            for (JsonNode q : data(call(quotes, "/v2/market-quote/quotes?instrument_key=" + list))) {
                out.put(q.path("instrument_token").asString(""), new Quote(paise(q.path("last_price").asDouble(0)), q.path("net_change").asDouble(0), q.path("volume").asDouble(0), q.path("oi").asDouble(0), q.path("last_trade_time").asLong(0)));
            }
        }
        return out;
    }

    /** Finished days, both dates included. Upstox adds a day only some time after it has ended. */
    List<Bar> past(String key, String interval, LocalDate from, LocalDate to, boolean chart) {
        return candles("/v3/historical-candle/" + path(key) + "/" + interval + "/" + to + "/" + from, chart);
    }

    /** The current trading day. */
    List<Bar> today(String key, String interval, boolean chart) {
        return candles("/v3/historical-candle/intraday/" + path(key) + "/" + interval, chart);
    }

    private List<Bar> candles(String path, boolean chart) {
        String problem = problem();
        if (problem != null) throw new ProviderException(Kind.AUTH, problem);
        window.take(chart ? 0 : KEPT_FOR_CHARTS);
        List<Bar> out = new ArrayList<>();
        for (JsonNode c : data(call(history, path)).path("candles")) {
            long t = OffsetDateTime.parse(c.get(0).asString()).toEpochSecond();
            out.add(new Bar(new Candle(t, c.get(1).asDouble(), c.get(2).asDouble(), c.get(3).asDouble(), c.get(4).asDouble(), c.get(5).asDouble()), c.size() > 6 ? c.get(6).asDouble() : 0));
        }
        // Newest first in practice, but the documentation shows both orders.
        out.sort(Comparator.comparingLong(b -> b.candle().t()));
        return out;
    }

    private JsonNode data(String body) {
        return json.readTree(body).path("data");
    }

    private String call(RateGate gate, String path) {
        String problem = problem();
        if (problem != null) throw new ProviderException(Kind.AUTH, problem);
        for (int attempt = 0; ; attempt++) {
            gate.acquire();
            Http.Reply r = Http.get(props.baseUrl() + path, "Accept", "application/json", "Authorization", "Bearer " + props.token().strip());
            if (r.status() == 200) return r.body();
            if (r.status() >= 500 && attempt < 3) {
                pause(1000L << attempt);
                continue;
            }
            switch (r.status()) {
                case 401 -> {
                    refused = true;
                    throw new ProviderException(Kind.AUTH, problem());
                }
                // Asking again at once would count as another breach.
                case 429 -> throw new ProviderException(Kind.RATE_LIMIT, "Upstox's request limit was reached");
                case 403 -> throw new ProviderException(Kind.NOT_AVAILABLE, "Upstox does not allow this token to read market data");
                default -> throw new ProviderException(r.status() >= 500 ? Kind.NETWORK : Kind.NOT_AVAILABLE, "Upstox answered with status " + r.status());
            }
        }
    }

    /** Safe in a path as well as in a query. */
    private static String path(String key) {
        return Http.enc(key).replace("+", "%20");
    }

    /** Upstox sends some prices as single-precision numbers, such as 52.04999923706055. */
    private static double paise(double price) {
        return Math.round(price * 100) / 100.0;
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(Kind.NETWORK, "Request interrupted");
        }
    }
}
