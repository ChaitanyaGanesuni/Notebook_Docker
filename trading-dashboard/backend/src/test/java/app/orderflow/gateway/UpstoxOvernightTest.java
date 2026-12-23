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
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.util.TestSocketUtils;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/** A first visit after midnight, before Upstox has moved the finished day into its history. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.DEFINED_PORT)
@Import({StubProviders.class, StubUpstox.class, MovingClock.class})
class UpstoxOvernightTest {
    private static final int PORT = TestSocketUtils.findAvailableTcpPort();

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry r) {
        moveTo("2025-12-13T00:30:00");
        r.add("server.port", () -> PORT);
        StubbedGateway.settings("" + PORT).forEach((k, v) -> r.add(k, () -> v));
        r.add("gateway.kite.api-key", () -> "");
    }

    @Autowired JsonMapper json;
    private final HttpClient http = HttpClient.newHttpClient();

    private interface Check {
        boolean done() throws Exception;
    }

    private static void until(Check c) throws Exception {
        for (int i = 0; i < 200 && !c.done(); i++) Thread.sleep(100);
        assertThat(c.done()).isTrue();
    }

    private JsonNode get(String path) throws Exception {
        return json.readTree(http.send(HttpRequest.newBuilder(URI.create("http://localhost:" + PORT + path)).build(), HttpResponse.BodyHandlers.ofString()).body());
    }

    /** Waits until all 46 instruments end at the given bar and the status says so. */
    private void waitFor(String lastBar, String reason) throws Exception {
        long t = at(lastBar).getEpochSecond();
        until(() -> {
            JsonNode b = get("/api/v1/board?market=BSE");
            if (b.path("pending").asInt() > 0 || b.path("series").size() < 46) return false;
            for (JsonNode s : b.path("series")) if (s.path("candles").get(s.path("candles").size() - 1).get(0).asLong() != t) return false;
            return true;
        });
        until(() -> get("/api/v1/status").path("markets").path("BSE").path("reason").asString("").equals(reason));
    }

    @Test
    void picksUpAFinishedDayWhenUpstoxReleasesIt() throws Exception {
        waitFor("2025-12-11T15:25:00", "Market closed. Upstox has not released the bars of 12 Dec yet, so this is 11 Dec");
        moveTo("2025-12-13T06:30:00");
        waitFor("2025-12-12T15:25:00", "Market closed. Prices are from the last session");
    }
}
