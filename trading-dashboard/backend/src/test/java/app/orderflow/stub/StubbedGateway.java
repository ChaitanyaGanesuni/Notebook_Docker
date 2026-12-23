package app.orderflow.stub;

import app.orderflow.gateway.GatewayApplication;
import app.orderflow.gateway.market.Universe;
import app.orderflow.gateway.model.MarketId;
import java.util.Map;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.scheduling.annotation.Scheduled;

/**
 * Runs the gateway against the stub providers, to try the dashboard's live path without credentials:
 * {@code mvn spring-boot:test-run}. The prices are made up although the dashboard says LIVE. With {@code STUB_NSE=upstox}
 * in the environment, NSE and BSE come from the stub Upstox instead of the stub Kite.
 */
public class StubbedGateway {
    public static void main(String[] args) {
        String port = System.getenv().getOrDefault("PORT", "8080");
        settings(port).forEach(System::setProperty);
        if ("upstox".equals(System.getenv("STUB_NSE"))) System.setProperty("gateway.kite.api-key", "");
        SpringApplication.from(GatewayApplication::main).with(StubProviders.class, StubUpstox.class, Ticks.class).run(args);
    }

    public static Map<String, String> settings(String port) {
        String http = "http://localhost:" + port + "/stub/";
        String ws = "ws://localhost:" + port + "/stub/";
        return Map.ofEntries(
                Map.entry("gateway.kite.api-key", StubProviders.KEY),
                Map.entry("gateway.kite.access-token", StubProviders.TOKEN),
                Map.entry("gateway.kite.base-url", http + "kite"),
                Map.entry("gateway.kite.ws-url", ws + "kite-ws"),
                Map.entry("gateway.kite.historical-per-second", "200"),
                Map.entry("gateway.upstox.token", StubProviders.TOKEN),
                Map.entry("gateway.upstox.base-url", http + "upstox"),
                Map.entry("gateway.upstox.instruments-url", http + "upstox/instruments"),
                Map.entry("gateway.upstox.requests-per-second", "200"),
                Map.entry("gateway.twelve-data.api-key", StubProviders.KEY),
                Map.entry("gateway.twelve-data.base-url", http + "twelve"),
                Map.entry("gateway.twelve-data.ws-url", ws + "twelve-ws"),
                Map.entry("gateway.twelve-data.streaming", "true"),
                Map.entry("gateway.twelve-data.credits-per-minute", "500"),
                Map.entry("gateway.twelve-data.credits-per-day", "50000"));
    }

    @TestConfiguration
    static class Ticks {
        @Bean
        Object ticks(Universe universe, StubProviders.Twelve twelve) {
            return new Object() {
                @Scheduled(fixedRate = 1000)
                void tick() throws Exception {
                    long now = System.currentTimeMillis() / 1000;
                    for (String s : universe.symbols(MarketId.CRYPTO)) twelve.stream.send(s, StubProviders.price(s, now * 5));
                }
            };
        }
    }
}
