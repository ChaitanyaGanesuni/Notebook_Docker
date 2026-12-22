package app.orderflow.gateway.model;

/** {@code reason} is shown to the user as it is, so it must never contain a credential. */
public record MarketStatus(DataMode mode, String provider, String reason) {}
