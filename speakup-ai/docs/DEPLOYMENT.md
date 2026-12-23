# Running your own server

## On your computer or a small server, with Docker

```bash
npm run setup                      # needs Node.js once, to write .env
# add at least one AI key to .env
docker compose up -d --build
docker compose logs -f app         # lists the providers it found
```

Open `http://localhost:4000`. Plan for 2 GB of memory with the built-in Whisper and voice, or 512 MB with `LOCAL_STT=false` and `LOCAL_TTS=false`. The first start downloads about 170 MB of speech models.

To update: `git pull && docker compose up -d --build`. Database changes are applied when the server starts.

## HTTPS

Browsers allow the microphone only on `https://` pages and on `localhost`. The Android app also works with plain `http://` on your own network, but use HTTPS whenever traffic leaves it.

- **Own domain:** point it at your server, open ports 80 and 443, set `DOMAIN=speakup.example.com` and `TRUST_PROXY=1` in `.env`, then run `docker compose --profile https up -d --build`. Caddy gets the certificate.
- **No domain:** a private tunnel such as `tailscale serve 4000` gives your own devices an HTTPS address without opening ports.

## Without Docker

Install Node.js 22, ffmpeg and PostgreSQL, set `DATABASE_URL` in `.env`, then:

```bash
npm ci && npm run setup && npm run build:web && npm run build:api
NODE_ENV=production npm start -w @speakup/api
```

Keep it running with systemd or a similar service.

## Several learners

Set `AUTH_MODE=accounts`. Each person registers with email and password. Anyone who can reach the server can register and use your AI keys, so keep it on a private network or add your own restriction in front.

## Backups

```bash
docker compose exec db pg_dump -U speakup speakup | gzip > speakup-$(date +%F).sql.gz
gunzip -c speakup-2026-01-31.sql.gz | docker compose exec -T db psql -U speakup speakup      # into an empty database
```

Recordings, if you keep them, are in the `data` volume. Keep a copy of `.env` somewhere safe.

## Checklist before opening it to the internet

- [ ] HTTPS works, and `TRUST_PROXY` matches the number of proxies
- [ ] `PERSONAL_ACCESS_CODE` is long, and `JWT_SECRET` came from `npm run setup`
- [ ] PostgreSQL is not reachable from outside (`docker-compose.yml` binds it to this computer only)
- [ ] Spending limits are set in the console of every paid AI service
- [ ] A backup has been restored once as a test
