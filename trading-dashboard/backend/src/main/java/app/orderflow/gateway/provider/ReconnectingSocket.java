package app.orderflow.gateway.provider;

import java.io.ByteArrayOutputStream;
import java.net.URI;
import java.net.http.WebSocket;
import java.nio.ByteBuffer;
import java.nio.channels.Channels;
import java.time.Duration;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.CompletionStage;
import java.util.concurrent.ThreadLocalRandom;
import java.util.concurrent.TimeUnit;
import java.util.function.Consumer;
import java.util.function.Supplier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

/** A provider WebSocket that reconnects with backoff and notices when a connection has gone silent. */
public final class ReconnectingSocket {
    private static final Logger log = LoggerFactory.getLogger(ReconnectingSocket.class);

    public interface Events {
        void opened(Consumer<String> send);

        default void text(String message) {}

        default void binary(ByteBuffer message) {}

        void closed();
    }

    private final String name;
    private final Supplier<URI> uri;
    private final Events events;
    private final Duration silence;
    private final String heartbeat;
    private volatile boolean stopped;

    /** @param uri returns null while credentials are missing, which pauses reconnecting */
    public ReconnectingSocket(String name, Supplier<URI> uri, Duration silence, String heartbeat, Events events) {
        this.name = name;
        this.uri = uri;
        this.silence = silence;
        this.heartbeat = heartbeat;
        this.events = events;
        Thread.ofVirtual().name(name).start(this::run);
    }

    public void stop() {
        stopped = true;
    }

    private void run() {
        int attempt = 0;
        while (!stopped) {
            URI target = uri.get();
            if (target != null) {
                Link link = new Link();
                try {
                    WebSocket ws = Http.CLIENT.newWebSocketBuilder().connectTimeout(Duration.ofSeconds(10)).buildAsync(target, link).get(15, TimeUnit.SECONDS);
                    log.info("{} connected", name);
                    attempt = 0;
                    events.opened(m -> link.send(ws, m));
                    watch(ws, link);
                } catch (InterruptedException e) {
                    return;
                } catch (Exception e) {
                    // The exception text can include the URL, which holds a key.
                    log.warn("{} failed: {}", name, e.getClass().getSimpleName());
                }
                events.closed();
            }
            long base = Math.min(60_000, 1000L << Math.min(attempt++, 6));
            try {
                Thread.sleep((long) (base * (0.7 + ThreadLocalRandom.current().nextDouble() * 0.6)));
            } catch (InterruptedException e) {
                return;
            }
        }
    }

    private void watch(WebSocket ws, Link link) throws InterruptedException {
        long beat = System.nanoTime();
        while (!stopped && !link.done.isDone()) {
            Thread.sleep(500);
            long now = System.nanoTime();
            if (now - link.heard > silence.toNanos()) {
                log.warn("{} went silent, reconnecting", name);
                break;
            }
            if (heartbeat != null && now - beat > 10_000_000_000L) {
                beat = now;
                link.send(ws, heartbeat);
            }
        }
        ws.abort();
    }

    private final class Link implements WebSocket.Listener {
        final CompletableFuture<Void> done = new CompletableFuture<>();
        volatile long heard = System.nanoTime();
        private final StringBuilder chars = new StringBuilder();
        private final ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        private CompletableFuture<?> sending = CompletableFuture.completedFuture(null);

        /** The JDK socket allows one outstanding send, so sends are chained. */
        synchronized void send(WebSocket ws, String message) {
            sending = sending.exceptionally(e -> null).thenCompose(x -> ws.sendText(message, true));
        }

        @Override
        public CompletionStage<?> onText(WebSocket ws, CharSequence data, boolean last) {
            heard = System.nanoTime();
            chars.append(data);
            if (last) {
                String m = chars.toString();
                chars.setLength(0);
                deliver(() -> events.text(m));
            }
            ws.request(1);
            return null;
        }

        @Override
        public CompletionStage<?> onBinary(WebSocket ws, ByteBuffer data, boolean last) {
            heard = System.nanoTime();
            try {
                Channels.newChannel(bytes).write(data);
            } catch (java.io.IOException e) {
                throw new IllegalStateException(e);
            }
            if (last) {
                ByteBuffer m = ByteBuffer.wrap(bytes.toByteArray());
                bytes.reset();
                deliver(() -> events.binary(m));
            }
            ws.request(1);
            return null;
        }

        private void deliver(Runnable r) {
            try {
                r.run();
            } catch (RuntimeException e) {
                log.warn("{} sent a message that could not be read: {}", name, e.toString());
            }
        }

        @Override
        public CompletionStage<?> onClose(WebSocket ws, int code, String reason) {
            log.info("{} closed with code {}", name, code);
            done.complete(null);
            return null;
        }

        @Override
        public void onError(WebSocket ws, Throwable error) {
            done.complete(null);
        }
    }
}
