# Order-flow trading dashboard

A personal trading dashboard that opens straight to the board. There is no login, account or sign-up.

![Board](docs/screenshots/board.webp)

The dashboard is a static Next.js site. An optional Spring Boot gateway supplies market data and keeps the provider keys away from the browser. Without a gateway or keys, the board runs a **simulated** session and labels it as such everywhere.

## Run it

**Simulated data, no backend** (Node 20.9 or newer):

```bash
cd frontend
npm install
NEXT_PUBLIC_GATEWAY_URL=off npm run dev      # http://localhost:3000
```

**Dashboard and gateway together, in one container:**

```bash
cp .env.example .env                         # add keys if you have them
docker compose up --build                    # http://localhost:8080
```

**Both parts in development** (also needs Java 21 and Maven):

```bash
cd backend && mvn spring-boot:run            # http://localhost:8080
cd frontend && npm install && npm run dev    # http://localhost:3000
```

## Connect market data

Put keys in `.env`, which git ignores. Only the gateway reads them.

| Markets | Provider | Settings |
|---|---|---|
| NSE, BSE, Indian indices | Upstox (free) | `UPSTOX_TOKEN` |
| NSE, BSE, Indian indices | Zerodha Kite Connect (paid) | `KITE_API_KEY` and a daily access token |
| US stocks, crypto, forex, metals and oil, global indices | Twelve Data | `TWELVE_DATA_API_KEY` and your plan's limits |

