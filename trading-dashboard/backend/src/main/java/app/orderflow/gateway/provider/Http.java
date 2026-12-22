package app.orderflow.gateway.provider;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.zip.GZIPInputStream;

/** Small wrapper around the JDK client. Errors never repeat the URL, because it can hold an API key. */
public final class Http {
    public record Reply(int status, String body) {}

    public static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    private Http() {}

    public static Reply get(String url, String... headers) {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(25)).GET();
        if (headers.length > 0) req.headers(headers);
        try {
            HttpResponse<byte[]> res = CLIENT.send(req.build(), HttpResponse.BodyHandlers.ofByteArray());
            return new Reply(res.statusCode(), text(res.body()));
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(ProviderException.Kind.NETWORK, "Request interrupted");
        } catch (IOException e) {
            throw new ProviderException(ProviderException.Kind.NETWORK, "The provider could not be reached");
        }
    }

    /** Kite sends its instrument list gzipped whether or not the client asked for it. */
    static String text(byte[] body) throws IOException {
        boolean gzip = body.length > 2 && (body[0] & 0xff) == 0x1f && (body[1] & 0xff) == 0x8b;
        if (!gzip) return new String(body, StandardCharsets.UTF_8);
        try (GZIPInputStream in = new GZIPInputStream(new ByteArrayInputStream(body))) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        }
    }

    public static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
