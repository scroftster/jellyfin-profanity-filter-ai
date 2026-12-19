# Jellyfin Profanity Filter AI Companion

Companion service for the **Jellyfin Profanity Filter** plugin. It exposes a small HTTP API that the Jellyfin plugin can call to classify subtitle cues.

The Jellyfin plugin works on its own using its built-in word matcher. This service is **optional** and runs separately from Jellyfin (same machine, another machine, or a Docker container).

## What it does

- `POST /api/filter` — checks text for profanity and returns detected words/confidence
- `GET /health` — health check
- `GET /api/status` — basic status

The plugin sends:

```json
{
  "text": "the subtitle cue",
  "confidenceThreshold": 0.5,
  "model": "tinyllama"
}
```

The service returns:

```json
{
  "isProfane": true,
  "confidence": 0.95,
  "detectedWords": ["f#ck"],
  "source": "local"
}
```

## Run with Docker (recommended)

```bash
docker run -d \
  --name jellyfin-profanity-filter-ai \
  -p 5000:5000 \
  -e CONFIDENCE_THRESHOLD=0.5 \
  --restart unless-stopped \
  ghcr.io/scroftster/jellyfin-profanity-filter-ai:latest
```

Health check:

```bash
curl http://localhost:5000/health
```

Test the filter:

```bash
curl -X POST http://localhost:5000/api/filter \
  -H "Content-Type: application/json" \
  -d '{"text":"what the f#ck","confidenceThreshold":0.5}'
```

## Docker Compose

```bash
git clone https://github.com/scroftster/jellyfin-profanity-filter-ai.git
cd jellyfin-profanity-filter-ai
docker compose up -d
```

Or use the included `docker-compose.yml` directly.

## Unraid install

### Option A: Template URL (easy)

1. In Unraid, open **Docker**.
2. In the template dropdown area, add this template URL (Community Apps → "Template repositories" / or use "Add Container" with template URL depending on your setup):

   ```text
   https://raw.githubusercontent.com/scroftster/jellyfin-profanity-filter-ai/main/unraid/jellyfin-profanity-filter-ai.xml
   ```

3. Set the port (default `5000`) and optional `API_KEY`.
4. Apply/start the container.

The template file in this repo is: `unraid/jellyfin-profanity-filter-ai.xml`.

### Option B: Manual container

- **Repository:** `ghcr.io/scroftster/jellyfin-profanity-filter-ai:latest`
- **Network:** bridge
- **Port:** `5000` TCP → `5000`
- **Env vars (optional):**
  - `CONFIDENCE_THRESHOLD=0.5`
  - `API_KEY=` (if set, plugin must send it as `X-Api-Key`)
  - `CUSTOM_WORDS=` (comma/newline separated; usually not needed because the plugin sends the user's words)

## Connect Jellyfin plugin to this service

In Jellyfin:

1. Go to **Dashboard → Plugins → Profanity Filter**.
2. Enable **Use the AI companion service**.
3. Set **Base URL** to the service address, for example:
   - same machine: `http://localhost:5000`
   - Unraid/LAN: `http://YOUR-UNRAID-IP:5000`
4. If you set `API_KEY` on the container, enter the same value in **API key**.
5. Save.

The plugin will POST to `http://<base-url>/api/filter`. If the companion is unavailable and "Fall back to local word matching" is enabled in the plugin, filtering still works using the plugin's built-in matcher.

## Environment variables

| Variable | Default | Description |
|---|---:|---|
| `PORT` | `5000` | Listen port |
| `CONFIDENCE_THRESHOLD` | `0.5` | Default threshold when request omits it |
| `API_KEY` | *(empty)* | Optional shared secret; expected in `X-Api-Key` header |
| `CUSTOM_WORDS` | *(empty)* | Optional fallback word list (comma/newline separated) |

## Local development

```bash
npm install
npm run build
npm start
```

## Notes

This companion currently uses a fast local word/pattern matcher (including obfuscations and God-damn variants) and is designed as the API endpoint the Jellyfin plugin already supports. It can be extended later to run Whisper/LLM inference behind the same `/api/filter` contract.
