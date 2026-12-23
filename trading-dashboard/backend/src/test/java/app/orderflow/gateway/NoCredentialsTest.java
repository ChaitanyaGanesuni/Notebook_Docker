package app.orderflow.gateway;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.web.servlet.MockMvc;

/** Without keys the gateway must say so and must not invent prices. */
@SpringBootTest(properties = {"gateway.kite.api-key=", "gateway.kite.access-token=", "gateway.kite.access-token-file=", "gateway.upstox.token=", "gateway.twelve-data.api-key="})
@AutoConfigureMockMvc
class NoCredentialsTest {
    @Autowired MockMvc mvc;

    @Test
    void everyMarketIsUnavailableWithAReason() throws Exception {
        mvc.perform(get("/api/v1/status")).andExpect(status().isOk()).andExpect(jsonPath("$.markets.NSE.mode").value("UNAVAILABLE")).andExpect(jsonPath("$.markets.NSE.reason").value("No key is set on the gateway for Kite Connect or Upstox")).andExpect(jsonPath("$.markets.CRYPTO.mode").value("UNAVAILABLE"));
        mvc.perform(get("/api/v1/board").param("market", "NSE")).andExpect(status().isServiceUnavailable()).andExpect(jsonPath("$.error").exists()).andExpect(jsonPath("$.series").doesNotExist());
        mvc.perform(get("/api/v1/candles").param("id", "US:AAPL").param("tf", "5m")).andExpect(status().isServiceUnavailable());
        mvc.perform(get("/api/v1/indices")).andExpect(jsonPath("$.indices").isEmpty());
    }
}
