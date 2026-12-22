/** SYMBOL|Name|seed price. Seed prices only drive the simulator and are never shown as quotes. */
export const BSE_UNIVERSE: Record<string, string> = {
  BANK: `HDFCBANK|HDFC Bank|1002
ICICIBANK|ICICI Bank|1372
SBIN|State Bank of India|968
AXISBANK|Axis Bank|1268
KOTAKBANK|Kotak Bank|2140
INDUSINDBK|IndusInd Bank|846`,
  IT: `TCS|TCS|3190
INFY|Infosys|1586
HCLTECH|HCL Tech|1642
TECHM|Tech Mahindra|1548
WIPRO|Wipro|258`,
  ENERGY: `RELIANCE|Reliance Industries|1548
NTPC|NTPC|313.6
POWERGRID|Power Grid|268
ONGC|ONGC|241
TATAPOWER|Tata Power|386`,
  AUTO: `MARUTI|Maruti Suzuki|14820
M&M|Mahindra & Mahindra|3560
TMPV|Tata Motors PV|258
BAJAJ-AUTO|Bajaj Auto|9120
EICHERMOT|Eicher Motors|7240`,
  CONSUMER: `HINDUNILVR|Hindustan Unilever|2310
ITC|ITC|402
TITAN|Titan|3890
ASIANPAINT|Asian Paints|2920
NESTLEIND|Nestle India|1236
TRENT|Trent|4120
ETERNAL|Eternal|268`,
  FINANCE: `BAJFINANCE|Bajaj Finance|1012
BAJAJFINSV|Bajaj Finserv|2046
CHOLAFIN|Cholamandalam|1712
SHRIRAMFIN|Shriram Finance|864`,
  INDUSTRIALS: `LT|Larsen & Toubro|4020
BEL|Bharat Electronics|398
HAL|Hindustan Aeronautics|4410
ADANIPORTS|Adani Ports|1498
ULTRACEMCO|UltraTech Cement|11640
TATASTEEL|Tata Steel|172
JSWSTEEL|JSW Steel|1168
HINDALCO|Hindalco|856`,
  HEALTH: `SUNPHARMA|Sun Pharma|1790
CIPLA|Cipla|1514
DRREDDY|Dr Reddy's|1268
APOLLOHOSP|Apollo Hospitals|7185`,
  TELECOM: `BHARTIARTL|Bharti Airtel|2088
INDUSTOWER|Indus Towers|412`,
};

export const US_UNIVERSE: Record<string, string> = {
  "MEGA CAP": `AAPL|Apple|268
MSFT|Microsoft|492
GOOGL|Alphabet|312
AMZN|Amazon|231
META|Meta Platforms|662
TSLA|Tesla|438
NFLX|Netflix|98`,
  SEMIS: `NVDA|NVIDIA|188
AMD|AMD|221
AVGO|Broadcom|356
INTC|Intel|38
QCOM|Qualcomm|174
MU|Micron|246
ARM|Arm Holdings|138
TSM|TSMC ADR|296`,
  SOFTWARE: `CRM|Salesforce|251
ORCL|Oracle|204
ADBE|Adobe|348
NOW|ServiceNow|842
PLTR|Palantir|182
SNOW|Snowflake|224
CRWD|CrowdStrike|512
PANW|Palo Alto|194`,
  FINANCIALS: `JPM|JPMorgan Chase|312
BAC|Bank of America|54
GS|Goldman Sachs|846
MS|Morgan Stanley|176
V|Visa|336
MA|Mastercard|552
COIN|Coinbase|272`,
  HEALTH: `LLY|Eli Lilly|1024
UNH|UnitedHealth|332
JNJ|Johnson & Johnson|206
PFE|Pfizer|26
MRK|Merck|98
ABBV|AbbVie|226`,
  CONSUMER: `WMT|Walmart|114
COST|Costco|892
HD|Home Depot|352
NKE|Nike|66
SBUX|Starbucks|85
MCD|McDonald's|308
KO|Coca-Cola|71
PEP|PepsiCo|148
DIS|Disney|108`,
  ENERGY: `XOM|Exxon Mobil|118
CVX|Chevron|151
COP|ConocoPhillips|92`,
  INDUSTRIALS: `CAT|Caterpillar|588
BA|Boeing|204
GE|GE Aerospace|296
UBER|Uber|84`,
};

export const CRYPTO_UNIVERSE: Record<string, string> = {
  "LAYER 1": `BTC/USD|Bitcoin|91200
ETH/USD|Ethereum|3120
SOL/USD|Solana|136
ADA/USD|Cardano|0.42
AVAX/USD|Avalanche|13.6
DOT/USD|Polkadot|2.12
NEAR/USD|NEAR|1.68
ATOM/USD|Cosmos|2.24
TRX/USD|TRON|0.28`,
  PAYMENTS: `XRP/USD|XRP|2.04
LTC/USD|Litecoin|82
BCH/USD|Bitcoin Cash|562
XLM/USD|Stellar|0.24`,
  DEFI: `LINK/USD|Chainlink|13.8
UNI/USD|Uniswap|5.6
AAVE/USD|Aave|184`,
  MEME: `DOGE/USD|Dogecoin|0.14
SHIB/USD|Shiba Inu|0.0000086`,
  EXCHANGE: `BNB/USD|BNB|892`,
};

/** Every pair has USD on one side so paper P&L can settle in USD without a second rate. */
export const FOREX_UNIVERSE: Record<string, string> = {
  MAJORS: `EUR/USD|Euro|1.1724
GBP/USD|British Pound|1.3376
USD/JPY|Japanese Yen|155.62
USD/CHF|Swiss Franc|0.7956
AUD/USD|Australian Dollar|0.6652
NZD/USD|New Zealand Dollar|0.5804
USD/CAD|Canadian Dollar|1.3768`,
  ASIA: `USD/INR|Indian Rupee|90.42
USD/SGD|Singapore Dollar|1.2912
USD/HKD|Hong Kong Dollar|7.7812
USD/CNH|Offshore Yuan|7.0462
USD/THB|Thai Baht|31.48`,
  EM: `USD/ZAR|South African Rand|16.84
USD/MXN|Mexican Peso|18.02
USD/BRL|Brazilian Real|5.41`,
};

export const COMMODITY_UNIVERSE: Record<string, string> = {
  METALS: `XAU/USD|Gold Spot|4284
XAG/USD|Silver Spot|62.4
XPT/USD|Platinum Spot|1702
XPD/USD|Palladium Spot|1496
HG1|Copper|5.36`,
  ENERGY: `WTI/USD|Crude Oil WTI|58.1
XBR/USD|Brent Crude|61.8
NG/USD|Natural Gas|4.12`,
  AGRI: `C_1|Corn|441
W_1|Wheat|529
S_1|Soybeans|1078
KC1|Coffee|372
SB1|Sugar|14.9
CT1|Cotton|63.8`,
};
