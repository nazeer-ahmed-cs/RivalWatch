import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { CheckSnapshot, PriceChange, ProductItem } from '../src/types.ts';
import { app } from './app.ts';
import { isUnstableCheck } from './diffEngine.ts';
import { buildDemoDigestSummary } from './gemini.ts';
import {
  normalizeCurrencyCode,
  normalizeExtractedProducts,
  parsePriceValue,
} from './olostep.ts';
import { appendCheckResults, getActiveWorkspace, setDemoMode } from './store.ts';

function makeProduct(id: number, overrides: Partial<ProductItem> = {}): ProductItem {
  return {
    name: `Product ${id}`,
    productUrl: `https://www.bareeze.com/product-${id}`,
    currentPrice: 4500,
    originalPrice: null,
    currency: 'PKR',
    discountPercent: null,
    category: 'Lawn',
    ...overrides,
  };
}

function makeSnapshot(ids: number[]): CheckSnapshot {
  return {
    id: `snap-${ids.join('-')}`,
    competitorId: 'comp-1',
    competitorName: 'Bareeze',
    date: '2026-01-01',
    capturedAt: '2026-01-01T00:00:00.000Z',
    products: ids.map((id) => makeProduct(id)),
  };
}

async function withTestServer<T>(fn: (baseUrl: string) => Promise<T>): Promise<T> {
  const server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address();
  assert.ok(addr && typeof addr === 'object');
  const baseUrl = `http://127.0.0.1:${addr.port}`;
  try {
    return await fn(baseUrl);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((err) => (err ? reject(err) : resolve()));
    });
  }
}

test('normalizeCurrencyCode maps Pakistani and international symbols cleanly', () => {
  assert.deepEqual(normalizeCurrencyCode('Rs'), { valid: true, code: 'PKR' });
  assert.deepEqual(normalizeCurrencyCode('Rs.'), { valid: true, code: 'PKR' });
  assert.deepEqual(normalizeCurrencyCode('PKR'), { valid: true, code: 'PKR' });
  assert.deepEqual(normalizeCurrencyCode('₨'), { valid: true, code: 'PKR' });
  assert.deepEqual(normalizeCurrencyCode('$'), { valid: true, code: 'USD' });
  assert.deepEqual(normalizeCurrencyCode('US$'), { valid: true, code: 'USD' });
  assert.deepEqual(normalizeCurrencyCode('USD'), { valid: true, code: 'USD' });
  assert.deepEqual(normalizeCurrencyCode('£'), { valid: true, code: 'GBP' });
  assert.deepEqual(normalizeCurrencyCode('AED'), { valid: true, code: 'AED' });
  assert.deepEqual(normalizeCurrencyCode('EUR'), { valid: true, code: 'EUR' });
});

test('parsePriceValue and normalizeExtractedProducts parse "Rs. 4,500" as 4500 PKR', () => {
  assert.deepEqual(parsePriceValue('Rs. 4,500'), {
    valid: true,
    value: 4500,
    inferredCurrency: 'PKR',
  });

  const products = normalizeExtractedProducts(
    {
      products: [
        {
          name: 'Lawn Suit',
          product_url: 'https://www.bareeze.com/lawn',
          current_price: 'Rs. 4,500',
          original_price: '6,000',
          currency: 'Rs.',
          discount_percent: 25,
          category: 'Lawn',
        },
      ],
    },
    'https://www.bareeze.com/sale'
  );

  assert.equal(products.length, 1);
  assert.equal(products[0].currentPrice, 4500);
  assert.equal(products[0].originalPrice, 6000);
  assert.equal(products[0].currency, 'PKR');
  assert.equal(products[0].discountPercent, 25);
});

test('isUnstableCheck flags snapshots only when strictly more than 50% of products are new', () => {
  const prev = makeSnapshot([1, 2, 3, 4]);

  assert.equal(isUnstableCheck(undefined, prev), false);
  assert.equal(isUnstableCheck(prev, makeSnapshot([1, 2, 5, 6])), false); // 2 of 4 = 50%
  assert.equal(isUnstableCheck(prev, makeSnapshot([1, 5, 6, 7])), true); // 3 of 4 = 75%
});

