# SIAGA (Jakarta Safety Network)

SIAGA is a real-time commuter safety map and AI-assisted incident reporting prototype for Jakarta. It turns freeform text or voice stories into anonymized, location-aware safety signals that help commuters make better transit decisions.

**Live demo:** https://siaga-474237227695.asia-southeast2.run.app

## Highlights

- Voice reporting with OpenAI Whisper transcription.
- Text reporting with incident classification and anonymized public stories.
- Google Maps severity markers, heatmap, and verified Google Places geocoding.
- Google transit routes with mode-specific colors and reported-risk ranking.
- Public-news scanning through NewsData.io, ANTARA RSS, and GDELT.
- Community verification and de-escalation status.
- SOS contacts, fake-call simulation, and Bystander Intervention 5D guidance.
- Cached heatmap snapshot and default Jakarta safety baseline for prototype resilience.

## Stack

- React 18, Vite, TypeScript, Tailwind CSS, and Lucide React.
- Node.js and Express.
- SQLite using `sql.js` for prototype storage.
- Google Maps JavaScript API, Places API, and Routes API.
- OpenAI Whisper API.

## Local development

Requirements: Node.js 22+ and pnpm 11.

```bash
cp .env.example .env
pnpm install
pnpm dev
```

The web application runs on `http://localhost:5173` and the API on `http://localhost:8787`.

## Environment variables

```env
VITE_GOOGLE_MAPS_API_KEY=
VITE_GOOGLE_MAPS_MAP_ID=
GOOGLE_MAPS_BROWSER_API_KEY=
GOOGLE_MAPS_MAP_ID=
GOOGLE_ROUTES_API_KEY=
GOOGLE_PLACES_API_KEY=
NEWSDATA_API_KEY=
OPENAI_API_KEY=
```

Never commit `.env` or API keys. See [.env.example](.env.example) for the complete configuration template.

## API endpoints

- `GET /api/health`
- `GET /api/reports`
- `POST /api/reports`
- `POST /api/reports/:id/verifications`
- `POST /api/routes`
- `POST /api/news/scan`
- `POST /api/transcriptions`
- `POST /api/seed`

## Deployment

The repository includes a multi-stage Dockerfile for Google Cloud Run. See [CLOUD_RUN.md](CLOUD_RUN.md) for deployment notes.

## Prototype limitation

SQLite is stored on Cloud Run's ephemeral filesystem. Reports can reset when an instance is replaced. Use Cloud SQL, Firestore, or another managed database before treating SIAGA as a persistent production service.
