package app.orderflow.gateway.market;

import app.orderflow.gateway.model.MarketId;
import java.io.IOException;
import java.io.InputStream;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/** The instruments the dashboard knows. Generated from the frontend: {@code npm run sync:universe}. */
@Component
public class Universe {
    public record Index(String id, MarketId market) {
        public String symbol() {
            return id.substring(id.indexOf(':') + 1);
        }
    }

    private record File(Map<MarketId, List<String>> markets, List<Index> indices) {}

    private final File file;

    public Universe(JsonMapper json) throws IOException {
        try (InputStream in = new ClassPathResource("universe.json").getInputStream()) {
            this.file = json.readValue(in, File.class);
        }
    }

    public List<String> symbols(MarketId market) {
        return file.markets().get(market);
    }

    public List<Index> indices() {
        return file.indices();
    }

    public record Ref(MarketId market, String symbol) {}

    /** Resolves ids such as {@code NSE:SWIGGY}. Anything outside the universe is refused. */
    public Optional<Ref> find(String id) {
        int cut = id.indexOf(':');
        if (cut < 1) return Optional.empty();
        try {
            MarketId market = MarketId.valueOf(id.substring(0, cut));
            String symbol = id.substring(cut + 1);
            return symbols(market).contains(symbol) ? Optional.of(new Ref(market, symbol)) : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }
}
