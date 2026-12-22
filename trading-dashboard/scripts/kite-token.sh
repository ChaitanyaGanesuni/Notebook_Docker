#!/usr/bin/env bash
# Exchange a Kite Connect request token for today's access token.
# The API secret is typed in, used once and never stored.
set -euo pipefail
umask 077

here="$(cd "$(dirname "$0")/.." && pwd)"
out="${KITE_ACCESS_TOKEN_OUT:-$here/secrets/kite_access_token}"
base="${KITE_BASE_URL:-https://api.kite.trade}"

key="${KITE_API_KEY:-}"
if [[ -z "$key" && -f "$here/.env" ]]; then key="$(sed -n 's/^KITE_API_KEY=//p' "$here/.env" | tail -1 | tr -d '\r" ')"; fi
[[ -n "$key" ]] || { echo "Set KITE_API_KEY in $here/.env first." >&2; exit 1; }

echo "1. Open this address and log in to Zerodha:"
echo "   https://kite.zerodha.com/connect/login?v=3&api_key=$key"
echo "2. After login the browser goes to your app's redirect URL. Copy the request_token value from its address."
echo
read -rp "request_token: " request
read -rsp "API secret (hidden): " secret
echo

sum="$(printf '%s%s%s' "$key" "$request" "$secret" | sha256sum | cut -d' ' -f1)"
unset secret
# The body goes through standard input so that nothing appears in the process list.
reply="$(printf 'api_key=%s&request_token=%s&checksum=%s' "$key" "$request" "$sum" | curl -sS -X POST -H 'X-Kite-Version: 3' --data @- "$base/session/token")"
token="$(printf '%s' "$reply" | sed -n 's/.*"access_token" *: *"\([^"]*\)".*/\1/p')"
if [[ -z "$token" ]]; then
  echo "Kite refused the request: $(printf '%s' "$reply" | sed -n 's/.*"message" *: *"\([^"]*\)".*/\1/p')" >&2
  exit 1
fi

mkdir -p "$(dirname "$out")"
printf '%s' "$token" > "$out.new"
mv "$out.new" "$out"
echo "Saved to $out. A running gateway picks it up within a few seconds."
