package app.orderflow.gateway.provider.kite;

import java.nio.ByteBuffer;
import java.util.ArrayList;
import java.util.List;

/**
 * Decoder for Kite's binary ticks.
 *
 * <p>A message holds a packet count, then each packet with its length. All numbers are big-endian. Packet lengths: 8
 * (price only), 28 or 32 (index), 44 (quote), 184 (full, with open interest and depth).
 *
 * @param volume day volume, or -1 when the packet has none
 * @param close previous close, or 0 when the packet has none
 * @param openInterest 0 when the packet has none
 */
public record KitePacket(long token, double ltp, double volume, double close, double openInterest) {

    private static final int CDS = 3;
    private static final int BCD = 6;
    private static final int INDICES = 9;
    private static final int NCO = 12;

    public static List<KitePacket> decode(ByteBuffer message) {
        List<KitePacket> out = new ArrayList<>();
        // A single byte is the server's heartbeat.
        if (message.remaining() < 4) return out;
        int count = message.getShort() & 0xffff;
        for (int i = 0; i < count && message.remaining() >= 2; i++) {
            int length = message.getShort() & 0xffff;
            if (message.remaining() < length) break;
            KitePacket p = one(message.slice(message.position(), length));
            message.position(message.position() + length);
            if (p != null) out.add(p);
        }
        return out;
    }

    private static KitePacket one(ByteBuffer b) {
        int n = b.remaining();
        if (n < 8) return null;
        long token = b.getInt(0) & 0xffffffffL;
        int segment = (int) (token & 0xff);
        double divisor = segment == CDS ? 1e7 : segment == BCD || segment == NCO ? 1e4 : 100;
        double ltp = u32(b, 4) / divisor;
        if (n == 8) return new KitePacket(token, ltp, -1, 0, 0);
        if (n == 28 || n == 32) return new KitePacket(token, ltp, segment == INDICES ? 0 : -1, u32(b, 20) / divisor, 0);
        if (n < 44) return null;
        return new KitePacket(token, ltp, u32(b, 16), u32(b, 40) / divisor, n >= 184 ? u32(b, 48) : 0);
    }

    private static double u32(ByteBuffer b, int at) {
        return b.getInt(at) & 0xffffffffL;
    }
}
