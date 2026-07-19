# SIAGA on Google Cloud Run

SIAGA runs as one Cloud Run container. Express serves both the API and the
compiled React application on the port supplied by Cloud Run.

## Runtime configuration

Configure these values in Cloud Run or Secret Manager:

- `GOOGLE_MAPS_BROWSER_API_KEY`: browser-restricted Maps JavaScript API key.
- `GOOGLE_ROUTES_API_KEY`: server-side Routes API key.
- `NEWSDATA_API_KEY`: NewsData.io key.
- `OPENAI_API_KEY`: Whisper key, configured through Secret Manager.
- `GOOGLE_MAPS_MAP_ID`: optional Google Maps map ID.

Do not upload the local `.env` file. OpenAI key configuration is intentionally
available only through the backend environment or Secret Manager.

## Prototype storage limitation

Cloud Run's writable filesystem is ephemeral. The current SQLite database is
therefore suitable only for a public prototype: reports can reset when the
instance is replaced or scales down. Use Cloud SQL or Firestore before treating
SIAGA as a persistent production service.

## Recommended deployment shape

- Region: `asia-southeast2` (Jakarta).
- Public access enabled.
- Minimum instances: `1` to reduce cold starts for the public prototype.
- Maximum instances: `1` while SQLite remains in use.
- Memory: `1Gi`.
- Request timeout: `300s` for external API operations.