**Upstox.** You need an Upstox account. Open [Developer Apps → Analytics](https://account.upstox.com/developer/apps#analytics), choose **Generate Token**, confirm, and copy the token into `.env` as `UPSTOX_TOKEN=...`. It is free, cannot place orders and lasts a year. Then restart the gateway.

- The board shows the latest session from 5-minute bars. During market hours prices refresh every 10 seconds.
- Charts go back about 3 months for hourly bars, 16 months for daily and 4 years for weekly.
- After 15:30 the last price becomes the closing auction's price. That auction ends at about 15:40.
- Upstox allows its data for your own use only. Showing it to anyone else, even for free, breaks [its rules](https://upstox.com/developer/api-documentation/api-usage-policy/), so never put it on a public site.

If both Kite and Upstox are set, Kite is used.

**Kite Connect.** Create an app at [developers.kite.trade](https://developers.kite.trade) and set `KITE_API_KEY`. For Docker Compose, create the token like this each trading day, because Kite ends every token in the morning:

```bash
./scripts/kite-token.sh
```

The script asks for the request token and API secret, writes `secrets/kite_access_token` and forgets the secret. A running gateway picks the new token up within seconds. If your user id is not 1000, set `DASHBOARD_UID` to the output of `id -u` so that the container can read the file. Outside Docker, set `KITE_ACCESS_TOKEN_FILE` to the file's full path.

**Twelve Data.** Set `TWELVE_DATA_API_KEY`, then match the two credit limits to your plan. One price costs one credit. On the free plan (8 a minute, 800 a day) the 52 US stocks take about 9 minutes to load, then refresh in turn while you are watching. A quarter of the credits each minute is kept for opening charts. The daily limit lasts about two hours of watching. Set `TWELVE_DATA_STREAMING=true` only if your plan includes WebSocket prices.

| Badge | Meaning |
|---|---|
| LIVE | The provider's stream is connected |
| DELAYED | Real prices, polled within the plan limit, or the stream is reconnecting |
| SIMULATED | Generated on your device. No price is real |
| UNAVAILABLE | No source answered, so no prices are shown |

Turn off **Settings → Use a simulated session when no feed is available** to get UNAVAILABLE instead of SIMULATED.

**What has been checked**

- Twelve Data prices, quotes and chart history were tested against the real service with its public demo key, which covers a few symbols such as AAPL, BTC/USD and EUR/USD. Every other symbol was checked against its published lists. Its price stream has not been tried.
- The Upstox adapter was checked against Upstox's documentation and a stub server, not with a real token. Every NSE and BSE symbol was found in its public instrument files on 24 December 2026.
- The Kite adapter was checked against Kite's documentation and a stub server, not a real account.
- Your plan decides which symbols you get. Any that a provider refuses are left out and logged.

On Twelve Data's free plan FTSE 100, DAX and Nikkei 225 are left out. It has no US index levels at all, so the header shows the funds that track them (SPY, QQQ and DIA), labelled as ETFs. Twelve Data has no natural gas or farm products either, so commodities are five metals and two kinds of oil.

## Put it online

- **Demo with simulated data, on Vercel.** Import the repository and set the root directory to `trading-dashboard/frontend`. `vercel.json` holds the rest, so leave the build settings alone. Or run `npx vercel --prod` in that folder.
- **Demo on any other static host.** Build with `NEXT_PUBLIC_GATEWAY_URL=off npm run build` and upload `frontend/out`. On Netlify or Cloudflare Pages set the root to `trading-dashboard/frontend`, the build command to `npm run build`, the output folder to `out`, and add that variable.
- **With market data.** Run the container on a server. It listens on `127.0.0.1` only. Reach it through a VPN such as Tailscale or WireGuard, or a tunnel or reverse proxy that limits who can connect.
- **Site and gateway on different addresses.** Build the site with `NEXT_PUBLIC_GATEWAY_URL=https://your-gateway` and set `ALLOWED_ORIGINS` to the site's address.

**Do not put a gateway with live keys on the open internet.** The dashboard has no login, so anyone with the address would see the data and use up your credits. Kite Connect, Upstox and exchange data are also for your own use, not for republishing.

## What is in it

- **Board.** Every instrument's path through the session, a signal-ranked spine, the 20 strongest on each side and the top three of each as large cards. Hover to trace one, click to open it.
- **Instrument view.** Candles from 1 minute to 1 week, volume, EMA 9/21/50, VWAP, RSI, MACD, signal levels and an order ticket.
- **Overview, watchlist, signals.** Market hours, indices, gainers and losers, sectors, search (Ctrl K) and a sortable table of every reading.
- **Paper trading.** Market, limit and stop orders with stop loss and target, always reviewed before they are placed. Starts with ₹10,00,000 and $10,000 of practice money.
- **Layouts for desktop, tablet and phone,** in dark and light.

Settings, watchlist and paper trades stay in this browser's `localStorage`. No key, token or password is ever stored there.

## How signals are made

Each instrument gets a score from −1 to 1: 40% net volume delta, 25% open-interest change, 20% distance from VWAP and 15% strength against the market. Without open interest its share goes to the other three. The board ranks by that score, so a stock that is down on the day can rank as bullish. On the chart, the left axis is percent change and each path eases into its rank at the spine, as in the reference.

Volume delta is estimated from price bars, because no provider here sends trade direction. Signals are arithmetic on past prices, not advice.

## Real orders

Not included. The gateway has no order, margin or portfolio calls. Adding them would need Zerodha's own authorization flow, a private deployment and explicit confirmation of each order.

## Known limits

- Market hours are checked, exchange holidays are not.
- For US stocks, crypto, forex and commodities, change is measured from the last 5-minute bar of the previous day. For US stocks it can differ from the official figure by a few hundredths of a percent.
- Paper fills ignore charges and slippage. The simulated session starts again on every page load.
- Company logos are replaced with letter tiles, and the app has its own mark.

## Tests

```bash
cd frontend && npm run typecheck && npm run lint && npm test
cd backend && mvn test
```

To try the live path without keys, run the gateway against the stub providers. **Its prices are made up even though the badge says LIVE:**

```bash
cd backend && mvn spring-boot:test-run -Dspring-boot.run.main-class=app.orderflow.stub.StubbedGateway
```

Put `STUB_NSE=upstox` in front of `mvn` to use the stub Upstox for NSE and BSE instead of the stub Kite.

## Layout

```
frontend/src/lib/analytics    signals, structure and indicators
frontend/src/lib/sim          simulated session
frontend/src/lib/universe     instrument lists (run `npm run sync:universe` after editing)
frontend/src/components       board, panels, instrument view
backend/.../provider          MarketDataProvider interface, Upstox, Kite and Twelve Data adapters
docs/design-analysis.md       what was measured from the reference video
```
