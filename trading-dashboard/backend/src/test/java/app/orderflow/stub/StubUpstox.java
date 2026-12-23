package app.orderflow.stub;

import app.orderflow.gateway.market.Universe;
import app.orderflow.gateway.model.MarketId;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.GZIPOutputStream;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import tools.jackson.databind.json.JsonMapper;

/**
 * A pretend Upstox that answers in the documented formats with made-up prices. Days end with a closing auction at 15:40,
 * and a finished day reaches the history at 06:00 the next morning.
 */
@TestConfiguration
public class StubUpstox {
    private static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final LocalTime OPEN = LocalTime.of(9, 15);
    private static final LocalTime CLOSE = LocalTime.of(15, 30);

    /** The price set by the closing auction. */
    public static double auction(String symbol) {
        return StubProviders.base(symbol) + 7.77;
    }

    @RestController
    @RequestMapping("/stub/upstox")
    public static class Upstox {
        public final AtomicInteger historyCalls = new AtomicInteger();
        public volatile boolean revoked;
        public volatile boolean futuresRefused;
        private final Map<String, String> names = new LinkedHashMap<>();
        private final Map<String, byte[]> files = new LinkedHashMap<>();
        private final Clock clock;

        Upstox(Universe universe, JsonMapper json, Clock clock) throws IOException {
            this.clock = clock;
            for (MarketId m : List.of(MarketId.NSE, MarketId.BSE)) {
                List<Object> rows = new ArrayList<>();
                rows.add(Map.of("segment", m + "_INDEX", "name", "SOME INDEX", "exchange", m, "instrument_type", "INDEX", "instrument_key", m + "_INDEX|SOME", "trading_symbol", "SOME"));
                int n = 0;
                for (String s : universe.symbols(m)) {
                    n++;
                    // One symbol is missing on purpose, and one shares its symbol with another security.
                    if (s.equals("PAYTM")) continue;
                    rows.add(stock(m, s, m == MarketId.NSE ? "EQ" : "A", m + "_EQ|INE" + n));
                    if (s.equals("MOTHERSON")) rows.add(stock(m, s, "D1", m + "_EQ|INEDEBT"));
                    if (m == MarketId.BSE) continue;
                    // An expired contract, the near one and the next, in no particular order.
                    rows.add(future(s, "NSE_FO|3" + n, "2100-01-27"));
                    rows.add(future(s, "NSE_FO|1" + n, "2025-11-25"));
                    rows.add(future(s, "NSE_FO|2" + n, "2099-12-29"));
                }
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
                    gz.write(json.writeValueAsBytes(rows));
                }
                files.put(m + ".json.gz", out.toByteArray());
            }
            for (String i : List.of("NSE_INDEX|Nifty 50", "NSE_INDEX|Nifty Bank", "NSE_INDEX|India VIX", "NSE_INDEX|NIFTY MIDCAP 100", "BSE_INDEX|SENSEX")) names.put(i, i);
        }

        private Map<String, Object> stock(MarketId m, String s, String type, String key) {
            names.put(key, s);
            return Map.of("segment", m + "_EQ", "name", s + " LIMITED", "exchange", m, "isin", key.substring(7), "instrument_type", type, "instrument_key", key, "lot_size", 1, "tick_size", 5.0, "trading_symbol", s, "qty_multiplier", 1.0);
        }

        private Map<String, Object> future(String s, String key, String expiry) {
            names.put(key, s);
            return Map.of("segment", "NSE_FO", "name", s + " LIMITED", "exchange", "NSE", "expiry", LocalDate.parse(expiry).atTime(23, 59, 59).atZone(IST).toInstant().toEpochMilli(), "instrument_type", "FUT", "underlying_symbol", s, "instrument_key", key, "underlying_key", "NSE_EQ|X", "trading_symbol", s + " FUT", "strike_price", 0.0);
        }

        private ZonedDateTime now() {
            return clock.instant().atZone(IST);
        }

        private static boolean weekend(LocalDate d) {
            return d.getDayOfWeek().getValue() > 5;
        }

        private ResponseEntity<Object> guard(String auth, Object data) {
            if (revoked || !("Bearer " + StubProviders.TOKEN).equals(auth)) return ResponseEntity.status(401).body(Map.of("status", "error", "errors", List.of(Map.of("errorCode", "UDAPI100050", "message", "Invalid token used to access API"))));
            return ResponseEntity.ok(Map.of("status", "success", "data", data));
        }

