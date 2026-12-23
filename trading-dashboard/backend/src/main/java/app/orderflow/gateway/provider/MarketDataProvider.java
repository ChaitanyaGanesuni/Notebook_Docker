package app.orderflow.gateway.provider;

import app.orderflow.gateway.market.MarketBook;
import app.orderflow.gateway.market.Universe;
import app.orderflow.gateway.model.Candle;
import app.orderflow.gateway.model.IndexQuote;
import app.orderflow.gateway.model.MarketId;
import app.orderflow.gateway.model.MarketStatus;
import app.orderflow.gateway.model.Timeframe;
import java.util.Collection;
import java.util.List;
import java.util.Set;

/** Implement this and register it as a bean to add a data source. */
public interface MarketDataProvider {
    String id();

    Set<MarketId> markets();

    /** Whether the user has set this provider up. The first one that is serves the market. */
    boolean configured();

    /** Whether this provider can serve anything now, and why not. Must not call the network. */
    MarketStatus readiness(MarketId market);

    /** Begin filling the book in the background. Called once per market, on first use. */
    void start(MarketBook book);

    List<Candle> candles(MarketId market, String symbol, Timeframe timeframe);

    /** Latest known index values. Indices the provider cannot supply are left out. */
    List<IndexQuote> indices(Collection<Universe.Index> wanted);
}
