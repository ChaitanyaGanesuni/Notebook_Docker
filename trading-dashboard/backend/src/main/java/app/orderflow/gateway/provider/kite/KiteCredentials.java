package app.orderflow.gateway.provider.kite;

import app.orderflow.gateway.config.GatewayProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;

/** Reads the API key once and the daily access token as often as it changes. */
final class KiteCredentials {
    private final GatewayProperties.Kite props;
    private long stamp = -1;
    private String fileToken = "";
    /** A token Kite has refused. It is not tried again. */
    private volatile String refused = "";

    KiteCredentials(GatewayProperties.Kite props) {
        this.props = props;
    }

    String apiKey() {
        return props.apiKey();
    }

    synchronized String token() {
        if (props.accessTokenFile().isBlank()) return props.accessToken();
        Path file = Path.of(props.accessTokenFile());
        try {
            long now = Files.getLastModifiedTime(file).toMillis();
            if (now != stamp) {
                fileToken = Files.readString(file).strip();
                stamp = now;
            }
        } catch (IOException e) {
            stamp = -1;
            fileToken = "";
        }
        return fileToken;
    }

    void refuse(String token) {
        refused = token;
    }

    /** Null when Kite can be called, otherwise what the user has to do. */
    String problem() {
        if (props.apiKey().isBlank()) return "Kite Connect API key is not set on the gateway";
        String token = token();
        if (token.isBlank() && !props.accessTokenFile().isBlank() && Files.exists(Path.of(props.accessTokenFile())) && !Files.isReadable(Path.of(props.accessTokenFile()))) return "The gateway may not read the Kite access token file. Check its owner";
        if (token.isBlank()) return "Kite access token is missing. Run scripts/kite-token.sh";
        if (token.equals(refused)) return "Kite access token has expired. Run scripts/kite-token.sh";
        return null;
    }
}
