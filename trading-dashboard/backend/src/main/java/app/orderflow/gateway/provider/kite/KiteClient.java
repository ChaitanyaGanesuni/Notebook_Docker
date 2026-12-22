package app.orderflow.gateway.provider.kite;

import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.provider.Http;
import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import app.orderflow.gateway.provider.RateGate;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.OffsetDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Read-only Kite Connect v3 client. It deliberately has no order, margin or portfolio calls. */
final class KiteClient {
    record Instrument(long token, String symbol, String name, LocalDate expiry, String type) {}

    record Quote(long token, double ltp, double close, double volume, double openInterest) {}

    record Bar(Candle candle, double openInterest) {}

    private static final DateTimeFormatter ASK = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
    private static final DateTimeFormatter TELL = DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ssZ");
    private static final int QUOTE_LIMIT = 400;

    private final String base;
    private final KiteCredentials credentials;
    private final JsonMapper json;
    private final RateGate quotes = new RateGate(1);
    private final RateGate history;
    private final RateGate other = new RateGate(5);

    KiteClient(String base, KiteCredentials credentials, JsonMapper json, int historicalPerSecond) {
        this.base = base;
        this.credentials = credentials;
        this.json = json;
        this.history = new RateGate(historicalPerSecond);
    }

    List<Instrument> instruments(String exchange) {
        List<Instrument> out = new ArrayList<>();
        Map<String, Integer> col = new HashMap<>();
        for (String line : call(other, "/instruments/" + exchange).lines().toList()) {
            List<String> f = csv(line);
            if (col.isEmpty()) {
                for (int i = 0; i < f.size(); i++) col.put(f.get(i), i);
                if (!col.keySet().containsAll(List.of("instrument_token", "tradingsymbol", "name", "expiry", "instrument_type"))) throw new ProviderException(Kind.NOT_AVAILABLE, "Kite sent an instrument list in an unknown format");
                continue;
            }
            if (f.size() < col.size()) continue;
            String expiry = f.get(col.get("expiry"));
            out.add(new Instrument(Long.parseLong(f.get(col.get("instrument_token"))), f.get(col.get("tradingsymbol")), f.get(col.get("name")), expiry.isBlank() ? null : LocalDate.parse(expiry), f.get(col.get("instrument_type"))));
        }
        return out;
    }

    Map<String, Quote> quotes(Collection<String> ids) {
        Map<String, Quote> out = new HashMap<>();
        List<String> all = List.copyOf(ids);
        for (int i = 0; i < all.size(); i += QUOTE_LIMIT) {
            String query = all.subList(i, Math.min(all.size(), i + QUOTE_LIMIT)).stream().map(s -> "i=" + Http.enc(s)).collect(Collectors.joining("&"));
            for (Map.Entry<String, JsonNode> e : data(call(quotes, "/quote?" + query)).properties()) {
                JsonNode q = e.getValue();
                out.put(e.getKey(), new Quote(q.path("instrument_token").asLong(0), q.path("last_price").asDouble(0), q.path("ohlc").path("close").asDouble(0), q.path("volume").asDouble(0), q.path("oi").asDouble(0)));
            }
        }
        return out;
    }

    List<Bar> historical(long token, String interval, LocalDateTime from, LocalDateTime to, boolean openInterest) {
        String path = "/instruments/historical/" + token + "/" + interval + "?from=" + Http.enc(ASK.format(from)) + "&to=" + Http.enc(ASK.format(to)) + (openInterest ? "&oi=1" : "");
        List<Bar> out = new ArrayList<>();
        for (JsonNode c : data(call(history, path)).path("candles")) {
            long t = OffsetDateTime.parse(c.get(0).asString(), TELL).toEpochSecond();
            out.add(new Bar(new Candle(t, c.get(1).asDouble(), c.get(2).asDouble(), c.get(3).asDouble(), c.get(4).asDouble(), c.get(5).asDouble()), c.size() > 6 ? c.get(6).asDouble() : 0));
        }
        return out;
    }

    private JsonNode data(String body) {
        return json.readTree(body).path("data");
    }

    private String call(RateGate gate, String path) {
        String problem = credentials.problem();
        if (problem != null) throw new ProviderException(Kind.AUTH, problem);
        for (int attempt = 0; ; attempt++) {
            gate.acquire();
            String token = credentials.token();
            Http.Reply r = Http.get(base + path, "X-Kite-Version", "3", "Authorization", "token " + credentials.apiKey() + ":" + token);
            if (r.status() == 200) return r.body();
            boolean retry = r.status() == 429 || r.status() >= 500;
            if (retry && attempt < 3) {
                pause(1000L << attempt);
                continue;
            }
            if (r.status() == 429) throw new ProviderException(Kind.RATE_LIMIT, "Kite's rate limit was reached");
            if (r.status() == 403 && r.body().contains("TokenException")) {
                credentials.refuse(token);
                throw new ProviderException(Kind.AUTH, credentials.problem());
            }
            if (r.status() == 403) throw new ProviderException(Kind.NOT_AVAILABLE, "This Kite Connect app has no permission for this data");
            throw new ProviderException(Kind.NOT_AVAILABLE, "Kite answered with status " + r.status());
        }
    }

    private static void pause(long ms) {
        try {
            Thread.sleep(ms);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(Kind.NETWORK, "Request interrupted");
        }
    }

    static List<String> csv(String line) {
        List<String> out = new ArrayList<>();
        StringBuilder cell = new StringBuilder();
        boolean quoted = false;
        for (int i = 0; i < line.length(); i++) {
            char c = line.charAt(i);
            if (c == '"') {
                if (quoted && i + 1 < line.length() && line.charAt(i + 1) == '"') {
                    cell.append('"');
                    i++;
                } else quoted = !quoted;
            } else if (c == ',' && !quoted) {
                out.add(cell.toString());
                cell.setLength(0);
            } else cell.append(c);
        }
        out.add(cell.toString());
        return out;
    }
}
