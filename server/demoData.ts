import type { Competitor, DailySnapshot, MenuItem, PriceChange, WorkspaceState } from '../src/types.ts';
import { diffSnapshots } from './diffEngine.ts';

function daysAgoDateString(daysAgo: number): string {
  const date = new Date();
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

function daysAgoIsoTimestamp(daysAgo: number, hourOffset = 10): string {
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
      url: 'https://sizzlecrunch.pk/gulberg-menu',
    },
    {
      id: 'demo-cheezy-slice',
      name: 'Cheezy Slice Gulberg',
      url: 'https://cheezyslice.pk/menu-deals',
    },
    {
      id: 'demo-firewood-kitchen',
      name: 'Firewood Kitchen',
      url: 'https://firewoodkitchen.pk/menu',
    },
  ];

  // 5 days of realistic menu histories (day 4 ago -> day 0 today)
  const histories: Record<string, Array<{ daysAgo: number; items: MenuItem[] }>> = {
    'demo-sizzle-crunch': [
      {
        daysAgo: 4,
        items: [
          { name: 'Classic Zinger Burger', price: 699, dealText: null, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, dealText: null, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 520, dealText: null, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, dealText: null, category: 'Wraps' },
          { name: 'Mint Margarita Pitcher', price: 780, dealText: null, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Classic Zinger Burger', price: 699, dealText: null, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, dealText: null, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, dealText: null, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, dealText: null, category: 'Wraps' },
          { name: 'Mint Margarita Pitcher', price: 780, dealText: null, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Classic Zinger Burger', price: 699, dealText: null, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, dealText: null, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, dealText: null, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, dealText: null, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, dealText: 'Served with garlic dip', category: 'Sides' },
          { name: 'Mint Margarita Pitcher', price: 780, dealText: null, category: 'Drinks' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Classic Zinger Burger', price: 699, dealText: null, category: 'Burgers' },
          { name: 'Double Smash Beef Burger', price: 1090, dealText: null, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, dealText: null, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, dealText: null, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, dealText: 'Served with garlic dip', category: 'Sides' },
        ],
      },
      {
        daysAgo: 0,
        items: [
          {
            name: 'Classic Zinger Burger',
            price: 599,
            dealText: 'Weekday Lunch Combo: includes regular fries & drink',
            category: 'Burgers',
          },
          { name: 'Double Smash Beef Burger', price: 1090, dealText: null, category: 'Burgers' },
          { name: 'Loaded Cheese Fries', price: 580, dealText: null, category: 'Sides' },
          { name: 'Crispy Chicken Wrap', price: 620, dealText: null, category: 'Wraps' },
          { name: 'Nashville Hot Tenders', price: 790, dealText: 'Served with garlic dip', category: 'Sides' },
        ],
      },
    ],
    'demo-cheezy-slice': [
      {
        daysAgo: 4,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, dealText: null, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1490, dealText: null, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, dealText: null, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, dealText: '2 Large Pizzas + 1.5L Drink', category: 'Deals' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, dealText: null, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1490, dealText: null, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, dealText: null, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, dealText: '2 Large Pizzas + 1.5L Drink', category: 'Deals' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Crown Crust Large Pizza', price: 2190, dealText: null, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, dealText: null, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, dealText: null, category: 'Sides' },
          { name: 'Family Feast Box', price: 3490, dealText: '2 Large Pizzas + 1.5L Drink', category: 'Deals' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Crown Crust Large Pizza', price: 1950, dealText: null, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, dealText: null, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, dealText: null, category: 'Sides' },
          {
            name: 'Family Feast Box',
            price: 3490,
            dealText: '2 Large Pizzas + 6 Garlic Knots + 1.5L Drink',
            category: 'Deals',
          },
        ],
      },
      {
        daysAgo: 0,
        items: [
          { name: 'Crown Crust Large Pizza', price: 1950, dealText: null, category: 'Pizza' },
          { name: 'Behari Kabab Medium Pizza', price: 1590, dealText: null, category: 'Pizza' },
          { name: 'Stuffed Garlic Bread', price: 490, dealText: null, category: 'Sides' },
          {
            name: 'Family Feast Box',
            price: 3490,
            dealText: '2 Large Pizzas + 6 Garlic Knots + 1.5L Drink',
            category: 'Deals',
          },
          {
            name: 'Midnight Duo Slice Deal',
            price: 1150,
            dealText: '2 Monster Slices + 2 Drinks after 11 PM',
            category: 'Deals',
          },
        ],
      },
    ],
    'demo-firewood-kitchen': [
      {
        daysAgo: 4,
        items: [
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, dealText: null, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 950, dealText: null, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, dealText: null, category: 'Sides' },
          { name: 'Woodfired Margherita', price: 1390, dealText: null, category: 'Pizza' },
        ],
      },
      {
        daysAgo: 3,
        items: [
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, dealText: null, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 950, dealText: null, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, dealText: null, category: 'Sides' },
          { name: 'Woodfired Margherita', price: 1390, dealText: null, category: 'Pizza' },
        ],
      },
      {
        daysAgo: 2,
        items: [
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, dealText: null, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, dealText: null, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, dealText: null, category: 'Sides' },
          { name: 'Woodfired Margherita', price: 1390, dealText: null, category: 'Pizza' },
        ],
      },
      {
        daysAgo: 1,
        items: [
          { name: 'Smoky Peri-Peri Half Chicken', price: 1250, dealText: null, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, dealText: null, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, dealText: null, category: 'Sides' },
          { name: 'Woodfired Margherita', price: 1390, dealText: null, category: 'Pizza' },
        ],
      },
      {
        daysAgo: 0,
        items: [
          { name: 'Smoky Peri-Peri Half Chicken', price: 1180, dealText: null, category: 'Grill' },
          { name: 'Grilled Chicken Panini', price: 1050, dealText: null, category: 'Sandwiches' },
          { name: 'Truffle Parmesan Fries', price: 650, dealText: null, category: 'Sides' },
          { name: 'Woodfired Margherita', price: 1390, dealText: null, category: 'Pizza' },
        ],
      },
    ],
  };

  const snapshots: DailySnapshot[] = [];
  const allChanges: PriceChange[] = [];

  for (const comp of competitorsBase) {
    const compHistory = histories[comp.id] ?? [];
    let prevSnap: DailySnapshot | undefined;

    for (const dayEntry of compHistory) {
      const snap: DailySnapshot = {
        competitorId: comp.id,
        competitorName: comp.name,
        date: daysAgoDateString(dayEntry.daysAgo),
        capturedAt: daysAgoIsoTimestamp(dayEntry.daysAgo, 11),
        items: dayEntry.items,
        sourceTitle: `${comp.name} — Menu & Deals`,
      };
      snapshots.push(snap);

      const dayDiffs = diffSnapshots(prevSnap, snap);
      allChanges.push(...dayDiffs);
      prevSnap = snap;
    }
  }

  // Sort newest changes first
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
    'Sizzle & Crunch dropped their Classic Zinger Burger from Rs. 699 to Rs. 599 with a weekday lunch combo—counter with a limited-time burger + drink lunch bundle at Rs. 649. Cheezy Slice cut Crown Crust Large from Rs. 2,190 to Rs. 1,950 and launched a Midnight Duo Slice Deal at Rs. 1,150; promote your signature large pizza on late-night delivery apps. Firewood Kitchen trimmed Smoky Peri-Peri Half Chicken to Rs. 1,180 after raising Grilled Chicken Panini to Rs. 1,050—hold your sandwich prices steady and spotlight value platters.';

  return {
    profile: {
      name: 'Hearth & Crust',
      city: 'Gulberg, Lahore',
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
