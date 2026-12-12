import { GoogleGenAI, Type } from '@google/genai';
import type { MenuItem, PriceChange, RestaurantProfile } from '../src/types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error('GEMINI_API_KEY is not configured. Add it in Settings > Secrets.');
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

export async function extractMenuFromMarkdown(
  markdown: string,
  competitorName: string
): Promise<MenuItem[]> {
  const ai = getGeminiClient();
  const truncatedMarkdown = markdown.slice(0, 26_000);

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Extract all food/drink menu items, prices (in Rs. / PKR or numeric amount), and combo/deal descriptions from this scraped restaurant page for "${competitorName}".\n\nPAGE MARKDOWN:\n${truncatedMarkdown}`,
    config: {
      systemInstruction:
        'You extract structured restaurant menu items and deal offers from web page markdown. Return clean item names, numeric prices (strip Rs./PKR/commas; use null only if no price is visible), any combo/deal text, and a short category. Ignore navigation links, privacy policies, and footer clutter.',
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING, description: 'Menu item or deal name' },
            price: {
              type: Type.NUMBER,
              nullable: true,
              description: 'Numeric price value in Rs., or null if unlisted',
            },
            priceText: {
              type: Type.STRING,
              nullable: true,
              description: 'Original formatted price text, e.g. Rs. 699',
            },
            dealText: {
              type: Type.STRING,
              nullable: true,
              description: 'Deal, combo, or discount description if applicable',
            },
            category: {
              type: Type.STRING,
              nullable: true,
              description: 'Menu category such as Burgers, Pizza, Deals, Sides',
            },
          },
          required: ['name'],
        },
      },
    },
  });

  const raw = (response.text ?? '[]').trim();
  let parsed: Array<{
    name?: string;
    price?: number | null;
    priceText?: string | null;
    dealText?: string | null;
    category?: string | null;
  }> = [];

  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error(`Could not parse extracted menu JSON for ${competitorName}.`);
  }

  if (!Array.isArray(parsed)) {
    return [];
  }

  const deduplicated = new Map<string, MenuItem>();

  for (const entry of parsed) {
    const cleanName = entry.name?.trim();
    if (!cleanName) continue;

    const numericPrice =
      typeof entry.price === 'number' && Number.isFinite(entry.price) && entry.price >= 0
        ? Math.round(entry.price)
        : null;

    const key = cleanName.toLowerCase();
    if (!deduplicated.has(key)) {
      deduplicated.set(key, {
        name: cleanName,
        price: numericPrice,
        priceText: entry.priceText?.trim() || (numericPrice !== null ? `Rs. ${numericPrice}` : undefined),
        dealText: entry.dealText?.trim() || null,
        category: entry.category?.trim() || 'Menu',
      });
    }
  }

  return Array.from(deduplicated.values());
}

export async function generateDigestFromChanges(
  profile: RestaurantProfile,
  changes: PriceChange[]
): Promise<string> {
  const ai = getGeminiClient();

  if (changes.length === 0) {
    const response = await ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: `Restaurant: ${profile.name} (${profile.city}). No competitor menu or price changes were detected in the latest check.`,
      config: {
        systemInstruction:
          'Write a crisp 2-sentence plain-English briefing under 60 words letting the restaurant owner know competitor prices and deals held steady today, with one brief proactive tip.',
      },
    });
    return (response.text ?? 'No price or menu changes detected across your tracked competitors today.').trim();
  }

  const recentChanges = changes.slice(0, 25).map((c) => ({
    competitor: c.competitor,
    item: c.item,
    type: c.type,
    oldPrice: c.oldPrice !== null ? `Rs. ${c.oldPrice}` : null,
    newPrice: c.newPrice !== null ? `Rs. ${c.newPrice}` : null,
    dealText: c.dealText || null,
    date: c.date,
  }));

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Owner Restaurant: ${profile.name} in ${profile.city}.\n\nDetected competitor menu changes:\n${JSON.stringify(recentChanges, null, 2)}`,
    config: {
      systemInstruction:
        'You are a sharp restaurant pricing advisor. Summarize these competitor changes in plain English strictly UNDER 150 WORDS total. Format prices as "Rs. X". For every important change, state what happened and give exactly one short, practical suggested response (example style: "Rival X dropped their zinger burger from Rs. 699 to Rs. 599. Consider a lunch combo."). Use short readable sentences or bullet points—no markdown headers, no filler.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty digest.');
  }
  return text;
}