test('buildDemoDigestSummary excludes lowConfidence changes from the digest', () => {
  const profile = { name: 'Amina Lawn Studio' };
  const lowConfidenceOnly: PriceChange[] = [
    {
      id: 'chg-1',
      competitorId: 'comp-1',
      competitor: 'Khaadi',
      type: 'new_arrival',
      product: 'Rotating Homepage Item',
      url: 'https://pk.khaadi.com/item-1',
      category: 'Lawn',
      oldPrice: null,
      newPrice: 4500,
      currency: 'PKR',
      discountPercent: null,
      date: '2026-01-01T00:00:00.000Z',
      lowConfidence: true,
    },
  ];

  assert.equal(
    buildDemoDigestSummary(profile, lowConfidenceOnly),
    'No new arrivals, price shifts, or discount changes were detected across your tracked fashion brands in the latest check.'
  );

  const mixed: PriceChange[] = [
    ...lowConfidenceOnly,
    {
      id: 'chg-2',
      competitorId: 'comp-2',
      competitor: 'Bareeze',
      type: 'price_drop',
      product: 'Rain Fern',
      url: 'https://www.bareeze.com/rain-fern',
      category: 'Printed',
      oldPrice: 6000,
      newPrice: 4500,
      currency: 'PKR',
      discountPercent: 25,
      date: '2026-01-01T00:00:00.000Z',
    },
  ];

  const summary = buildDemoDigestSummary(profile, mixed);
  assert.match(summary, /Bareeze/);
  assert.doesNotMatch(summary, /Rotating Homepage Item/);
});

