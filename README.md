# RivalWatch

RivalWatch is a sale, price, and new-arrivals watcher for Pakistani fashion brands (e.g., Khaadi, Bareeze, Sapphire). Add your brand plus 2–4 competitor sale or new-arrival page URLs to track markdowns, new arrivals, and price shifts in a plain-English daily digest.

## Features

- **Setup Watchlist**: Enter your brand name and competitor sale/new-arrivals URLs (add, edit, remove).
- **Parallel "Check now" Scraping**: Scrapes all competitors in parallel on the server. If one storefront fails, its card displays a clear error while the remaining competitors complete.
- **URL-Matched & Currency-Safe Diffing**: Stores one timestamped snapshot per competitor per check (`data/rivalwatch.json`), matches products by `product_url` (falling back to normalized `name + category` only when URL is absent), never mixes currencies, and detects new arrivals (`NEW`), removed products (`REMOVED`), price drops/rises, new discounts, and discount shifts (`% OFF`).
- **Gemini Action Digest**: Summarizes ONLY the detected changes under 150 words with one practical suggested action per important shift.
- **Dashboard & Discount Leader**: Displays the latest digest, a **"Who Is Discounting Most"** summary, competitor cards, and a filterable change feed.
- **Demo Mode (`DEMO DATA`)**: Loads 5 days of seeded history for 3 fictional Lahore fashion brands (price war, new arrivals, removed products, mixed currencies, and unpublished prices) completely isolated from live mode.

## How I use Olostep

All Olostep calls run exclusively on the Node/Express server (`server/olostep.ts`) using `Authorization: Bearer <OLOSTEP_API_KEY>`, so the API key never reaches the browser:

- **Scrape with `llm_extract` (`POST https://api.olostep.com/v1/scrapes`)**: Requests `formats: ["json"]` with an extraction prompt returning a structured `products` array (`name`, `product_url`, `current_price`, `original_price`, `currency`, `discount_percent`, `category`). A defensive server-side normalizer parses `result.json_content` and handles variant extractor keys (`price_usd`, `price_gbp`, `price_rs`, etc.).
- **`wait_before_scraping: 5000`**: Waits 5 seconds for JavaScript-rendered Shopify, Magento, and custom fashion storefronts to hydrate product cards and sale badges before extracting.
- **Snapshot diffing**: Each check appends a timestamped product snapshot per competitor and diffs it against the previous check to detect price drops/rises, new arrivals, removed items, and `% OFF` changes.
- **Storefront currency & sample behavior (honest notes)**:
  - Olostep does not currently provide a Pakistan proxy location, so international-aware Pakistani fashion storefronts often render prices in `USD` or `GBP` rather than `PKR`. RivalWatch preserves each storefront's displayed currency (`USD 47.20`, `GBP 35.00`, `PKR 4,990`), never converts currencies, and only compares prices when both snapshots share the same currency.
  - A single page scrape typically extracts the first ~16 rendered products from the page, so RivalWatch treats each snapshot as a top-of-page product sample.

## Environment Variables

Copy `.env.example` to `.env` (ignored via `.gitignore`) and configure:

- `OLOSTEP_API_KEY` — Server-side API key for Olostep `/v1/scrapes`.
- `GEMINI_API_KEY` — Server-side API key for Gemini digest generation.
- `APP_URL` — Public URL of the deployed application.

## Scripts

- `npm run dev` — Start Express + Vite development server on port 3000.
- `npm run build` — Build frontend bundle into `dist/`.
- `npm run start` — Run production server (`node server.ts`).
