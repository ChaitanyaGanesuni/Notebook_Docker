package app.orderflow.gateway.provider.kite;

import static org.assertj.core.api.Assertions.assertThat;

import app.orderflow.gateway.config.GatewayProperties;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.FileTime;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class KiteCredentialsTest {
    @Test
    void picksUpANewDailyTokenWithoutARestart(@TempDir Path dir) throws Exception {
        Path file = dir.resolve("token");
        KiteCredentials c = new KiteCredentials(new GatewayProperties.Kite("key", "", file.toString(), "", "", 3));
        assertThat(c.problem()).contains("missing");
        Files.writeString(file, "monday\n");
        assertThat(c.problem()).isNull();
        assertThat(c.token()).isEqualTo("monday");
        c.refuse("monday");
        assertThat(c.problem()).contains("expired");
        Files.writeString(file, "tuesday");
        Files.setLastModifiedTime(file, FileTime.fromMillis(System.currentTimeMillis() + 5000));
        assertThat(c.problem()).isNull();
    }
}
