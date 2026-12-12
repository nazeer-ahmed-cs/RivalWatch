# RivalWatch

RivalWatch helps restaurant owners track 3–5 local competitors' menus, Rs. price shifts, and combo deals, turning daily menu diffs into a plain-English action digest.

## Features

- **Setup & Competitor Discovery**: Configure your restaurant name, city, and up to 5 competitor menu URLs, or search by cuisine and neighborhood with **Find competitors**.
- **Check Now & Snapshot Diffing**: Scrapes each competitor page, stores one daily snapshot per competitor (`data/rivalwatch.json`), and diffs against the previous day's snapshot to detect `price_decrease`, `price_increase`, `new_item`, `removed_item`, and `new_deal` events.
- **Plain-English AI Digest**: Summarizes detected changes under 150 words with one practical suggested action per important shift.
- **Resilient Scraping**: If one competitor URL fails to scrape, its card displays a clear error message while the remaining competitors still complete.
- **5-Day Demo Mode**: Toggle Demo Mode at any time to inspect 5 days of seeded sample history for 3 competitors without touching your live setup.

## How I use Olostep

All Olostep requests run exclusively on the Node/Express backend using `Authorization: Bearer <OLOSTEP_API_KEY>` so the API key never reaches the browser.

1. **`POST https://api.olostep.com/v1/scrapes` (Menu & Deals Extraction)**
   - **Why**: Restaurant menu and promo pages often rely on dynamic rendering or varied HTML layouts. Calling Olostep's scrape endpoint with `{"url_to_scrape": "<competitor_url>", "formats": ["markdown"]}` returns clean `result.markdown_content`, which the server then passes to Gemini to extract structured `{ name, price, dealText, category }` items for daily diffing.
2. **`POST https://api.olostep.com/v1/searches` (Competitor Discovery)**
   - **Why**: Restaurant owners often know what cuisine and area they compete in (e.g., `"pizza places in Gulberg Lahore"`) rather than exact menu URLs. Calling Olostep's search endpoint with `{"query": "<user_query>", "limit": 8}` returns candidate websites (`result.links`) with titles, descriptions, and URLs that can be added to the watchlist in one click.

## Environment Variables

Copy `.env.example` to `.env` (already ignored via `.gitignore`) and configure:

- `OLOSTEP_API_KEY` — Server-side API key for Olostep `/v1/scrapes` and `/v1/searches`.
- `GEMINI_API_KEY` — Server-side API key for `@google/genai` menu extraction and digest generation.
- `APP_URL` — Public URL of the deployed application.

## Scripts

- `npm run dev` — Start Express + Vite development server on port 3000.
- `npm run build` — Build frontend bundle into `dist/`.
- `npm run start` — Run production server (`node server.ts`).
