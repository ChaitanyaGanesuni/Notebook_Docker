package app.orderflow.gateway.config;

import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;

@ConfigurationProperties("gateway")
public record GatewayProperties(List<String> allowedOrigins, Kite kite, TwelveData twelveData) {

    public record Kite(String apiKey, String accessToken, String accessTokenFile, String baseUrl, String wsUrl, int historicalPerSecond) {
        /** Keeps credentials out of logs. */
        @Override
        public String toString() {
            return "Kite[baseUrl=" + baseUrl + "]";
        }
    }

    public record TwelveData(String apiKey, int creditsPerMinute, int creditsPerDay, boolean streaming, String baseUrl, String wsUrl) {
        @Override
        public String toString() {
            return "TwelveData[baseUrl=" + baseUrl + "]";
        }
    }
}
