package app.orderflow.stub;

import app.orderflow.gateway.market.Universe;
import app.orderflow.gateway.model.MarketId;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.time.Clock;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.zip.GZIPOutputStream;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.socket.BinaryMessage;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.handler.TextWebSocketHandler;

/**
 * Pretend Kite and Twelve Data servers that answer in the documented formats with made-up prices.
 *
 * <p>Test code only: it is not part of the packaged gateway, and it lives outside the gateway's package so that
 * component scanning never finds it.
 */
@TestConfiguration
public class StubProviders {
    public static final String KEY = "stub-key";
    public static final String TOKEN = "stub-token";

    public static double base(String symbol) {
        return 100 + Math.abs(symbol.hashCode() % 900);
    }

    public static double price(String symbol, long epochSecond) {
        double b = base(symbol);
        return Math.round(b * (1 + 0.02 * Math.sin(epochSecond / 9000.0 + symbol.hashCode()) + 0.004 * Math.sin(epochSecond / 700.0 + b)) * 100) / 100.0;
    }

    @Bean
    WebSocketConfigurer stubSockets(Kite kite, Twelve twelve) {
        return r -> r.addHandler(kite.ticker, "/stub/kite-ws").addHandler(twelve.stream, "/stub/twelve-ws");
    }

    @RestController
    @RequestMapping("/stub/kite")
    public static class Kite {
        private static final DateTimeFormatter ASK = DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm:ss");
        public final Map<Long, String> names = new LinkedHashMap<>();
        public final AtomicInteger historyCalls = new AtomicInteger();
        public final Ticker ticker = new Ticker();
        public volatile boolean expired;
        private final String nse;
        private final String nfo;
        private final Clock clock;

        Kite(Universe universe, Clock clock) {
            this.clock = clock;
            StringBuilder eq = new StringBuilder("instrument_token,exchange_token,tradingsymbol,name,last_price,expiry,strike,tick_size,lot_size,instrument_type,segment,exchange\n");
            StringBuilder fut = new StringBuilder(eq);
            long n = 1000;
            for (String s : universe.symbols(MarketId.NSE)) {
                n++;
                // One symbol is missing on purpose.
                if (s.equals("PAYTM")) continue;
                names.put(n * 256 + 1, s);
                eq.append(n * 256 + 1).append(",1,").append(s).append(",\"").append(s).append(", LTD\",0,,0,0.05,1,EQ,NSE,NSE\n");
                names.put(n * 256 + 2, s);
                fut.append(n * 256 + 2).append(",1,").append(s).append("25DECFUT,\"").append(s).append("\",0,2099-12-30,0,0.05,500,FUT,NFO-FUT,NFO\n");
                fut.append(n * 256 + 34).append(",1,").append(s).append("26JANFUT,\"").append(s).append("\",0,2100-01-27,0,0.05,500,FUT,NFO-FUT,NFO\n");
            }
            nse = eq.toString();
            nfo = fut.toString();
        }

        private ResponseEntity<Object> guard(String auth, Object body) {
            if (expired || !("token " + KEY + ":" + TOKEN).equals(auth)) return ResponseEntity.status(403).body(Map.of("status", "error", "message", "Incorrect `api_key` or `access_token`.", "error_type", "TokenException"));
            return ResponseEntity.ok(body);
        }

        @GetMapping("/instruments/{exchange}")
        ResponseEntity<Object> instruments(@PathVariable String exchange, @RequestHeader("Authorization") String auth) throws IOException {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            try (GZIPOutputStream gz = new GZIPOutputStream(out)) {
                gz.write((exchange.equals("NFO") ? nfo : nse).getBytes());
            }
            return guard(auth, out.toByteArray());
        }

        @GetMapping("/quote")
        ResponseEntity<Object> quote(@RequestParam List<String> i, @RequestHeader("Authorization") String auth) {
            Map<String, Object> data = new LinkedHashMap<>();
            long now = clock.instant().getEpochSecond();
            for (String id : i) {
                String s = id.substring(4).replaceAll("25DECFUT$", "");
                data.put(id, Map.of("instrument_token", 1, "last_price", price(s, now), "volume", 1_000_000, "oi", id.startsWith("NFO:") ? 1100 : 0, "ohlc", Map.of("open", base(s), "high", base(s), "low", base(s), "close", base(s))));
            }
            return guard(auth, Map.of("status", "success", "data", data));
        }

        @GetMapping("/instruments/historical/{token}/{interval}")
        ResponseEntity<Object> history(@PathVariable long token, @PathVariable String interval, @RequestParam String from, @RequestParam String to, @RequestParam(defaultValue = "0") int oi, @RequestHeader("Authorization") String auth) {
            historyCalls.incrementAndGet();
            String s = names.get(token);
            List<Object> candles = new ArrayList<>();
            LocalDateTime end = LocalDateTime.parse(to, ASK);
            boolean daily = interval.equals("day");
            for (LocalDate d = LocalDateTime.parse(from, ASK).toLocalDate(); !d.isAfter(end.toLocalDate()); d = d.plusDays(1)) {
                if (d.getDayOfWeek().getValue() > 5) continue;
                for (LocalDateTime t = d.atTime(9, 15); t.isBefore(d.atTime(15, 30)) && !t.isAfter(end); t = t.plusMinutes(daily ? 1000 : 5)) {
                    long at = t.toEpochSecond(ZoneOffset.ofHoursMinutes(5, 30));
                    double o = price(s, at);
                    double c = price(s, at + 300);
                    List<Object> row = new ArrayList<>(List.of(t.format(DateTimeFormatter.ISO_LOCAL_DATE_TIME) + "+0530", o, Math.max(o, c), Math.min(o, c), c, 10_000 + Math.abs((at / 300 * 7919) % 9000)));
                    if (oi == 1) row.add(1000);
                    candles.add(row);
                }
            }
            return guard(auth, Map.of("status", "success", "data", Map.of("candles", candles)));
        }

