package app.orderflow.gateway.model;

/** The gateway never reports SIMULATED: it either has provider data or says that it has none. */
public enum DataMode {
    LIVE,
    DELAYED,
    UNAVAILABLE
}
