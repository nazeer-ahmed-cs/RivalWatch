import { GoogleGenAI } from '@google/genai';
import type { BrandProfile, PriceChange } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function formatChangePrice(price: number | null, currency: string | null): string {
  if (price === null || price === undefined) return 'Price not shown';
  const cur = currency ? `${currency} ` : '';
  const formatted =
    currency === 'PKR' ? price.toLocaleString('en-PK') : price.toFixed(2);
  return `${cur}${formatted}`;
}

export async function generateDigestFromChanges(
  profile: BrandProfile,
  changes: PriceChange[]
): Promise<string> {
  if (changes.length === 0) {
    return 'No new arrivals, price shifts, or discount changes were detected across your tracked fashion brands in the latest check.';
  }

  const ai = getGeminiClient();
  if (!ai) {
    return 'Digest unavailable: GEMINI_API_KEY is not configured. Add it in Vercel Project Settings > Environment Variables to enable AI digests.';
  }

  const suppliedChanges = changes.slice(0, 30).map((c) => ({
    competitor: c.competitor,
    product: c.product,
    category: c.category,
    type: c.type,
    oldPrice: c.oldPrice !== null ? formatChangePrice(c.oldPrice, c.currency) : null,
    newPrice: c.newPrice !== null ? formatChangePrice(c.newPrice, c.currency) : null,
    currency: c.currency,
    discountPercent: c.discountPercent,
    previousDiscountPercent: c.previousDiscountPercent ?? null,
    date: c.date.slice(0, 10),
  }));

  const brandLabel = profile.name ? profile.name : 'your fashion brand';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `My Brand: ${brandLabel}\n\nSupplied Changes (JSON):\n${JSON.stringify(suppliedChanges, null, 2)}`,
    config: {
      systemInstruction:
        'You are a concise fashion retail pricing advisor. Use ONLY the supplied changes JSON—never invent products, brands, percentages, or prices, and never convert currencies. Write a plain-English digest strictly UNDER 150 WORDS total. Format prices using their own currency (e.g. "USD 47.20", "GBP 35.00", "PKR 4,990") or "Price not shown" if null. For each important change (discounts, price drops/rises, new arrivals, or removed items), summarize what moved and add one practical suggested response (example: "Bareeze marked Casuals 25% off. Consider a limited-time offer on your matching lawn."). If no changes exist, say so plainly. No markdown headers or filler.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty digest.');
  }
  return text;
}
