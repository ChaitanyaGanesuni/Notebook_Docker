# Deployment

The desktop app needs no server. This page is for running VoiceFlow Cloud and for giving the Windows app to other people.

## VoiceFlow Cloud with Docker

You need a machine with Docker and a domain name that points to it.

1. Copy the settings: `cp .env.example .env`. Then set at least these:

   | Setting | Value |
   | --- | --- |
   | `VOICEFLOW_SECRET_KEY` | A random value: `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `POSTGRES_PASSWORD` | Add this line yourself. Use letters and digits only |
   | `VOICEFLOW_TRUST_PROXY` | `true`, because the proxy in step 3 is yours |
   | `VOICEFLOW_STT_PROVIDER`, `_BASE_URL`, `_API_KEY`, `_MODEL` | The speech service for signed-in users |
   | `VOICEFLOW_LLM_PROVIDER`, `_BASE_URL`, `_API_KEY`, `_MODEL` | The AI service for signed-in users |

2. Start it: `docker compose -f services/compose.yaml --env-file .env up -d --build`. The tables are created on the first start and updated on later ones.
3. Put HTTPS in front. With [Caddy](https://caddyserver.com/docs/install) this is the whole `Caddyfile`:

   ```
   voice.example.com {
       request_body { max_size 110MB }
       reverse_proxy 127.0.0.1:8000
   }
   ```

4. Open `https://voice.example.com/api/v1/health`. It should answer `"status": "ok"`. The dashboard is at `https://voice.example.com`.
5. In the desktop app, enter `https://voice.example.com` under **Settings → Account**. The app refuses plain `http://` addresses except on the same computer.

Without Docker, follow *Run VoiceFlow Cloud* in the [README](../README.md) with `VOICEFLOW_ENV=production` and a PostgreSQL address.

### Looking after it

| Task | Command, in the `services` folder |
| --- | --- |
| Update the tables after an upgrade | `uv run voiceflow-admin migrate` |
| List accounts and plans | `uv run voiceflow-admin accounts` |
| Change a plan, for example after an invoice was paid | `uv run voiceflow-admin set-plan person@example.com pro` |
| Give someone who forgot their password a new one | `uv run voiceflow-admin reset-password person@example.com` |
| Delete expired data now, which also happens daily | `uv run voiceflow-admin cleanup` |

With Docker, start each command with `docker compose -f services/compose.yaml exec api .venv/bin/python -m voiceflow_api.cli` in place of `uv run voiceflow-admin`, from the `voiceflow-ai` folder.

- **Backups.** Back up the PostgreSQL database. It holds accounts, documents, synced transcripts and usage. It holds no audio, because recordings are deleted after transcription.
- **Run one process.** The limits on requests are counted in memory, so several processes would each allow the full number.
- **Closing registration.** Set `VOICEFLOW_REGISTRATION_OPEN=false` once your people have accounts.

### Payments

No payment provider is connected. The upgrade buttons say so, and a plan changes only through `set-plan`. To take payments, implement `PaymentProvider` in `services/voiceflow_api/payments.py`. Plans change only when the provider's signed webhook arrives, never because a browser came back from a payment page.

## The Windows app

`pnpm build` on Windows, or the *VoiceFlow AI* workflow on GitHub, makes `VoiceFlow AI_<version>_x64-setup.exe`. It installs for one user without administrator rights and downloads Microsoft's WebView2 only if it is missing. Windows 11 already has it.

### Sign the Windows app

Windows warns about unsigned installers from people it does not know. You need a code-signing certificate, for example [Azure Artifact Signing](https://learn.microsoft.com/azure/trusted-signing/) or one from a certificate authority. Then follow [Tauri's guide to signing on Windows](https://v2.tauri.app/distribute/sign/windows/). Keep the certificate in your build system's secret store, never in this repository.

### A new version

1. Change the version in `apps/desktop/src-tauri/tauri.conf.json` and in `Cargo.toml`.
2. Build, install it over the old one, and start it. The local database is updated on the first start.

There is no automatic update yet. People install a new version over the old one and keep their data.

### Where it keeps data

| What | Where |
| --- | --- |
| Settings, history, documents | `%LOCALAPPDATA%\ai.voiceflow.desktop` |
| API keys and the cloud session | Windows Credential Manager, as *VoiceFlow AI* |

Set `VOICEFLOW_DATA_DIR` to use another folder.

## macOS

The app is prepared for macOS but has no macOS build. Text insertion is written behind the traits in `crates/vf-platform/src/lib.rs`, so a macOS version needs an implementation of `Windows`, `Clipboard` and `Keyboard` using the Accessibility API, the permission texts for the microphone and accessibility, and notarization by Apple.