        @GetMapping("/instruments/{file}")
        ResponseEntity<byte[]> instruments(@PathVariable String file) {
            return ResponseEntity.ok(files.get(file));
        }

        @GetMapping("/v2/market-quote/quotes")
        ResponseEntity<Object> quotes(@RequestParam("instrument_key") String keys, @RequestHeader(value = "Authorization", required = false) String auth) {
            if (futuresRefused && keys.contains("NSE_FO")) return ResponseEntity.badRequest().body(Map.of("status", "error", "errors", List.of(Map.of("errorCode", "UDAPI1087", "message", "One of either symbol or instrument_key is invalid"))));
            Map<String, Object> data = new LinkedHashMap<>();
            LocalDate day = now().toLocalDate();
            if (now().toLocalTime().isBefore(OPEN)) day = day.minusDays(1);
            while (weekend(day)) day = day.minusDays(1);
            ZonedDateTime close = day.atTime(CLOSE).atZone(IST);
            boolean over = !now().isBefore(close.plusMinutes(10));
            long at = Math.min(now().toEpochSecond(), close.toEpochSecond() - 1);
            for (String key : keys.split(",")) {
                String s = names.get(key);
                if (s == null) continue;
                double ltp = over ? auction(s) : StubProviders.price(s, at);
                data.put(key.substring(0, key.indexOf('|')) + ":" + s, Map.of(
                        "instrument_token", key,
                        "symbol", s,
                        // Single precision, as in Upstox's own example.
                        "last_price", (double) (float) ltp,
                        "net_change", ltp - StubProviders.base(s),
                        "volume", volume(day, at) + (over ? 500_000 : 0),
                        "oi", key.startsWith("NSE_FO") ? 1100.0 : 0.0,
                        "last_trade_time", "" + (over ? close.plusMinutes(10).toEpochSecond() : at) * 1000));
            }
            return guard(auth, data);
        }

        private static long volume(LocalDate day, long at) {
            return 5_000 + (at - day.atTime(OPEN).atZone(IST).toEpochSecond()) * 40;
        }

        @GetMapping("/v3/historical-candle/{key}/{unit}/{size}/{to}/{from}")
        ResponseEntity<Object> past(@PathVariable String key, @PathVariable String unit, @PathVariable int size, @PathVariable LocalDate to, @PathVariable LocalDate from, @RequestHeader(value = "Authorization", required = false) String auth) {
            LocalDate last = now().minusHours(6).toLocalDate().minusDays(1);
            List<Object> out = new ArrayList<>();
            for (LocalDate d = from; !d.isAfter(to) && !d.isAfter(last); d = d.plusDays(1)) if (!weekend(d)) out.addAll(day(key, d, unit, size, d.atTime(CLOSE)));
            return candles(auth, out);
        }

        @GetMapping("/v3/historical-candle/intraday/{key}/{unit}/{size}")
        ResponseEntity<Object> today(@PathVariable String key, @PathVariable String unit, @PathVariable int size, @RequestHeader(value = "Authorization", required = false) String auth) {
            // The first bar appears a minute after the open.
            LocalDateTime end = now().toLocalDateTime().minusMinutes(1);
            return candles(auth, weekend(end.toLocalDate()) ? new ArrayList<>() : day(key, end.toLocalDate(), unit, size, end));
        }

        private ResponseEntity<Object> candles(String auth, List<Object> rows) {
            historyCalls.incrementAndGet();
            Collections.reverse(rows);
            return guard(auth, Map.of("candles", rows));
        }

        private List<Object> day(String key, LocalDate d, String unit, int size, LocalDateTime end) {
            String s = names.get(key);
            List<Object> out = new ArrayList<>();
            int minutes = switch (unit) {
                case "minutes" -> size;
                case "hours" -> size * 60;
                default -> 1000;
            };
            for (LocalDateTime t = d.atTime(OPEN); t.isBefore(d.atTime(CLOSE)) && t.isBefore(end); t = t.plusMinutes(minutes)) {
                long at = t.atZone(IST).toEpochSecond();
                double o = StubProviders.price(s, at);
                double c = StubProviders.price(s, at + minutes * 60L);
                LocalDateTime label = unit.equals("days") ? d.atStartOfDay() : t;
                out.add(List.of(label.format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm:ss")) + "+05:30", o, Math.max(o, c), Math.min(o, c), c, 10_000, key.startsWith("NSE_FO") ? 1000 : 0));
            }
            return out;
        }
    }
}
