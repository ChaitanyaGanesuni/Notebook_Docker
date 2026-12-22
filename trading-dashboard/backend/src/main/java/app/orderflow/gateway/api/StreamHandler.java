package app.orderflow.gateway.api;

import app.orderflow.gateway.market.MarketBook;
import app.orderflow.gateway.market.MarketService;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import app.orderflow.gateway.provider.ProviderException;
import java.io.IOException;
import java.time.Clock;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.web.socket.CloseStatus;
import org.springframework.web.socket.TextMessage;
import org.springframework.web.socket.WebSocketSession;
import org.springframework.web.socket.handler.ConcurrentWebSocketSessionDecorator;
import org.springframework.web.socket.handler.TextWebSocketHandler;
import org.springframework.web.util.UriComponentsBuilder;
import tools.jackson.databind.json.JsonMapper;

/** Pushes one batch of changed quotes per second to every dashboard watching a market. */
@Component
public class StreamHandler extends TextWebSocketHandler {
    private static final int MAX_CLIENTS = 100;

    private record Client(WebSocketSession socket, MarketId market) {}

    record Ticks(String type, List<Object[]> ticks) {}

    record StatusEvent(String type, String mode, String reason) {}

    record Signal(String type) {}

    private final Map<String, Client> clients = new ConcurrentHashMap<>();
    private final Map<MarketId, MarketStatus> told = new ConcurrentHashMap<>();
    private final MarketService service;
    private final JsonMapper json;
    private final Clock clock;

    public StreamHandler(MarketService service, JsonMapper json, Clock clock) {
        this.service = service;
        this.json = json;
        this.clock = clock;
    }

    @Override
    public void afterConnectionEstablished(WebSocketSession session) throws IOException {
        MarketId market;
        try {
            market = MarketId.valueOf(String.valueOf(UriComponentsBuilder.fromUri(session.getUri()).build().getQueryParams().getFirst("market")));
            if (clients.size() >= MAX_CLIENTS) {
                session.close(CloseStatus.SERVICE_OVERLOAD);
                return;
            }
            service.open(market);
        } catch (IllegalArgumentException | ProviderException e) {
            session.close(CloseStatus.POLICY_VIOLATION);
            return;
        }
        Client c = new Client(new ConcurrentWebSocketSessionDecorator(session, 5_000, 1 << 20), market);
        clients.put(session.getId(), c);
        MarketStatus s = service.status(market);
        send(c, new TextMessage(json.writeValueAsString(new StatusEvent("status", s.mode().name(), s.reason()))));
    }

    @Override
    public void afterConnectionClosed(WebSocketSession session, CloseStatus status) {
        clients.remove(session.getId());
    }

    @Scheduled(fixedRate = 1000)
    void push() {
        for (MarketId m : MarketId.values()) {
            MarketBook book = service.running(m);
            if (book == null) continue;
            // Always drained, so a dashboard that connects later is not sent old changes.
            List<Object[]> rows = book.drain();
            boolean reload = book.takeReload();
            List<Client> watching = clients.values().stream().filter(c -> c.market() == m).toList();
            if (watching.isEmpty()) continue;
            book.viewed(clock.millis());
            MarketStatus now = service.status(m);
            if (!now.equals(told.put(m, now))) broadcast(watching, new StatusEvent("status", now.mode().name(), now.reason()));
            if (reload) broadcast(watching, new Signal("reload"));
            // Sent as well as a reload, which the dashboard may put off for a few seconds.
            if (!rows.isEmpty()) broadcast(watching, new Ticks("ticks", rows));
        }
    }

    @Scheduled(fixedRate = 10_000)
    void heartbeat() {
        broadcast(List.copyOf(clients.values()), new Signal("heartbeat"));
    }

    private void broadcast(List<Client> to, Object event) {
        TextMessage m = new TextMessage(json.writeValueAsString(event));
        for (Client c : to) send(c, m);
    }

    private void send(Client c, TextMessage m) {
        try {
            c.socket().sendMessage(m);
        } catch (IOException | RuntimeException e) {
            clients.remove(c.socket().getId());
            try {
                c.socket().close(CloseStatus.SESSION_NOT_RELIABLE);
            } catch (IOException ignored) {
                // Already gone.
            }
        }
    }
}
