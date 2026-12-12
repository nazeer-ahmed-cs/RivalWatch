import type { DailySnapshot, MenuItem, PriceChange } from '../src/types.ts';

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[®™'"]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function diffSnapshots(
  previousSnapshot: DailySnapshot | undefined,
  nextSnapshot: DailySnapshot
): PriceChange[] {
  if (!previousSnapshot) {
    return [];
  }

  const changes: PriceChange[] = [];
  const prevByKey = new Map<string, MenuItem>();
  for (const item of previousSnapshot.items) {
    prevByKey.set(normalizeName(item.name), item);
  }

  const nextByKey = new Map<string, MenuItem>();
  for (const item of nextSnapshot.items) {
    nextByKey.set(normalizeName(item.name), item);
  }

  // Check for price changes, new deals, and new items
  for (const [key, nextItem] of nextByKey.entries()) {
    const prevItem = prevByKey.get(key);

    if (!prevItem) {
      changes.push({
        id: `${nextSnapshot.competitorId}-${nextSnapshot.date}-new-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: nextItem.name,
        oldPrice: null,
        newPrice: nextItem.price,
        type: 'new_item',
        date: nextSnapshot.date,
        dealText: nextItem.dealText,
      });
      continue;
    }

    if (
      prevItem.price !== null &&
      nextItem.price !== null &&
      prevItem.price !== nextItem.price
    ) {
      const type = nextItem.price < prevItem.price ? 'price_decrease' : 'price_increase';
      changes.push({
        id: `${nextSnapshot.competitorId}-${nextSnapshot.date}-${type}-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: nextItem.name,
        oldPrice: prevItem.price,
        newPrice: nextItem.price,
        type,
        date: nextSnapshot.date,
        dealText: nextItem.dealText,
      });
    }

    const prevDeal = (prevItem.dealText || '').trim();
    const nextDeal = (nextItem.dealText || '').trim();
    if (nextDeal && nextDeal.toLowerCase() !== prevDeal.toLowerCase()) {
      changes.push({
        id: `${nextSnapshot.competitorId}-${nextSnapshot.date}-deal-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: nextItem.name,
        oldPrice: prevItem.price,
        newPrice: nextItem.price,
        type: 'new_deal',
        date: nextSnapshot.date,
        dealText: nextDeal,
        previousDealText: prevDeal || null,
      });
    }
  }

  // Check for removed items
  for (const [key, prevItem] of prevByKey.entries()) {
    if (!nextByKey.has(key)) {
      changes.push({
        id: `${nextSnapshot.competitorId}-${nextSnapshot.date}-removed-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: prevItem.name,
        oldPrice: prevItem.price,
        newPrice: null,
        type: 'removed_item',
        date: nextSnapshot.date,
        dealText: prevItem.dealText,
      });
    }
  }

  return changes;
}
