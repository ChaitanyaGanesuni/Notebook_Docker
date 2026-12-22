package app.orderflow.gateway.model;

public record IndexQuote(String id, double ltp, double prevClose, long ts, DataMode mode) {}
