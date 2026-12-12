import type { CheckSnapshot, MenuItem, PriceChange } from '../src/types.ts';

export function normalizeItemName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^\w\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function diffSnapshots(
  previousSnapshot: CheckSnapshot | undefined,
  nextSnapshot: CheckSnapshot
): PriceChange[] {
  if (!previousSnapshot) {
    return [];
  }

  const changes: PriceChange[] = [];
  const prevByKey = new Map<string, MenuItem>();
  for (const item of previousSnapshot.items) {
    const key = normalizeItemName(item.name);
    if (key) prevByKey.set(key, item);
  }

  const nextByKey = new Map<string, MenuItem>();
  for (const item of nextSnapshot.items) {
    const key = normalizeItemName(item.name);
    if (key) nextByKey.set(key, item);
  }

  const changeDate = nextSnapshot.capturedAt;

  // 1. New items & Price increases/decreases
  for (const [key, nextItem] of nextByKey.entries()) {
    const prevItem = prevByKey.get(key);

    if (!prevItem) {
      changes.push({
        id: `${nextSnapshot.id}-new-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: nextItem.name,
        category: nextItem.category || 'Menu',
        type: 'new_item',
        oldPrice: null,
        newPrice: nextItem.price,
        date: changeDate,
      });
      continue;
    }

    // Only compare prices when BOTH are non-null (never treat null as 0)
    if (
      prevItem.price !== null &&
      nextItem.price !== null &&
      prevItem.price !== nextItem.price
    ) {
      const type = nextItem.price < prevItem.price ? 'price_decrease' : 'price_increase';
      changes.push({
        id: `${nextSnapshot.id}-${type}-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: nextItem.name,
        category: nextItem.category || prevItem.category || 'Menu',
        type,
        oldPrice: prevItem.price,
        newPrice: nextItem.price,
        date: changeDate,
      });
    }
  }

  // 2. Removed items
  for (const [key, prevItem] of prevByKey.entries()) {
    if (!nextByKey.has(key)) {
      changes.push({
        id: `${nextSnapshot.id}-removed-${key.replace(/\s+/g, '-')}`,
        competitor: nextSnapshot.competitorName,
        competitorId: nextSnapshot.competitorId,
        item: prevItem.name,
        category: prevItem.category || 'Menu',
        type: 'removed_item',
        oldPrice: prevItem.price,
        newPrice: null,
        date: changeDate,
      });
    }
  }

  return changes;
}