test('POST /api/reset-live enforces ADMIN_PASSCODE, rate limit, POST-only, and preserves demo data', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-reset-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  const prevPasscode = process.env.ADMIN_PASSCODE;

  process.env.RIVALWATCH_DATA_DIR = tmpDir;
  process.env.ADMIN_PASSCODE = 'test-secret-passcode';

  try {
    // Seed both demo data and live snapshots/changes
    await setDemoMode(true);
    const demoBefore = await getActiveWorkspace();
    assert.ok(demoBefore.snapshots.length > 0);
    assert.ok(demoBefore.changes.length > 0);

    await setDemoMode(false);
    const liveInitial = await getActiveWorkspace();
    const targetComp = liveInitial.competitors[0];
    assert.ok(targetComp);

    await appendCheckResults(
      liveInitial.competitors,
      [
        {
          id: 'live-snap-1',
          competitorId: targetComp.id,
          competitorName: targetComp.name,
          date: '2026-02-01',
          capturedAt: '2026-02-01T00:00:00.000Z',
          products: [makeProduct(1)],
        },
      ],
      [
        {
          id: 'live-chg-1',
          competitorId: targetComp.id,
          competitor: targetComp.name,
          type: 'price_drop',
          product: 'Live Lawn Suit',
          url: 'https://www.bareeze.com/live-lawn-suit',
          category: 'Lawn',
          oldPrice: 6000,
          newPrice: 4500,
          currency: 'PKR',
          discountPercent: 25,
          date: '2026-02-01T00:00:00.000Z',
        },
      ],
      {
        summary: 'Live digest summary',
        generatedAt: '2026-02-01T00:00:00.000Z',
        changeCount: 1,
      }
    );

    await withTestServer(async (baseUrl) => {
      // 1. Unauthorized cases: missing passcode & wrong passcode
      const missingRes = await fetch(`${baseUrl}/api/reset-live`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: JSON.stringify({}),
      });
      assert.equal(missingRes.status, 401);
      const missingBody = (await missingRes.json()) as { passcodeRequired?: boolean };
      assert.equal(missingBody.passcodeRequired, true);

      const wrongRes = await fetch(`${baseUrl}/api/reset-live`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Passcode': 'wrong-passcode',
          'X-Forwarded-For': '203.0.113.10',
        },
        body: JSON.stringify({}),
      });
      assert.equal(wrongRes.status, 401);

      const liveStillIntact = await getActiveWorkspace();
      assert.equal(liveStillIntact.snapshots.length, 1);
      assert.equal(liveStillIntact.changes.length, 1);

      // 2. Non-POST rejection
      for (const method of ['GET', 'PUT', 'DELETE'] as const) {
        const methodRes = await fetch(`${baseUrl}/api/reset-live`, {
          method,
          headers: {
            'X-Admin-Passcode': 'test-secret-passcode',
            'X-Forwarded-For': '203.0.113.10',
          },
        });
        assert.equal(methodRes.status, 405);
        assert.equal(methodRes.headers.get('allow'), 'POST');
      }

      // 3. Authorized reset clears live snapshots/changes/digest without touching demo data
      const okRes = await fetch(`${baseUrl}/api/reset-live`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Passcode': 'test-secret-passcode',
          'X-Forwarded-For': '203.0.113.11',
        },
        body: JSON.stringify({}),
      });
      assert.equal(okRes.status, 200);
      const okBody = (await okRes.json()) as {
        workspace: { snapshots: unknown[]; changes: unknown[]; digest: unknown };
      };
      assert.equal(okBody.workspace.snapshots.length, 0);
      assert.equal(okBody.workspace.changes.length, 0);
      assert.equal(okBody.workspace.digest, null);

      await setDemoMode(true);
      const demoAfter = await getActiveWorkspace();
      assert.equal(demoAfter.snapshots.length, demoBefore.snapshots.length);
      assert.equal(demoAfter.changes.length, demoBefore.changes.length);

      // 4. Rate limit (5 requests per 10 min per IP shared with live scraping)
      for (let i = 0; i < 4; i += 1) {
        const withinLimit = await fetch(`${baseUrl}/api/reset-live`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Admin-Passcode': 'test-secret-passcode',
            'X-Forwarded-For': '203.0.113.11',
          },
          body: JSON.stringify({}),
        });
        assert.equal(withinLimit.status, 200);
      }

      const rateLimited = await fetch(`${baseUrl}/api/reset-live`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Passcode': 'test-secret-passcode',
          'X-Forwarded-For': '203.0.113.11',
        },
        body: JSON.stringify({}),
      });
      assert.equal(rateLimited.status, 429);
      assert.ok(rateLimited.headers.get('retry-after'));
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/setup accepts optional uid and presetDomain while still rejecting unknown keys', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-setup-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  process.env.RIVALWATCH_DATA_DIR = tmpDir;

  try {
    await setDemoMode(false);

    await withTestServer(async (baseUrl) => {
      // 1. Valid payload carrying uid (on both top-level and competitor) + presetDomain
      const okRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          uid: 'setup_req_1',
          profile: { name: 'Amina Lawn Studio' },
          competitors: [
            {
              uid: 'row-1-1765500000',
              name: 'Sapphire',
              url: 'https://sapphireonline.pk/collections/sale',
              presetDomain: 'sapphireonline.pk',
            },
            {
              uid: 'comp-khaadi',
              name: 'Khaadi',
              url: 'https://pk.khaadi.com/sale',
            },
          ],
        }),
      });
      assert.equal(okRes.status, 200);
      const okBody = (await okRes.json()) as {
        competitors: Array<Record<string, unknown>>;
      };
      assert.equal(okBody.competitors.length, 2);
      assert.equal(typeof okBody.competitors[0].id, 'string');
      assert.equal('uid' in okBody.competitors[0], false);
      assert.equal('presetDomain' in okBody.competitors[0], false);

      // 2. Unknown key "foo" on competitor is still rejected
      const badCompKeyRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: { name: 'Amina Lawn Studio' },
          competitors: [
            {
              uid: 'row-1',
              name: 'Bareeze',
              url: 'https://www.bareeze.com/sale',
              foo: 'unexpected',
            },
          ],
        }),
      });
      assert.equal(badCompKeyRes.status, 400);
      const badCompBody = (await badCompKeyRes.json()) as { error?: string };
      assert.match(badCompBody.error ?? '', /unrecognized key/i);

      // 3. Unknown key "foo" on top-level body is still rejected
      const badTopKeyRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: { name: 'Amina Lawn Studio' },
          competitors: [
            {
              name: 'Bareeze',
              url: 'https://www.bareeze.com/sale',
            },
          ],
          foo: true,
        }),
      });
      assert.equal(badTopKeyRes.status, 400);
      const badTopBody = (await badTopKeyRes.json()) as { error?: string };
      assert.match(badTopBody.error ?? '', /unrecognized key/i);
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/setup requires passcode and keeps Demo Mode cookie-local', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-setup-auth-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  const prevPasscode = process.env.ADMIN_PASSCODE;

  process.env.RIVALWATCH_DATA_DIR = tmpDir;
  process.env.ADMIN_PASSCODE = 'test-secret-passcode';

  try {
    await setDemoMode(false);

    await withTestServer(async (baseUrl) => {
      const payload = {
        profile: { name: 'Auth Test' },
        competitors: [{ name: 'Bareeze', url: 'https://www.bareeze.com/sale' }],
      };

      const noHeaderRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      assert.equal(noHeaderRes.status, 401);
      const noHeaderBody = (await noHeaderRes.json()) as { passcodeRequired?: boolean };
      assert.equal(noHeaderBody.passcodeRequired, true);

      const withHeaderRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Passcode': 'test-secret-passcode',
        },
        body: JSON.stringify(payload),
      });
      assert.equal(withHeaderRes.status, 200);
      const withHeaderBody = (await withHeaderRes.json()) as {
        profile: { name: string };
      };
      assert.equal(withHeaderBody.profile.name, 'Auth Test');

      const demoRes = await fetch(`${baseUrl}/api/demo-mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(demoRes.status, 200);
      const cookie = demoRes.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie);

      const liveRes = await fetch(`${baseUrl}/api/workspace`);
      assert.equal(liveRes.status, 200);
      const liveBody = (await liveRes.json()) as { isDemo: boolean };
      assert.equal(liveBody.isDemo, false);

      const demoWorkspaceRes = await fetch(`${baseUrl}/api/workspace`, {
        headers: { cookie },
      });
      assert.equal(demoWorkspaceRes.status, 200);
      const demoWorkspaceBody = (await demoWorkspaceRes.json()) as { isDemo: boolean };
      assert.equal(demoWorkspaceBody.isDemo, true);

      const demoSetupRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          profile: { name: 'Demo Edit' },
          competitors: [{ name: 'Demo Store', url: 'https://www.bareeze.com/sale' }],
        }),
      });
      assert.equal(demoSetupRes.status, 200);
      const demoSetupBody = (await demoSetupRes.json()) as {
        profile: { name: string };
        isDemo: boolean;
      };
      assert.equal(demoSetupBody.isDemo, true);
      assert.equal(demoSetupBody.profile.name, 'Demo Edit');

      const liveAfterRes = await fetch(`${baseUrl}/api/workspace`);
      const liveAfterBody = (await liveAfterRes.json()) as {
        profile: { name: string };
        isDemo: boolean;
      };
      assert.equal(liveAfterBody.isDemo, false);
      assert.equal(liveAfterBody.profile.name, 'Auth Test');
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('live setup remains available in production without ADMIN_PASSCODE', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-setup-prod-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  const prevPasscode = process.env.ADMIN_PASSCODE;
  const prevNodeEnv = process.env.NODE_ENV;

  process.env.RIVALWATCH_DATA_DIR = tmpDir;
  delete process.env.ADMIN_PASSCODE;
  process.env.NODE_ENV = 'production';

  try {
    await setDemoMode(false);

    await withTestServer(async (baseUrl) => {
      const setupRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          profile: { name: 'Open Live' },
          competitors: [{ name: 'Bareeze', url: 'https://www.bareeze.com/sale' }],
        }),
      });
      assert.equal(setupRes.status, 200);
      const setupBody = (await setupRes.json()) as {
        profile: { name: string };
        isDemo: boolean;
      };
      assert.equal(setupBody.isDemo, false);
      assert.equal(setupBody.profile.name, 'Open Live');

      const demoRes = await fetch(`${baseUrl}/api/demo-mode`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ enabled: true }),
      });
      assert.equal(demoRes.status, 200);
      const cookie = demoRes.headers.get('set-cookie')?.split(';')[0];
      assert.ok(cookie);

      const demoSetupRes = await fetch(`${baseUrl}/api/setup`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', cookie },
        body: JSON.stringify({
          profile: { name: 'Demo Works' },
          competitors: [{ name: 'Demo Store', url: 'https://www.bareeze.com/sale' }],
        }),
      });
      assert.equal(demoSetupRes.status, 200);
      const demoSetupBody = (await demoSetupRes.json()) as { isDemo: boolean };
      assert.equal(demoSetupBody.isDemo, true);
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }
    if (prevNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = prevNodeEnv;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('POST /api/digest enforces the daily live digest cap before generation', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-digest-cap-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  const prevPasscode = process.env.ADMIN_PASSCODE;
  const prevMaxDigests = process.env.MAX_DAILY_DIGESTS;

  process.env.RIVALWATCH_DATA_DIR = tmpDir;
  process.env.ADMIN_PASSCODE = 'test-secret-passcode';
  process.env.MAX_DAILY_DIGESTS = '0';

  try {
    await setDemoMode(false);

    await withTestServer(async (baseUrl) => {
      const res = await fetch(`${baseUrl}/api/digest`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Admin-Passcode': 'test-secret-passcode',
        },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 429);
      const body = (await res.json()) as { error?: string };
      assert.match(body.error ?? '', /Daily live digest limit reached/);
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    if (prevPasscode === undefined) {
      delete process.env.ADMIN_PASSCODE;
    } else {
      process.env.ADMIN_PASSCODE = prevPasscode;
    }
    if (prevMaxDigests === undefined) {
      delete process.env.MAX_DAILY_DIGESTS;
    } else {
      process.env.MAX_DAILY_DIGESTS = prevMaxDigests;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('GET /api/cron/daily-check rejects missing or wrong CRON_SECRET and skips within 6 hours', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rw-cron-test-'));
  const prevDataDir = process.env.RIVALWATCH_DATA_DIR;
  const prevCronSecret = process.env.CRON_SECRET;
  const prevOlostepKey = process.env.OLOSTEP_API_KEY;
  const prevGeminiKey = process.env.GEMINI_API_KEY;
  const prevMaxScrapes = process.env.MAX_DAILY_SCRAPES;
  const prevMaxDigests = process.env.MAX_DAILY_DIGESTS;

  process.env.RIVALWATCH_DATA_DIR = tmpDir;
  delete process.env.OLOSTEP_API_KEY;
  delete process.env.GEMINI_API_KEY;
  process.env.MAX_DAILY_SCRAPES = '10';
  process.env.MAX_DAILY_DIGESTS = '10';

  try {
    await setDemoMode(false);

    await withTestServer(async (baseUrl) => {
      delete process.env.CRON_SECRET;

      const unsetRes = await fetch(`${baseUrl}/api/cron/daily-check`, {
        headers: { Authorization: 'Bearer anything' },
      });
      assert.equal(unsetRes.status, 401);

      process.env.CRON_SECRET = 'cron-test-secret';

      const missingRes = await fetch(`${baseUrl}/api/cron/daily-check`);
      assert.equal(missingRes.status, 401);

      const wrongRes = await fetch(`${baseUrl}/api/cron/daily-check`, {
        headers: { Authorization: 'Bearer wrong-secret' },
      });
      assert.equal(wrongRes.status, 401);

      const okRes = await fetch(`${baseUrl}/api/cron/daily-check`, {
        headers: { Authorization: 'Bearer cron-test-secret' },
      });
      assert.equal(okRes.status, 200);
      const okBody = (await okRes.json()) as {
        skipped?: boolean;
        competitorsChecked: number;
        errors: number;
      };
      assert.equal(okBody.skipped, undefined);
      assert.equal(okBody.competitorsChecked, 2);
      assert.equal(okBody.errors, 2);

      const duplicateRes = await fetch(`${baseUrl}/api/cron/daily-check`, {
        headers: { Authorization: 'Bearer cron-test-secret' },
      });
      assert.equal(duplicateRes.status, 200);
      const duplicateBody = (await duplicateRes.json()) as {
        skipped?: boolean;
        reason?: string;
        competitorsChecked: number;
      };
      assert.equal(duplicateBody.skipped, true);
      assert.equal(duplicateBody.reason, 'checked-recently');
      assert.equal(duplicateBody.competitorsChecked, 0);

      const workspaceRes = await fetch(`${baseUrl}/api/workspace`);
      assert.equal(workspaceRes.status, 200);
      const workspaceBody = (await workspaceRes.json()) as {
        cronSecretConfigured?: boolean;
        lastAutomaticCheckAt?: string | null;
      };
      assert.equal(workspaceBody.cronSecretConfigured, true);
      assert.ok(workspaceBody.lastAutomaticCheckAt);
    });
  } finally {
    if (prevDataDir === undefined) {
      delete process.env.RIVALWATCH_DATA_DIR;
    } else {
      process.env.RIVALWATCH_DATA_DIR = prevDataDir;
    }
    if (prevCronSecret === undefined) {
      delete process.env.CRON_SECRET;
    } else {
      process.env.CRON_SECRET = prevCronSecret;
    }
    if (prevOlostepKey === undefined) {
      delete process.env.OLOSTEP_API_KEY;
    } else {
      process.env.OLOSTEP_API_KEY = prevOlostepKey;
    }
    if (prevGeminiKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = prevGeminiKey;
    }
    if (prevMaxScrapes === undefined) {
      delete process.env.MAX_DAILY_SCRAPES;
    } else {
      process.env.MAX_DAILY_SCRAPES = prevMaxScrapes;
    }
    if (prevMaxDigests === undefined) {
      delete process.env.MAX_DAILY_DIGESTS;
    } else {
      process.env.MAX_DAILY_DIGESTS = prevMaxDigests;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
