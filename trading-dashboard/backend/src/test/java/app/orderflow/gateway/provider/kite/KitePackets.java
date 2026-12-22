package app.orderflow.gateway.provider.kite;

import java.nio.ByteBuffer;

/** Lets tests outside this package build a tick. */
public final class KitePackets {
    private KitePackets() {}

    public static ByteBuffer quote(long token, int paise, int volume) {
        return KitePacketTest.message(KitePacketTest.packet(44, (int) token, paise, volume, 10000, 0));
    }
}
