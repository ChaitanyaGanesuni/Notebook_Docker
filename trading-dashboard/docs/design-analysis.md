# Reference video analysis

The reference is a 72-second phone recording of a laptop showing an order-flow terminal. Frames were straightened and joined into one flat image, and positions were measured from it. Screen size is estimated at 1512 × 832.

## Structure

| Area | Measured | Notes |
|---|---|---|
| Icon rail | 68 px wide | Expand control, primary icons, status, theme switch and avatar at the bottom |
| Header | 40 px high | Search field with a keyboard hint |
| Flow chart | about 450 px, from gauge to spine | Green and red gauge, percent axis, sector list, paths, blue levels |
| Spine | 79 px | One bar per instrument, solid blocks at each end for the picks |
| Ranked cards | four columns | Ranks 13–20, 8–12, 4–7 and 1–3, growing towards the right |
| Top picks | 378 px | One large card and two smaller ones per side |

The upper half is bullish and the lower half bearish. A white line leaves the spine at zero, bends to the middle of the cards and ends at the top picks. The counts along it read 212, 40 and 6.

## Look

- **Colour.** Near-black blue background, green and red as the only large colours, blue for price levels, amber for the invalidation level, white for structure.
- **Type.** A condensed bold face for tickers, a monospaced face for every number, a plain sans for labels. Barlow Condensed, JetBrains Mono and Inter are used here.
- **Cards.** Name plate over a volume profile, buyers from the left, sellers from the right, a highlighted order block, corner brackets on ranks 1–3.

## Motion

1. A scan line crosses the chart and draws the paths while the counters run up.
2. The spine fills, then the picks light up at both ends.
3. Links travel from the spine to the cards, and cards appear column by column.
4. The large cards sharpen from a blur and their percentages count up.

Hovering over a card traces its path, dims the others and opens a detail popup. Small dots keep moving along the links. The dashboard respects the system's reduced-motion setting.

## Deliberate differences

| Reference | Here | Why |
|---|---|---|
| Product name and logo | Own mark | They belong to someone else |
| Company logos | Letter tiles | The same reason. The reference does this for a stock without a logo |
| Two chat icons in the rail | Signals and Paper trading | The brief asks for both and has no chat |
| Empty header space | Index tape, market tabs, data badge, clock | The brief asks for several markets and visible data status |
| Order-block levels | Own rules | The reference does not show how it finds them |
