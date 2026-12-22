package app.orderflow.gateway.provider.twelvedata;

import app.orderflow.gateway.config.GatewayProperties;
import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.provider.Http;
import app.orderflow.gateway.provider.ProviderException;
import app.orderflow.gateway.provider.ProviderException.Kind;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** Twelve Data REST calls. One symbol costs one credit, whether or not it is batched. */
final class TwelveDataClient {
    /** Either bars or the reason there are none. */
    record History(List<Candle> bars, String error) {}

    record Quote(double ltp, double prevClose, long tsMs) {}

    private final GatewayProperties.TwelveData props;
    private final JsonMapper json;

    TwelveDataClient(GatewayProperties.TwelveData props, JsonMapper json) {
        this.props = props;
        this.json = json;
    }

    Map<String, History> history(MarketId market, List<String> symbols, String interval, int bars) {
        String country = market == MarketId.US ? "&country=" + Http.enc("United States") : "";
        JsonNode root = call("/time_series?symbol=" + Http.enc(String.join(",", symbols)) + "&interval=" + interval + "&outputsize=" + bars + "&timezone=UTC&order=ASC" + country);
        Map<String, History> out = new HashMap<>();
        for (String s : symbols) out.put(s, parse(symbols.size() == 1 ? root : root.path(s)));
        return out;
    }

    Map<String, Quote> quotes(List<String> symbols) {
        JsonNode root = call("/quote?symbol=" + Http.enc(String.join(",", symbols)));
        Map<String, Quote> out = new HashMap<>();
        for (String s : symbols) {
            JsonNode q = symbols.size() == 1 ? root : root.path(s);
            double last = q.path("close").asDouble(0);
            double prev = q.path("previous_close").asDouble(0);
            if (last > 0 && prev > 0) out.put(s, new Quote(last, prev, q.path("timestamp").asLong(0) * 1000));
        }
        return out;
    }

    static History parse(JsonNode n) {
        if (!n.path("values").isArray()) return new History(List.of(), n.path("message").asString("No data for this symbol"));
        List<Candle> bars = new ArrayList<>();
        for (JsonNode v : n.path("values")) {
            bars.add(new Candle(time(v.path("datetime").asString("")), num(v, "open"), num(v, "high"), num(v, "low"), num(v, "close"), num(v, "volume")));
        }
        return new History(bars, bars.isEmpty() ? "No data for this symbol" : null);
    }

    /** Intraday bars carry a time, daily and weekly bars only a date. */
    static long time(String s) {
        return s.length() > 10 ? LocalDateTime.parse(s.replace(' ', 'T')).toEpochSecond(ZoneOffset.UTC) : LocalDate.parse(s).atStartOfDay().toEpochSecond(ZoneOffset.UTC);
    }

    /** Numbers arrive as strings. Volume is missing for currencies. */
    private static double num(JsonNode v, String field) {
        String s = v.path(field).asString("");
        return s.isBlank() ? 0 : Double.parseDouble(s);
    }

    private JsonNode call(String path) {
        Http.Reply r = Http.get(props.baseUrl() + path, "Authorization", "apikey " + props.apiKey());
        JsonNode root;
        try {
            root = json.readTree(r.body());
        } catch (RuntimeException e) {
            throw new ProviderException(Kind.NETWORK, "Twelve Data answered with status " + r.status());
        }
        // Errors for the whole request come with a code, often under HTTP 200.
        int code = root.path("status").asString("").equals("error") ? root.path("code").asInt(500) : r.status();
        return switch (code) {
            case 200, 400, 404 -> root;
            case 401 -> throw new ProviderException(Kind.AUTH, "Twelve Data refused the API key");
            case 403 -> throw new ProviderException(Kind.NOT_AVAILABLE, "This Twelve Data plan does not include these symbols");
            case 429 -> throw new ProviderException(Kind.RATE_LIMIT, "The Twelve Data credit limit was reached");
            default -> throw new ProviderException(Kind.NETWORK, "Twelve Data answered with status " + code);
        };
    }
}
