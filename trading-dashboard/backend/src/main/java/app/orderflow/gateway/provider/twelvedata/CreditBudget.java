package app.orderflow.gateway.provider.twelvedata;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayDeque;

/** Keeps requests inside the plan's credits per rolling minute and per UTC day. */
final class CreditBudget {
    private record Spend(long at, int credits) {}

    private final int perMinute;
    private final int perDay;
    private final Clock clock;
    private final ArrayDeque<Spend> minute = new ArrayDeque<>();
    private LocalDate day;
    private int usedToday;

    CreditBudget(int perMinute, int perDay, Clock clock) {
        this.perMinute = perMinute;
        this.perDay = perDay;
        this.clock = clock;
    }

    private void roll() {
        long now = clock.millis();
        while (!minute.isEmpty() && now - minute.peek().at() >= 61_000) minute.poll();
        LocalDate today = clock.instant().atZone(ZoneOffset.UTC).toLocalDate();
        if (!today.equals(day)) {
            day = today;
            usedToday = 0;
        }
    }

    /** How many credits may be spent right now while leaving {@code keepForDay} untouched. */
    synchronized int available(int keepForDay) {
        roll();
        return Math.max(0, Math.min(perMinute - minute.stream().mapToInt(Spend::credits).sum(), perDay - keepForDay - usedToday));
    }

    synchronized boolean dayUsedUp(int keepForDay) {
        roll();
        return perDay - keepForDay - usedToday <= 0;
    }

    synchronized boolean take(int credits, int keepForDay) {
        if (available(keepForDay) < credits) return false;
        minute.add(new Spend(clock.millis(), credits));
        usedToday += credits;
        return true;
    }

    /** The provider says that the minute is full, whatever this counter thinks. */
    synchronized void exhaustMinute() {
        int left = available(0);
        if (left > 0) minute.add(new Spend(clock.millis(), left));
    }

    int perMinute() {
        return perMinute;
    }
}
