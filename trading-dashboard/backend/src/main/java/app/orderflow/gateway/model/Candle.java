package app.orderflow.gateway.model;

import com.fasterxml.jackson.annotation.JsonFormat;
import com.fasterxml.jackson.annotation.JsonPropertyOrder;

/** One bar, sent as a compact array. {@code t} is the bar's opening time in epoch seconds. */
@JsonFormat(shape = JsonFormat.Shape.ARRAY)
@JsonPropertyOrder({"t", "o", "h", "l", "c", "v"})
public record Candle(long t, double o, double h, double l, double c, double v) {
    public Candle with(double price, double addedVolume) {
        return new Candle(t, o, Math.max(h, price), Math.min(l, price), price, v + addedVolume);
    }
}