        public class Ticker extends TextWebSocketHandler {
            public final List<String> received = new CopyOnWriteArrayList<>();
            final Map<String, WebSocketSession> open = new ConcurrentHashMap<>();

            @Override
            public void afterConnectionEstablished(WebSocketSession s) throws IOException {
                if (!s.getUri().getQuery().equals("api_key=" + KEY + "&access_token=" + TOKEN)) {
                    s.close();
                    return;
                }
                s.setTextMessageSizeLimit(1 << 20);
                open.put(s.getId(), s);
                s.sendMessage(new BinaryMessage(new byte[] {0}));
            }

            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage m) {
                received.add(m.getPayload());
            }

            @Override
            public void afterConnectionClosed(WebSocketSession s, org.springframework.web.socket.CloseStatus status) {
                open.remove(s.getId());
            }

            public void send(ByteBuffer message) throws IOException {
                for (WebSocketSession s : open.values()) s.sendMessage(new BinaryMessage(message.duplicate()));
            }
        }
    }

    @RestController
    @RequestMapping("/stub/twelve")
    public static class Twelve {
        public final AtomicInteger credits = new AtomicInteger();
        public final Stream stream = new Stream();
        private final Clock clock;

        Twelve(Clock clock) {
            this.clock = clock;
        }

        @GetMapping("/time_series")
        Object series(@RequestParam String symbol, @RequestParam String interval, @RequestParam int outputsize, @RequestHeader("Authorization") String auth) {
            if (!auth.equals("apikey " + KEY)) return Map.of("code", 401, "message", "bad key", "status", "error");
            String[] all = symbol.split(",");
            credits.addAndGet(all.length);
            // One symbol spoils the whole batch, and is refused on its own too.
            if (List.of(all).contains("HG1")) return Map.of("code", 403, "message", "HG1 is not in this plan", "status", "error");
            Map<String, Object> out = new LinkedHashMap<>();
            for (String s : all) out.put(s, one(s, interval, outputsize));
            return all.length == 1 ? out.get(all[0]) : out;
        }

        private Object one(String s, String interval, int size) {
            if (s.equals("SHIB/USD")) return Map.of("code", 404, "message", "symbol not found", "status", "error");
            int step = interval.equals("5min") ? 300 : interval.equals("1day") ? 86400 : 60;
            long last = clock.instant().getEpochSecond() / step * step;
            List<Object> values = new ArrayList<>();
            for (long t = last - (long) (size - 1) * step; t <= last; t += step) {
                double o = price(s, t);
                double c = price(s, t + step);
                String when = LocalDateTime.ofEpochSecond(t, 0, ZoneOffset.UTC).format(DateTimeFormatter.ofPattern(step == 86400 ? "yyyy-MM-dd" : "yyyy-MM-dd HH:mm:ss"));
                values.add(Map.of("datetime", when, "open", "" + o, "high", "" + Math.max(o, c), "low", "" + Math.min(o, c), "close", "" + c));
            }
            return Map.of("meta", Map.of("symbol", s), "values", values, "status", "ok");
        }

        @GetMapping("/quote")
        Object quote(@RequestParam String symbol) {
            Map<String, Object> out = new LinkedHashMap<>();
            for (String s : symbol.split(",")) {
                // One index is refused, as it would be on a small plan.
                out.put(s, s.startsWith("N225") ? Map.of("code", 403, "status", "error") : Map.of("symbol", s.split(":")[0], "exchange", s.startsWith("DIA") ? "OTHER" : s.split(":")[1], "close", "" + base(s) * 1.01, "previous_close", "" + base(s), "timestamp", clock.instant().getEpochSecond()));
            }
            return out;
        }

        public class Stream extends TextWebSocketHandler {
            public final List<String> received = new CopyOnWriteArrayList<>();
            final Map<String, WebSocketSession> open = new ConcurrentHashMap<>();

            @Override
            public void afterConnectionEstablished(WebSocketSession s) {
                open.put(s.getId(), s);
            }

            @Override
            protected void handleTextMessage(WebSocketSession s, TextMessage m) {
                received.add(m.getPayload());
            }

            public void send(String symbol, double price) throws IOException {
                for (WebSocketSession s : open.values()) s.sendMessage(new TextMessage("{\"event\":\"price\",\"symbol\":\"" + symbol + "\",\"type\":\"Digital Currency\",\"timestamp\":" + clock.instant().getEpochSecond() + ",\"price\":" + price + "}"));
            }
        }
    }
}
