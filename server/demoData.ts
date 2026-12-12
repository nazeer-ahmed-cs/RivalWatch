import type { CheckSnapshot, Competitor, MenuItem, PriceChange, WorkspaceState } from '../src/types.ts';
import { diffSnapshots } from './diffEngine.ts';

function daysAgoDateString(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function daysAgoIsoTimestamp(daysAgo: number, hourOffset = 11): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  date.setUTCHours(hourOffset, 15, 0, 0);
  return date.toISOString();
}

export function buildDemoWorkspace(): WorkspaceState {
  const competitorsBase: Array<{ id: string; name: string; url: string }> = [
    {
      id: 'demo-sizzle-crunch',
      name: 'Sizzle & Crunch Burger Co.',
      url: 'https://sizzlecrunch.example.pk/gulberg-menu',
    },
    {
      id: 'demo-cheezy-slice',
      name: 'Cheezy Slice Gulberg',
      url: 'https://cheezyslice.example.pk/menu',
    },
    {
      id: 'demo-lahore-bistro',
      name: 'MM Alam Bistro & Grill',
      url: 'https://mmalambistro.example.pk/menu',
    },
  ];

  // 5 days of realistic menu histories for 3 fictional Lahore restaurants
  const histories: Record<string, Array<{ daysAgo: number; items: MenuItem[] }>> = {
    'demo-sizzle-crunch': [
      {
        daysAgo: 4,
        items: [
          { name: 'Zinger Burger', price: 699, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 520, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, category: 'Wraps' },
          { name: 'Mint Margarita Pitcher', price: 780, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Zinger Burger', price: 699, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, category: 'Wraps' },
          { name: 'Mint Margarita Pitcher', price: 780, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Zinger Burger', price: 699, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, category: 'Sides' },
          { name: 'Mint Margarita Pitcher', price: 780, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Zinger Burger', price: 699, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, category: 'Sides' },
        ],
      },
      {
        daysAgo: 0,
        items: [
          { name: 'Zinger Burger', price: 599, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, category: 'Sides' },
        ],
      },
    ],
    'demo-cheezy-slice': [
      {
        daysAgo: 4,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1490, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, category: 'Deals' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1490, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, category: 'Deals' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, category: 'Deals' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Crown Crust Large Pizza', price: 1950, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, category: 'Deals' },
        ],
      },
      {
        daysAgo: 0,
        items: [
          { name: 'Crown Crust Large Pizza', price: 1950, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, category: 'Deals' },
          { name: 'Midnight Duo Slice Deal', price: 1150, category: 'Deals' },
        ],
      },
    ],
    'demo-lahore-bistro': [
      {
        daysAgo: 4,
        items: [
          { name: 'Basil Pesto Pasta', price: null, category: 'Pasta' },
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 950, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, category: 'Sides' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Basil Pesto Pasta', price: null, category: 'Pasta' },
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 950, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, category: 'Sides' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Basil Pesto Pasta', price: null, category: 'Pasta' },
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, category: 'Sides' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Basil Pesto Pasta', price: null, category: 'Pasta' },
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, category: 'Sides' },
          { name: 'Chef Seasonal Risotto', price: null, category: 'Mains' },
        ],
      },
      {
        daysAgo: 0,
        items: [
          { name: 'Basil Pesto Pasta', price: null, category: 'Pasta' },
          { name: 'Smoky Peri-Peri Half Chicken', price: 1180, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, category: 'Sides' },
          { name: 'Chef Seasonal Risotto', price: null, category: 'Mains' },
        ],
      },
    ],
  };

  const snapshots: CheckSnapshot[] = [];
  const allChanges: PriceChange[] = [];

  for (const comp of competitorsBase) {
    const compHistory = histories[comp.id] ?? [];
    let prevSnap: CheckSnapshot | undefined;

    for (const dayEntry of compHistory) {
      const dateStr = daysAgoDateString(dayEntry.daysAgo);
      const capturedAt = daysAgoIsoTimestamp(dayEntry.daysAgo, 11);
      const snap: CheckSnapshot = {
        id: `${comp.id}-${dateStr}`,
        competitorId: comp.id,
        competitorName: comp.name,
        date: dateStr,
        capturedAt,
        items: dayEntry.items,
      };
      snapshots.push(snap);

      const dayDiffs = diffSnapshots(prevSnap, snap);
      allChanges.push(...dayDiffs);
      prevSnap = snap;
    }
  }

  allChanges.sort((a, b) => b.date.localeCompare(a.date));

  const competitors: Competitor[] = competitorsBase.map((comp) => {
    const compChanges = allChanges.filter((c) => c.competitorId === comp.id);
    return {
      id: comp.id,
      name: comp.name,
      url: comp.url,
      lastCheckedAt: daysAgoIsoTimestamp(0, 11),
      lastError: null,
      changeCount: compChanges.length,
    };
  });

  const digestSummary =
    'Sizzle & Crunch dropped Zinger Burger from Rs. 699 to Rs. 599—consider launching a weekday lunch combo. Cheezy Slice reduced Crown Crust Large Pizza from Rs. 2,190 to Rs. 1,950 and added Midnight Duo Slice Deal at Rs. 1,150; feature a late-night pizza bundle on delivery apps. MM Alam Bistro trimmed Smoky Peri-Peri Half Chicken from Rs. 1,250 to Rs. 1,180 after raising Grilled Chicken Panini to Rs. 1,050—hold your sandwich prices steady and highlight grill value.';

  return {
    profile: {
      name: 'Hearth & Crust',
      city: 'Lahore',
    },
    competitors,
    snapshots,
    changes: allChanges,
    digest: {
      summary: digestSummary,
      generatedAt: daysAgoIsoTimestamp(0, 11),
      changeCount: allChanges.length,
    },
    isDemo: true,
  };
}
