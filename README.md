# RivalWatch

RivalWatch is a menu, price, and deal watcher for restaurants in Lahore, Pakistan. Add your restaurant plus 3–5 competitor menu URLs to scrape menus, compare timestamped snapshots, and read a plain-English digest with suggested actions.

## Features

- **Setup & Competitor Discovery**: Enter your restaurant name, city, and a list of competitor names + menu URLs (add, edit, remove), or use the **Find competitors** search helper.
- **Parallel "Check now" Scraping**: Scrapes all configured competitors in parallel. If one competitor page fails, its card displays a clear error message while the remaining competitors still complete.
- **Snapshot Diffing**: Stores one timestamped snapshot per competitor per check (`data/rivalwatch.json`), matches items by normalized name, and detects new items (`NEW`), removed items (`REMOVED`), and price increases/decreases (only when both prices are published).
- **Gemini Action Digest**: Generates a plain-English digest under 150 words strictly from detected changes, with one suggested action per important shift.
- **Demo Mode (`DEMO DATA`)**: Toggle Demo Mode to explore 5 days of seeded sample history for 3 fictional Lahore restaurants without mixing with live mode data.

## How I use Olostep

All Olostep calls run exclusively on the Node/Express backend using `Authorization: Bearer <OLOSTEP_API_KEY>` so the key never reaches front-end code:

- **Scrape with `llm_extract` (`POST https://api.olostep.com/v1/scrapes`)**: Sends `formats: ["json"]` with `llm_extract.prompt` (`"Extract every menu item with its name, price in Rs, and category."`) and parses `result.json_content` into structured `{ name, price_rs, category }` items.
- **`wait_before_scraping: 3000`**: Waits 3 seconds for JavaScript-rendered Lahore restaurant menus and delivery portals to finish loading before extracting items.
- **Daily / per-check snapshot diffing**: Each check stores a timestamped snapshot per competitor and diffs it against the previous snapshot by normalized item name. Note honestly that some restaurant websites (such as `alkhan.com.pk`) do not publish prices online—when `price_rs` is `null`, RivalWatch never invents a price or treats it as `0`, and displays `"Price not published"` across the UI.
- **Competitor discovery (`POST https://api.olostep.com/v1/searches`)**: Powers the optional **Find competitors** helper so owners can search queries like `"pizza places in Gulberg Lahore"` and add candidate websites directly.

## Environment Variables

Copy `.env.example` to `.env` (already ignored in `.gitignore`) and configure:

- `OLOSTEP_API_KEY` — Server-side API key for Olostep scrapes and searches.
- `GEMINI_API_KEY` — Server-side API key for Gemini digest generation.
- `APP_URL` — Public URL of the deployed application.

## Scripts

- `npm run dev` — Start Express + Vite development server on port 3000.
- `npm run build` — Build frontend bundle into `dist/`.
- `npm run start` — Run production server (`node server.ts`).
