package app.orderflow.gateway;

import static org.assertj.core.api.Assertions.assertThat;

import app.orderflow.gateway.provider.kite.KitePackets;
import app.orderflow.stub.StubProviders;
import app.orderflow.stub.StubbedGateway;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.net.http.WebSocket;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.context.annotation.Primary;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.TestSocketUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The whole gateway against stub Kite and Twelve Data servers, on Thursday 11 December 2025 at 12:21 IST. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
@Import({StubProviders.class, GatewayIntegrationTest.FixedDay.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class GatewayIntegrationTest {
    private static final int PORT = TestSocketUtils.findAvailableTcpPort();

    @TestConfiguration
    static class FixedDay {
        @Bean
        @Primary
        Clock testClock() {
            Duration shift = Duration.between(Instant.now(), Instant.parse("2025-12-11T06:51:00Z"));
            return Clock.offset(Clock.system(ZoneOffset.UTC), shift);
        }
    }

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry r) {
        r.add("server.port", () -> PORT);
        StubbedGateway.settings("" + PORT).forEach((k, v) -> r.add(k, () -> v));
    }

    @Autowired StubProviders.Kite kite;
    @Autowired StubProviders.Twelve twelve;
    @Autowired JsonMapper json;
    private final HttpClient http = HttpClient.newHttpClient();

    private HttpResponse<String> raw(String path, String... headers) throws Exception {
        HttpRequest.Builder b = HttpRequest.newBuilder(URI.create("http://localhost:" + PORT + path));
        if (headers.length > 0) b.headers(headers);
        return http.send(b.build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode get(String path) throws Exception {
        HttpResponse<String> r = raw(path);
        assertThat(r.statusCode()).as(path + " " + r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    private static void until(BooleanSupplier done) throws InterruptedException {
        for (int i = 0; i < 200 && !done.getAsBoolean(); i++) Thread.sleep(100);
        assertThat(done.getAsBoolean()).isTrue();
    }

    private JsonNode find(JsonNode list, String field, String value) {
        for (JsonNode n : list) if (n.path(field).asString("").equals(value)) return n;
        return null;
    }

    private JsonNode loadedBoard(String market) throws Exception {
        JsonNode b = get("/api/v1/board?market=" + market);
        for (int i = 0; i < 200 && (b.path("pending").asInt() > 0 || b.path("series").isEmpty()); i++) {
            Thread.sleep(100);
            b = get("/api/v1/board?market=" + market);
        }
        assertThat(b.path("pending").asInt()).isZero();
        return b;
    }

    private BlockingQueue<JsonNode> watch(String market, String origin) throws Exception {
        BlockingQueue<JsonNode> out = new LinkedBlockingQueue<>();
        WebSocket.Builder b = http.newWebSocketBuilder();
        if (origin != null) b.header("Origin", origin);
        b.buildAsync(URI.create("ws://localhost:" + PORT + "/ws/v1/stream?market=" + market), new WebSocket.Listener() {
            private final StringBuilder part = new StringBuilder();

            @Override
            public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
                part.append(data);
                if (last) {
                    out.add(json.readTree(part.toString()));
                    part.setLength(0);
                }
                ws.request(1);
                return null;
            }
        }).get(5, TimeUnit.SECONDS);
        return out;
    }

    private static JsonNode next(BlockingQueue<JsonNode> q, String type) throws InterruptedException {
        for (int i = 0; i < 60; i++) {
            JsonNode n = q.poll(5, TimeUnit.SECONDS);
            if (n == null) break;
            if (n.path("type").asString("").equals(type)) return n;
        }
        throw new AssertionError("No " + type + " message");
    }

    /** Batches hold every instrument that changed, so look through all rows for the expected price. */
    private static JsonNode tick(BlockingQueue<JsonNode> q, String symbol, double price) throws InterruptedException {
        while (true) {
            for (JsonNode row : next(q, "ticks").path("ticks")) if (row.get(0).asString().equals(symbol) && row.get(1).asDouble() == price) return row;
        }
    }

    @Test
    @Order(1)
    void loadsNseWithOpenInterestAndStreamsTicks() throws Exception {
        JsonNode board = loadedBoard("NSE");
        assertThat(board.path("series").size()).isEqualTo(211); // PAYTM is missing from the stub
        JsonNode swiggy = find(board.path("series"), "symbol", "SWIGGY");
        assertThat(swiggy.path("prevClose").asDouble()).isEqualTo(StubProviders.base("SWIGGY"));
        assertThat(swiggy.path("candles").size()).isEqualTo(38); // 09:15 to 12:20
        assertThat(swiggy.path("candles").get(0).get(0).asLong()).isEqualTo(Instant.parse("2025-12-11T03:45:00Z").getEpochSecond());
        until(() -> kite.ticker.received.stream().anyMatch(m -> m.contains("\"full\"")));
        assertThat(kite.ticker.received).anyMatch(m -> m.contains("\"quote\""));

        until(() -> {
            try {
                return get("/api/v1/status").path("markets").path("NSE").path("mode").asString().equals("LIVE") && find(get("/api/v1/board?market=NSE").path("series"), "symbol", "SWIGGY").path("oiPct").asDouble(0) == 10.0;
            } catch (Exception e) {
                return false;
            }
        });

        BlockingQueue<JsonNode> q = watch("NSE", null);
        assertThat(next(q, "status").path("mode").asString()).isEqualTo("LIVE");
        long token = kite.names.entrySet().stream().filter(e -> e.getValue().equals("SWIGGY")).findFirst().orElseThrow().getKey();
        kite.ticker.send(KitePackets.quote(token, 54321, 2_000_000));
        JsonNode row = tick(q, "SWIGGY", 543.21);
        assertThat(row.get(2).asDouble()).isEqualTo(2_000_000);
        assertThat(row.get(3).asDouble()).isEqualTo(10.0);
    }

    @Test
    @Order(2)
    void loadsCryptoAndStreamsIt() throws Exception {
        JsonNode board = loadedBoard("CRYPTO");
        assertThat(board.path("series").size()).isEqualTo(18); // SHIB/USD is refused by the stub
        JsonNode btc = find(board.path("series"), "symbol", "BTC/USD");
        assertThat(btc.path("candles").get(0).get(0).asLong()).isEqualTo(Instant.parse("2025-12-11T00:00:00Z").getEpochSecond());
        assertThat(btc.path("oiPct").isNull()).isTrue();
        until(() -> twelve.stream.received.stream().anyMatch(m -> m.contains("BTC/USD") && !m.contains("SHIB/USD")));
        BlockingQueue<JsonNode> q = watch("CRYPTO", null);
        until(() -> {
            try {
                return get("/api/v1/status").path("markets").path("CRYPTO").path("mode").asString().equals("LIVE");
            } catch (Exception e) {
                return false;
            }
        });
        twelve.stream.send("BTC/USD", 777.5);
        assertThat(tick(q, "BTC/USD", 777.5).get(4).asLong()).isPositive();
    }

    @Test
    @Order(3)
    void cachesChartHistory() throws Exception {
        int before = kite.historyCalls.get();
        assertThat(get("/api/v1/candles?id=NSE:SWIGGY&tf=1W").path("candles").size()).isGreaterThan(150);
        get("/api/v1/candles?id=NSE:SWIGGY&tf=1W");
        assertThat(kite.historyCalls.get()).isEqualTo(before + 1);
        assertThat(get("/api/v1/candles?id=US:AAPL&tf=1D").path("candles").size()).isEqualTo(500);
    }

    @Test
    @Order(4)
    void servesIndicesFromBothProviders() throws Exception {
        until(() -> {
            try {
                JsonNode list = get("/api/v1/indices").path("indices");
                return find(list, "id", "NSE:NIFTY 50") != null && find(list, "id", "US:SPY:NYSE") != null && find(list, "id", "US:N225:JPX") == null && find(list, "id", "US:DIA:NYSE") == null;
            } catch (Exception e) {
                return false;
            }
        });
    }

    @Test
    @Order(5)
    void refusesUnknownInputAndForeignOrigins() throws Exception {
        assertThat(raw("/api/v1/candles?id=NSE:NOPE&tf=5m").statusCode()).isEqualTo(400);
        assertThat(raw("/api/v1/candles?id=NSE:SWIGGY&tf=2m").statusCode()).isEqualTo(400);
        assertThat(raw("/api/v1/board?market=MOON").statusCode()).isEqualTo(400);
        assertThat(raw("/api/v1/status", "Origin", "https://evil.example").statusCode()).isEqualTo(403);
        assertThat(raw("/api/v1/status", "Origin", "http://localhost:3000").headers().firstValue("access-control-allow-origin")).contains("http://localhost:3000");
        org.junit.jupiter.api.Assertions.assertThrows(Exception.class, () -> watch("NSE", "https://evil.example"));
    }

    @Test
    @Order(6)
    void reportsAnExpiredTokenWithoutLeakingIt() throws Exception {
        kite.expired = true;
        assertThat(raw("/api/v1/candles?id=NSE:TCS&tf=1m").statusCode()).isEqualTo(503);
        String status = raw("/api/v1/status").body();
        JsonNode nse = json.readTree(status).path("markets").path("NSE");
        assertThat(nse.path("mode").asString()).isEqualTo("UNAVAILABLE");
        assertThat(nse.path("reason").asString()).contains("expired");
        assertThat(status).doesNotContain(StubProviders.KEY).doesNotContain(StubProviders.TOKEN);
    }

    @Test
    @Order(7)
    void keepsTheRestOfABatchThatOneSymbolSpoils() throws Exception {
        JsonNode board = loadedBoard("COMMODITY");
        assertThat(board.path("series").size()).isEqualTo(6);
        assertThat(find(board.path("series"), "symbol", "XAU/USD")).isNotNull();
        assertThat(find(board.path("series"), "symbol", "HG1")).isNull();
    }
}
