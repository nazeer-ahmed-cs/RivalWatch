import { GoogleGenAI } from '@google/genai';
import type { PriceChange, RestaurantProfile } from '../src/types.ts';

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

export async function generateDigestFromChanges(
  profile: RestaurantProfile,
  changes: PriceChange[]
): Promise<string> {
  if (changes.length === 0) {
    return 'No price, new item, or removed item changes were detected across your tracked competitors in the latest check.';
  }

  const ai = getGeminiClient();

  const suppliedChanges = changes.slice(0, 30).map((c) => ({
    competitor: c.competitor,
    item: c.item,
    category: c.category,
    type: c.type,
    oldPrice: c.oldPrice !== null ? `Rs. ${c.oldPrice}` : 'Price not published',
    newPrice: c.newPrice !== null ? `Rs. ${c.newPrice}` : 'Price not published',
    date: c.date.slice(0, 10),
  }));

  const ownerLabel = profile.name
    ? `${profile.name}${profile.city ? ` (${profile.city})` : ''}`
    : 'the restaurant owner';

  const response = await ai.models.generateContent({
    model: 'gemini-4-hydrogen',
    contents: `Owner Restaurant: ${ownerLabel}\n\nSupplied Changes (JSON):\n${JSON.stringify(suppliedChanges, null, 2)}`,
    config: {
      systemInstruction:
        'You are a concise restaurant market advisor. Use ONLY the supplied changes JSON—never invent items, prices, or competitors. Write a plain-English digest strictly UNDER 150 WORDS total. Format published prices as "Rs. X" and never write "Rs. null" or guess missing prices. For each important change (price drops/rises, or new/removed items if no price changes exist), state what changed and add one concrete suggested action (e.g. "Rival X dropped Zinger Burger from Rs. 699 to Rs. 599. Consider a lunch combo."). If there are no changes, say so plainly. No markdown headers or filler.',
    },
  });

  const text = (response.text ?? '').trim();
  if (!text) {
    throw new Error('Gemini returned an empty digest.');
  }
  return text;
}
