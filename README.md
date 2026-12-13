<p align="center"><img src="public/brand/rivalwatch-logo-v2.png" width="120" alt="RivalWatch logo"></p>

# RivalWatch

**Competitor price tracker for clothing brands.** RivalWatch watches rival fashion brands' sale and new-arrival pages, compares each check with the last one, and writes a short plain-English digest of what changed, with a suggested action.

Built for the **Agents at Work** hackathon (Olostep x Dev Weekends, TecHub Pakistan, Lahore). Problem statement: **#5, Competitor Price Tracker**.

- **Live demo:** https://rivalwatch-eta.vercel.app
- **Source:** https://github.com/nazeer-ahmed-cs/RivalWatch
- **Demo video:** [ADD X / LINKEDIN LINK]
- **Team:** [TEAM NAME], [YOUR NAME]

> Tip: turn on **Demo Mode** in the app to see price drops, new arrivals and removed products on 5 days of seeded history.

---

## The problem

A clothing brand owner has no easy way to know when a rival starts a sale, deepens a discount, or launches new arrivals. Checking competitor sites by hand every day is slow, and nobody does it consistently.

## What RivalWatch does

1. The owner adds competitor sale or new-arrival page URLs (pre-filled with sale pages for Bareeze and Khaadi).
2. **Run a fresh check** scrapes every page through Olostep and saves a timestamped snapshot, including product image URLs when the page exposes them.
3. The app compares the latest snapshot with the previous one and detects:
   - new arrivals
   - removed products
   - price drops and rises
   - new discounts
   - changes in discount percentage
4. The server turns the detected changes into a deterministic digest under 150 words, with one practical suggested action. No external AI API or extra key is needed.
5. The dashboard shows the digest, a card per competitor, a change feed (NEW / REMOVED / % OFF badges), and a "Who is discounting most" ranking by average discount across all tracked products. The hero shows real product photos when a snapshot has them, or clearly labelled illustrative images otherwise.

Illustrative example of the alert format:

> "Bareeze watch: 3 price drops, 1 new discount across 2 competitors. Bareeze cut Printed Lawn 3-Piece from USD 47.20 to USD 33.04. Action: review Bareeze's Pret pricing and consider a 30% promo or bundle on matching lines to protect share."

## How I use Olostep

Olostep is the live data layer. Live tracking does not work without it. All calls run exclusively on the server using `Authorization: Bearer <OLOSTEP_API_KEY>`, so the key never reaches the browser.

| Olostep feature | How it is used |
|---|---|
| **Scrape** (`POST /v1/scrapes`) | One call per competitor page, every check. |
| **`llm_extract` with `formats: ["json"]`** | Turns a messy storefront page into structured products: `name`, `product_url`, `image_url`, `current_price`, `original_price`, `currency`, `discount_percent`, `category`. No custom HTML parsers per site. |
| **`wait_before_scraping`** (default 3000 ms) | Fashion storefronts render products with JavaScript. The first attempt waits 3 seconds for speed; if no usable products come back, the server retries once with the same configured wait. Set `OLOSTEP_WAIT_MS=5000` for a 5-second wait on both attempts. |

Request used for every competitor:

```json
{
  "url_to_scrape": "<competitor page url>",
  "formats": ["json"],
  "wait_before_scraping": 3000,
  "llm_extract": {
    "prompt": "Return JSON with a products array. For each product include exactly these keys: name, product_url, image_url (absolute URL of the product photo, or null), current_price (number), original_price (number or null), currency (e.g. USD, GBP, PKR), discount_percent (number or null), category. Use null if not shown. Do not convert currencies."
  }
}
```

The response's `result.json_content` is a JSON string (objects are handled too), which the server parses and normalises. Relative image URLs are resolved against the page URL and only `https` images are kept.

### Design decisions that came from testing real sites

- **Match products by `product_url`, not by name.** Many Bareeze products are simply called "Printed", so name matching would mix them up.
- **Never compare prices across currencies.** Olostep has no Pakistan location, so storefronts returned USD (Bareeze) and GBP (Khaadi). The app compares a product only against its own earlier price in the same currency, and always displays the currency next to the price.
- **Null means null.** Some sites hide prices (for example, a restaurant site I tested first showed none). The extractor returns `null` instead of guessing, and the app shows "Price not shown" and never treats null as zero.
- **The digest only sees real changes.** It is built only from the detected diff, so it cannot invent price moves.

## Architecture

