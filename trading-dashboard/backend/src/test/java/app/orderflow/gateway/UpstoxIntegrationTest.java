package app.orderflow.gateway;

import static app.orderflow.stub.MovingClock.at;
import static app.orderflow.stub.MovingClock.moveTo;
import static org.assertj.core.api.Assertions.assertThat;

import app.orderflow.stub.MovingClock;
import app.orderflow.stub.StubProviders;
import app.orderflow.stub.StubUpstox;
import app.orderflow.stub.StubbedGateway;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.util.function.Predicate;
import org.junit.jupiter.api.MethodOrderer;
import org.junit.jupiter.api.Order;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.TestMethodOrder;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.TestSocketUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** The gateway against a stub Upstox, from Thursday 11 December 2025 at 12:21 IST until the next morning. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
@Import({StubProviders.class, StubUpstox.class, MovingClock.class})
@TestMethodOrder(MethodOrderer.OrderAnnotation.class)
class UpstoxIntegrationTest {
    private static final int PORT = TestSocketUtils.findAvailableTcpPort();
    private static final double BASE = StubProviders.base("SWIGGY");

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry r) {
        moveTo("2025-12-11T12:21:00");
        r.add("server.port", () -> PORT);
        StubbedGateway.settings("" + PORT).forEach((k, v) -> r.add(k, () -> v));
        // Kite would be used first if it were set up.
        r.add("gateway.kite.api-key", () -> "");
    }

    @Autowired StubUpstox.Upstox upstox;
    @Autowired JsonMapper json;
    private final HttpClient http = HttpClient.newHttpClient();

    private HttpResponse<String> raw(String path) throws Exception {
        return http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + PORT + path)).build(), HttpResponse.BodyHandlers.ofString());
    }

    private JsonNode get(String path) throws Exception {
        HttpResponse<String> r = raw(path);
        assertThat(r.statusCode()).as(path + " " + r.body()).isEqualTo(200);
        return json.readTree(r.body());
    }

    private static JsonNode find(JsonNode list, String field, String value) {
        for (JsonNode n : list) if (n.path(field).asString("").equals(value)) return n;
        return null;
    }

    /** The board once SWIGGY looks as expected. */
    private JsonNode boardWhen(Predicate<JsonNode> swiggy) throws Exception {
        JsonNode last = null;
        for (int i = 0; i < 300; i++) {
            JsonNode b = get("/api/v1/board?market=NSE");
            last = find(b.path("series"), "symbol", "SWIGGY");
            if (b.path("pending").asInt() == 0 && last != null && swiggy.test(last)) return b;
            Thread.sleep(100);
        }
        throw new AssertionError("SWIGGY stayed at " + last);
    }

    private JsonNode nse() throws Exception {
        return get("/api/v1/status").path("markets").path("NSE");
    }

    private static long lastBar(JsonNode candles) {
        return candles.get(candles.size() - 1).get(0).asLong();
    }

    private static double num(JsonNode n, String field) {
        return n.path(field).asDouble(Double.NaN);
    }

    @Test
    @Order(1)
    void loadsTheSessionWithOpenInterest() throws Exception {
        JsonNode board = boardWhen(s -> num(s, "oiPct") == 10.0);
        assertThat(board.path("mode").asString()).isEqualTo("DELAYED");
        assertThat(board.path("series").size()).isEqualTo(211); // PAYTM is missing from the stub
        JsonNode swiggy = find(board.path("series"), "symbol", "SWIGGY");
        assertThat(num(swiggy, "prevClose")).isEqualTo(BASE);
        assertThat(swiggy.path("candles").size()).isEqualTo(38); // 09:15 to 12:20
        assertThat(swiggy.path("candles").get(0).get(0).asLong()).isEqualTo(at("2025-12-11T09:15:00").getEpochSecond());
        assertThat(nse().path("provider").asString()).isEqualTo("Upstox");
        assertThat(nse().path("reason").asString()).isEqualTo("Prices refresh every 10 seconds");
        // Quotes are one request for many, so only candles are counted: a session for each stock, a base for each future.
        for (int i = 0; i < 200 && upstox.historyCalls.get() < 422; i++) Thread.sleep(100);
        Thread.sleep(1000);
        assertThat(upstox.historyCalls.get()).isEqualTo(422);
    }

    @Test
    @Order(2)
    void keepsPricesCurrentWithoutFetchingBarsAgain() throws Exception {
        int before = upstox.historyCalls.get();
        moveTo("2025-12-11T12:22:30");
        JsonNode swiggy = find(boardWhen(s -> num(s, "ts") >= at("2025-12-11T12:22:30").toEpochMilli()).path("series"), "symbol", "SWIGGY");
        assertThat(num(swiggy, "ltp")).isEqualTo(StubProviders.price("SWIGGY", (long) num(swiggy, "ts") / 1000));
        assertThat(swiggy.path("candles").size()).isEqualTo(38);
        assertThat(upstox.historyCalls.get()).isEqualTo(before);
        // Prices go on when the futures cannot be read.
        upstox.futuresRefused = true;
        moveTo("2025-12-11T12:23:30");
        boardWhen(s -> num(s, "ts") >= at("2025-12-11T12:23:30").toEpochMilli());
        upstox.futuresRefused = false;
    }

    @Test
    @Order(3)
    void joinsHistoryAndTodayInCharts() throws Exception {
        JsonNode hours = get("/api/v1/candles?id=NSE:SWIGGY&tf=1h").path("candles");
        assertThat(lastBar(hours)).isEqualTo(at("2025-12-11T12:15:00").getEpochSecond());
        assertThat(hours.size()).isGreaterThan(400);
        for (int i = 1; i < hours.size(); i++) assertThat(hours.get(i).get(0).asLong()).isGreaterThan(hours.get(i - 1).get(0).asLong());
        JsonNode days = get("/api/v1/candles?id=NSE:SWIGGY&tf=1D").path("candles");
        assertThat(lastBar(days)).isEqualTo(at("2025-12-11T00:00:00").getEpochSecond());
        assertThat(days.get(days.size() - 2).get(0).asLong()).isEqualTo(at("2025-12-10T00:00:00").getEpochSecond());
        JsonNode weeks = get("/api/v1/candles?id=BSE:HDFCBANK&tf=1W").path("candles");
        assertThat(lastBar(weeks)).isEqualTo(at("2025-12-08T00:00:00").getEpochSecond());
        assertThat(weeks.size()).isGreaterThan(200);
        int before = upstox.historyCalls.get();
        get("/api/v1/candles?id=NSE:SWIGGY&tf=1h");
        assertThat(upstox.historyCalls.get()).isEqualTo(before);
        JsonNode indices = get("/api/v1/indices").path("indices");
        assertThat(find(indices, "id", "NSE:NIFTY 50").path("mode").asString()).isEqualTo("DELAYED");
        assertThat(num(find(indices, "id", "BSE:SENSEX"), "prevClose")).isEqualTo(StubProviders.base("BSE_INDEX|SENSEX"));
    }

    @Test
    @Order(4)
    void endsTheDayAtTheAuctionPrice() throws Exception {
        moveTo("2025-12-11T15:46:00");
        JsonNode swiggy = find(boardWhen(s -> num(s, "ltp") == StubUpstox.auction("SWIGGY") && s.path("candles").size() > 38).path("series"), "symbol", "SWIGGY");
        // The computer slept since 12:22, so the bars in between were fetched.
        assertThat(swiggy.path("candles").size()).isEqualTo(75);
        assertThat(lastBar(swiggy.path("candles"))).isEqualTo(at("2025-12-11T15:25:00").getEpochSecond());
        assertThat(num(swiggy, "prevClose")).isEqualTo(BASE);
        assertThat(num(swiggy, "volume")).isGreaterThan(500_000);
        assertThat(nse().path("reason").asString()).startsWith("Market closed");
    }

    @Test
    @Order(5)
    void keepsTheFinishedDayInChartsOvernight() throws Exception {
        moveTo("2025-12-12T01:00:00");
        JsonNode days = get("/api/v1/candles?id=NSE:SWIGGY&tf=1D").path("candles");
        assertThat(lastBar(days)).isEqualTo(at("2025-12-11T00:00:00").getEpochSecond());
        JsonNode hours = get("/api/v1/candles?id=NSE:SWIGGY&tf=1h").path("candles");
        assertThat(lastBar(hours)).isEqualTo(at("2025-12-11T15:15:00").getEpochSecond());
        JsonNode swiggy = find(boardWhen(s -> true).path("series"), "symbol", "SWIGGY");
        assertThat(lastBar(swiggy.path("candles"))).isEqualTo(at("2025-12-11T15:25:00").getEpochSecond());
    }

    @Test
    @Order(6)
    void opensTheNextDay() throws Exception {
        moveTo("2025-12-12T09:14:55");
        boardWhen(s -> true);
        JsonNode swiggy = find(boardWhen(s -> s.path("candles").size() == 1).path("series"), "symbol", "SWIGGY");
        assertThat(lastBar(swiggy.path("candles"))).isEqualTo(at("2025-12-12T09:15:00").getEpochSecond());
        assertThat(num(swiggy, "prevClose")).isEqualTo(BASE);
        assertThat(num(swiggy, "volume")).isLessThan(10_000);
        assertThat(num(swiggy, "oiPct")).isZero();
    }

    @Test
    @Order(7)
    void reportsARefusedTokenWithoutLeakingIt() throws Exception {
        upstox.revoked = true;
        assertThat(raw("/api/v1/candles?id=NSE:TCS&tf=1h").statusCode()).isEqualTo(503);
        String status = raw("/api/v1/status").body();
        JsonNode nse = json.readTree(status).path("markets").path("NSE");
        assertThat(nse.path("mode").asString()).isEqualTo("UNAVAILABLE");
        assertThat(nse.path("reason").asString()).contains("refused the token");
        assertThat(status).doesNotContain(StubProviders.TOKEN);
        assertThat(get("/api/v1/indices").path("indices").toString()).doesNotContain("NIFTY");
    }
}
