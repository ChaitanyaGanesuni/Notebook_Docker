package app.orderflow.gateway.provider;

/** A provider refused or failed a request. The message is safe to show: it never holds a credential. */
public class ProviderException extends RuntimeException {
    public enum Kind {
        AUTH,
        RATE_LIMIT,
        NOT_AVAILABLE,
        NETWORK
    }

    private final Kind kind;

    public ProviderException(Kind kind, String message) {
        super(message);
        this.kind = kind;
    }

    public Kind kind() {
        return kind;
    }
}
