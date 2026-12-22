package app.orderflow.gateway.api;

import app.orderflow.gateway.market.MarketBook;
import app.orderflow.gateway.market.MarketService;
import app.orderflow.gateway.market.SeriesState;
import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.DataMode;
import app.orderflow.gateway.model.IndexQuote;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import app.orderflow.gateway.model.Timeframe;
import app.orderflow.gateway.provider.ProviderException;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;

/** Read-only market data. There is no route that places an order or reads an account. */
@RestController
@RequestMapping("/api/v1")
class MarketController {
    record Status(Map<MarketId, MarketStatus> markets) {}

    record Board(DataMode mode, int pending, List<SeriesState.Snapshot> series) {}

    record Bars(List<Candle> candles) {}

    record Indices(List<IndexQuote> indices) {}

    record Problem(String error) {}

    private final MarketService service;

    MarketController(MarketService service) {
        this.service = service;
    }

    @GetMapping("/status")
    Status status() {
        Map<MarketId, MarketStatus> out = new LinkedHashMap<>();
        Arrays.stream(MarketId.values()).forEach(m -> out.put(m, service.status(m)));
        return new Status(out);
    }

    @GetMapping("/board")
    Board board(@RequestParam MarketId market) {
        MarketBook book = service.open(market);
        return new Board(service.status(market).mode(), book.pending(), book.snapshots());
    }

    @GetMapping("/candles")
    Bars candles(@RequestParam String id, @RequestParam String tf) {
        return new Bars(service.candles(id, Timeframe.of(tf)));
    }

    @GetMapping("/indices")
    Indices indices() {
        return new Indices(service.indices());
    }

    @ExceptionHandler
    ResponseEntity<Problem> provider(ProviderException e) {
        HttpStatus status = e.kind() == ProviderException.Kind.RATE_LIMIT ? HttpStatus.TOO_MANY_REQUESTS : HttpStatus.SERVICE_UNAVAILABLE;
        return ResponseEntity.status(status).body(new Problem(e.getMessage()));
    }

    @ExceptionHandler({IllegalArgumentException.class, MethodArgumentTypeMismatchException.class})
    ResponseEntity<Problem> badRequest(Exception e) {
        return ResponseEntity.badRequest().body(new Problem(e instanceof IllegalArgumentException ? e.getMessage() : "Unknown market"));
    }
}
