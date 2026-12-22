package app.orderflow.gateway.provider.kite;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.ByteBuffer;
import java.util.List;
import org.junit.jupiter.api.Test;

class KitePacketTest {
    /** Offsets follow Kite's documented quote and full packets. */
    static ByteBuffer packet(int size, int token, int ltp, int volume, int close, int oi) {
        ByteBuffer b = ByteBuffer.allocate(size);
        b.putInt(0, token).putInt(4, ltp);
        if (size == 28 || size == 32) b.putInt(20, close);
        if (size >= 44) b.putInt(16, volume).putInt(40, close);
        if (size >= 184) b.putInt(48, oi);
        return b;
    }

    static ByteBuffer message(ByteBuffer... packets) {
        int size = 2;
        for (ByteBuffer p : packets) size += 2 + p.capacity();
        ByteBuffer m = ByteBuffer.allocate(size).putShort((short) packets.length);
        for (ByteBuffer p : packets) m.putShort((short) p.capacity()).put(p.rewind());
        return m.flip();
    }

    @Test
    void readsEveryPacketSizeInOneMessage() {
        int nse = 256 * 1000 + 1;
        int nfo = 256 * 1000 + 2;
        int index = 256 * 1000 + 9;
        List<KitePacket> p = KitePacket.decode(message(packet(44, nse, 21655, 1_360_000, 19280, 0), packet(184, nfo, 21700, 9_000, 19300, 4_536_000), packet(32, index, 2576600, 0, 2571945, 0), packet(8, nse, 21660, 0, 0, 0)));
        assertThat(p).containsExactly(new KitePacket(nse, 216.55, 1_360_000, 192.80, 0), new KitePacket(nfo, 217.00, 9_000, 193.00, 4_536_000), new KitePacket(index, 25766.00, 0, 25719.45, 0), new KitePacket(nse, 216.60, -1, 0, 0));
    }

    @Test
    void usesTheCurrencyDivisorAndUnsignedNumbers() {
        assertThat(KitePacket.decode(message(packet(8, 256 + 3, 904_212_500, 0, 0, 0))).getFirst().ltp()).isEqualTo(90.42125);
        assertThat(KitePacket.decode(message(packet(44, 257, 100, 0xF0000000, 100, 0))).getFirst().volume()).isEqualTo(4026531840.0);
    }

    @Test
    void ignoresHeartbeatsAndCutOffMessages() {
        assertThat(KitePacket.decode(ByteBuffer.wrap(new byte[] {0}))).isEmpty();
        ByteBuffer cut = message(packet(44, 257, 100, 5, 100, 0), packet(44, 513, 100, 5, 100, 0));
        cut.limit(cut.limit() - 10);
        assertThat(KitePacket.decode(cut)).hasSize(1);
    }

    @Test
    void readsQuotedCsvCells() {
        assertThat(KiteClient.csv("1,\"A, B \"\"C\"\"\",,x")).containsExactly("1", "A, B \"C\"", "", "x");
    }
}
