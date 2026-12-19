# KumoMTA Outbound Mail Transfer Agent

`email-sync-service` routes all outbound emails through KumoMTA's HTTP Injection API (`/api/inject/v1`) while keeping Gmail/Outlook OAuth inbox synchronization and CRM sequences intact.

## Endpoints (Internal Docker Network)
- **HTTP Injection API:** `http://kumomta:8000/api/inject/v1`
- **Liveness Check:** `http://kumomta:8000/api/check-liveness/v1`
- **SMTP Submission (optional):** `kumomta:2525`

## Environment Variables (`email-sync-service`)
- `KUMOMTA_URL`: Base URL of the KumoMTA HTTP listener (default `http://localhost:8000`, Docker `http://kumomta:8000`)
- `KUMOMTA_API_KEY`: Optional bearer token if HTTP auth is enabled
- `KUMOMTA_FROM_EMAIL`: Fallback sender email if no connected account is specified
- `KUMOMTA_FROM_NAME`: Fallback sender display name (default `CRM`)

## DKIM Signing (Production)
Mount your domain's private key at `/opt/kumomta/etc/dkim/<domain>/default.key` inside the `kumomta` container (or override the selector with `KUMOMTA_DKIM_SELECTOR`). `init.lua` will automatically DKIM-sign outbound messages when the key file is present.
