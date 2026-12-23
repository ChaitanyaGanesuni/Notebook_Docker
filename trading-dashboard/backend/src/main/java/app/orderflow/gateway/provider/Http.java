package app.orderflow.gateway.provider;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.function.Function;
import java.util.zip.GZIPInputStream;
import tools.jackson.core.JacksonException;

/** Small wrapper around the JDK client. Errors never repeat the URL, because it can hold an API key. */
public final class Http {
    public record Reply(int status, String body) {}

    public static final HttpClient CLIENT = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(8)).build();

    private Http() {}

    public static Reply get(String url, String... headers) {
        HttpResponse<byte[]> res = send(url, headers);
        try (InputStream in = open(res.body())) {
            return new Reply(res.statusCode(), new String(in.readAllBytes(), StandardCharsets.UTF_8));
        } catch (IOException e) {
            throw new ProviderException(ProviderException.Kind.NETWORK, "The provider's answer was damaged on the way");
        }
    }

    /** For lists too large to hold as text: {@code read} gets the unzipped body as a stream. */
    public static <T> T read(String url, Function<InputStream, T> read) {
        HttpResponse<byte[]> res = send(url);
        if (res.statusCode() != 200) throw new ProviderException(ProviderException.Kind.NETWORK, "The provider answered with status " + res.statusCode());
        try (InputStream in = open(res.body())) {
            return read.apply(in);
        } catch (IOException | JacksonException e) {
            throw new ProviderException(ProviderException.Kind.NETWORK, "The provider's answer was damaged on the way");
        }
    }

    private static HttpResponse<byte[]> send(String url, String... headers) {
        HttpRequest.Builder req = HttpRequest.newBuilder(URI.create(url)).timeout(Duration.ofSeconds(25)).GET();
        if (headers.length > 0) req.headers(headers);
        try {
            return CLIENT.send(req.build(), HttpResponse.BodyHandlers.ofByteArray());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new ProviderException(ProviderException.Kind.NETWORK, "Request interrupted");
        } catch (IOException e) {
            throw new ProviderException(ProviderException.Kind.NETWORK, "The provider could not be reached");
        }
    }

    /** Instrument lists arrive gzipped whether or not the client asked for it. */
    private static InputStream open(byte[] body) throws IOException {
        boolean gzip = body.length > 2 && (body[0] & 0xff) == 0x1f && (body[1] & 0xff) == 0x8b;
        InputStream in = new ByteArrayInputStream(body);
        return gzip ? new GZIPInputStream(in) : in;
    }

    public static String enc(String s) {
        return URLEncoder.encode(s, StandardCharsets.UTF_8);
    }
}
