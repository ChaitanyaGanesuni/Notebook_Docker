package app.orderflow.gateway.config;

import app.orderflow.gateway.api.StreamHandler;
import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;

@Configuration
@EnableWebSocket
class WebConfig implements WebMvcConfigurer, WebSocketConfigurer {
    private final GatewayProperties props;
    private final StreamHandler stream;
    private final String staticDir;

    WebConfig(GatewayProperties props, StreamHandler stream, @Value("${spring.web.resources.static-locations}") String staticDir) {
        this.props = props;
        this.stream = stream;
        this.staticDir = staticDir;
    }

    private String[] origins() {
        return props.allowedOrigins().toArray(String[]::new);
    }

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        registry.addMapping("/api/**").allowedOrigins(origins()).allowedMethods("GET").maxAge(3600);
    }

    @Override
    public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
        registry.addHandler(stream, "/ws/v1/stream").setAllowedOrigins(origins());
    }

    @Override
    public void addViewControllers(ViewControllerRegistry registry) {
        registry.addViewController("/").setViewName("forward:/index.html");
    }

    /** Built assets have content hashes in their names, so browsers can keep them. */
    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/_next/static/**").addResourceLocations(staticDir + "_next/static/").setCacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePublic().immutable());
    }
}