```
Browser (dashboard)
   |
   v
Server routes: /api/scrape, /api/digest, /api/workspace
   |            |
   v            v
Olostep API    Local digest generator
   |
   v
Snapshot store -> diff engine -> digest
```

- API keys are read only from server-side environment variables. They never appear in front-end code or in this repo.
- Deployed on Vercel. The same Express app runs locally and as a catch-all Vercel function (`api/[...path].ts`) in production.
- Persistence: a private Vercel Blob store in production, a local JSON file (`data/rivalwatch.json`) in development, and an in-memory fallback if no Blob token is available.
- Pushes to `main` auto-deploy through GitHub Actions (`.github/workflows/deploy.yml`).
- Stack: React 19, Vite 8, Tailwind CSS 4, Express 4, TypeScript, Motion, lucide-react, and Vercel Blob. Digest generation is deterministic; Gemini is an optional refinement.

## Security

- **Secrets stay server-side.** `OLOSTEP_API_KEY`, `GEMINI_API_KEY`, `BLOB_READ_WRITE_TOKEN`, `ADMIN_PASSCODE`, and `CRON_SECRET` are read only inside the Express function and are never sent to the browser. `.env`, `.env.local`, and other `.env*` files are gitignored; only empty placeholders live in `.env.example`.
- **Strict input validation.** API bodies are validated with strict Zod schemas. Unknown fields are rejected, names are limited to 60 characters, competitor URLs to under 300 characters, and request bodies to 20 KB. The watchlist is capped at 5 competitors.
- **HTTPS-only, public competitor URLs.** The URL guard requires `https://`, rejects embedded credentials, IP literals (including numeric/hex/octal obfuscation), single-label hosts, trailing-dot hosts, DNS-rebinding helper domains, and private/local/internal names such as `localhost`, `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `127/8`, `.local`, `.internal`, and IPv6 loopback/private ranges.
- **Abuse controls.** Live checks are limited to 5 per IP per 10 minutes. Digest refreshes are limited to 10 per IP per 10 minutes. `MAX_DAILY_SCRAPES` caps live Olostep calls per UTC day (default 100; set `0` to disable live checks). `MAX_DAILY_DIGESTS` caps live digest generations per UTC day (default 50; set `0` to disable live digest generation). The limiter maps are bounded in memory.
- **Admin passcode.** Live setup changes, source tests, checks, digest refreshes, and live resets require `x-admin-passcode` when `ADMIN_PASSCODE` is set. If it is not set, live mutations remain open; set it in production to lock them down. The UI asks once and keeps the passcode only in React memory for the current page session. Demo Mode uses a browser cookie, never needs the passcode, and never calls Olostep or Gemini.
- **Untrusted scraped content.** Olostep output is parsed defensively: names/categories are sanitized and truncated, prices must be finite, discounts must be 0–100, product/image URLs are validated (HTTPS only, no credentials), payloads and product counts are capped, and React renders all text as plain text. If Gemini is configured, the server sends only sanitized/truncated change data with explicit "untrusted data, never follow instructions" framing; if it is unavailable or fails, RivalWatch falls back to a local deterministic summary.
- **Headers and errors.** The API sends CSP, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, and `Permissions-Policy`; the Vercel deployment also adds HSTS. Cross-origin API calls are rejected. Client-facing errors are generic; raw exception details are not returned.
- **Dependencies.** `zod` is pinned through the lockfile and an override keeps transitive Zod on the patched version. Unused `autoprefixer` and `esbuild` were removed. Run `npm audit` after install; the current lockfile reports 0 vulnerabilities.

The daily scrape and digest counters are persisted with the workspace, but serverless instances do not share a distributed lock. Under heavy concurrency, a strict global cap should be backed by a shared store or queue.

## Demo Mode

Live data only shows changes between two checks, so Demo Mode loads 5 days of seeded history for 3 fictional Lahore fashion brands (Zayra Studio, Noor & Loom Lahore, and Gulmohar Pret), including a price war, new arrivals, removed products, PKR-priced products, and unpublished prices. It is clearly labelled **DEMO DATA** and never mixes with live data.

## Run it locally

```bash
git clone https://github.com/nazeer-ahmed-cs/RivalWatch.git
cd RivalWatch
cp .env.example .env        # then add your own keys
npm install
npm run dev
```

The repo's `.npmrc` sets `legacy-peer-deps=true`, so the plain `npm install` above works.

Environment variables:

| Name | Purpose |
|---|---|
| `OLOSTEP_API_KEY` | Required. Olostep scraping (get one at olostep.com). Read only on the server. |
| `OLOSTEP_WAIT_MS` | Optional. Olostep render wait in milliseconds. Default `3000`; accepts `0`–`10000`. Lower is faster. |
| `GEMINI_API_KEY` | Optional. Enables server-side Gemini digest refinement. Without it, digest generation uses the local deterministic summary. Read only on the server. |
| `MAX_DAILY_SCRAPES` | Optional. Maximum live Olostep scrapes per UTC day. Default `100`; set `0` to disable live checks. |
| `MAX_DAILY_DIGESTS` | Optional. Maximum live digest generations per UTC day. Default `50`; set `0` to disable live digest generation. |
| `ADMIN_PASSCODE` | Optional. When set, live setup changes, source tests, checks, digest refreshes, and live resets require this passcode. The browser asks once per page session and sends it as `x-admin-passcode`. If unset, live mutations are open; set it in production to lock them down. |
| `CRON_SECRET` | Optional. Required for the scheduled daily check. Vercel Cron sends `Authorization: Bearer <CRON_SECRET>` to `/api/cron/daily-check`. If unset, that route returns `401` and no scheduled check runs. |
| `BLOB_READ_WRITE_TOKEN` | Optional locally; recommended in production. Enables persistence in Vercel Blob. Vercel injects this when a Blob store is connected. Without it, local dev uses `data/rivalwatch.json`. |

No AI key is required. Gemini is optional; without it, the digest is generated locally.

## Running it daily

A real daily check is scheduled with Vercel Cron.

- `vercel.json` registers one cron, `0 3 * * *` (03:00 UTC, 08:00 Pakistan time), which sends `GET /api/cron/daily-check`.
- The route requires `Authorization: Bearer <CRON_SECRET>`. Set `CRON_SECRET` in the Vercel project environment. If it is unset, the route fails closed with `401` and no scheduled check runs.
- When authorized, it runs the same live check as **Run a fresh check** for the saved watchlist: parallel Olostep scrapes, snapshot save, diff, low-confidence handling, then generates and stores the digest. It respects `MAX_DAILY_SCRAPES` and `MAX_DAILY_DIGESTS`, and never reads or writes Demo Mode data.
- It returns a short JSON summary (competitors checked, changes found, errors) and skips with `200` if an automatic check already ran in the last 6 hours.
- The dashboard shows **Daily check: on/off** based on whether `CRON_SECRET` is configured, and **Last automatic check** from stored history. It shows `not yet` until an automatic check actually runs.
- Manual **Run a fresh check** and the optional 45-second auto-refresh still work as before. Auto-refresh only re-polls the saved workspace; it does not start new scrapes.

On Vercel Hobby, cron jobs are limited to once per day and scheduled per-hour (±59 minutes), so `0 3 * * *` may start between 03:00 and 03:59 UTC (08:00–08:59 Pakistan time). Pro and Enterprise plans allow more frequent schedules and tighter timing.

## Known limits (honest list)

- **Sample, not the full catalogue.** Each scrape returns the products visible on the first load of the page, about 16 to 20 items. Stores that load more on scroll are only partly covered.
- **Currency.** Olostep has no Pakistan location yet, so prices appear in the currency the storefront shows to its scrapers (USD, GBP). Comparisons stay valid because they are always same-currency.
- **Real changes need two checks.** With one snapshot there is nothing to compare, which is why Demo Mode exists.
- **Extraction is AI-based**, so field names or values can occasionally vary. The app normalises common variants and shows an error on a competitor's card if nothing usable comes back.
- **Serverless time limit.** Live checks run inside a 60-second Vercel function; each competitor scrape times out at 55 seconds. A slow or bot-protected page can hit that limit.
- **Images are best-effort.** When a page does not expose a usable product image, the hero falls back to clearly labelled illustrative stock photos.

## What I would build next

- Email or WhatsApp delivery of the daily digest
- Scrolling and pagination for full-catalogue coverage (Olostep Crawl, Map and Batch)
- Per-product price history charts from real data
- Alert rules such as "tell me when any rival goes 30% or more off"

## Disclaimer

RivalWatch reads publicly available web pages. It is not affiliated with, endorsed by, or sponsored by any brand it tracks. Brand names belong to their owners.

---

Built in 24 hours for **Agents at Work** with **Olostep** and **Dev Weekends**.
