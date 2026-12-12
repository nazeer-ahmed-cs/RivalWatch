import type { CheckSnapshot, Competitor, PriceChange, ProductItem, WorkspaceState } from '../src/types.ts';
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
      id: 'demo-zayra-studio',
      name: 'Zayra Studio',
      url: 'https://zayrastudio.example.pk/collections/sale',
    },
    {
      id: 'demo-noor-loom',
      name: 'Noor & Loom Lahore',
      url: 'https://noorandloom.example.pk/collections/lawn-sale',
    },
    {
      id: 'demo-gulmohar-pret',
      name: 'Gulmohar Pret',
      url: 'https://gulmoharpret.example.pk/collections/new-arrivals',
    },
  ];

  const histories: Record<string, Array<{ daysAgo: number; products: ProductItem[] }>> = {
    'demo-zayra-studio': [
      {
        daysAgo: 4,
        products: [
          {
            name: 'Embroidered Lawn 3-Piece',
            productUrl: 'https://zayrastudio.example.pk/products/embroidered-lawn-3pc',
            currentPrice: 18750,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Unstitched Lawn',
          },
          {
            name: 'Printed Cambric Shirt',
            productUrl: 'https://zayrastudio.example.pk/products/printed-cambric-shirt',
            currentPrice: 9450,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Festive Chiffon Ensemble',
            productUrl: 'https://zayrastudio.example.pk/products/festive-chiffon-ensemble',
            currentPrice: 31150,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Formals',
          },
          {
            name: 'Silk Organza Dupatta',
            productUrl: 'https://zayrastudio.example.pk/products/silk-organza-dupatta',
            currentPrice: 7920,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Dupattas',
          },
        ],
      },
      {
        daysAgo: 3,
        products: [
          {
            name: 'Embroidered Lawn 3-Piece',
            productUrl: 'https://zayrastudio.example.pk/products/embroidered-lawn-3pc',
            currentPrice: 15000,
            originalPrice: 18750,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Unstitched Lawn',
          },
          {
            name: 'Printed Cambric Shirt',
            productUrl: 'https://zayrastudio.example.pk/products/printed-cambric-shirt',
            currentPrice: 9450,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Festive Chiffon Ensemble',
            productUrl: 'https://zayrastudio.example.pk/products/festive-chiffon-ensemble',
            currentPrice: 31150,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Formals',
          },
          {
            name: 'Silk Organza Dupatta',
            productUrl: 'https://zayrastudio.example.pk/products/silk-organza-dupatta',
            currentPrice: 7920,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Dupattas',
          },
        ],
      },
      {
        daysAgo: 2,
        products: [
          {
            name: 'Embroidered Lawn 3-Piece',
            productUrl: 'https://zayrastudio.example.pk/products/embroidered-lawn-3pc',
            currentPrice: 13125,
            originalPrice: 18750,
            currency: 'PKR',
            discountPercent: 30,
            category: 'Unstitched Lawn',
          },
          {
            name: 'Printed Cambric Shirt',
            productUrl: 'https://zayrastudio.example.pk/products/printed-cambric-shirt',
            currentPrice: 7560,
            originalPrice: 9450,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Casuals',
          },
          {
            name: 'Festive Chiffon Ensemble',
            productUrl: 'https://zayrastudio.example.pk/products/festive-chiffon-ensemble',
            currentPrice: 31150,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Formals',
          },
          {
            name: 'Pastel Karandi Co-ord',
            productUrl: 'https://zayrastudio.example.pk/products/pastel-karandi-coord',
            currentPrice: 15000,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'New Arrivals',
          },
        ],
      },
      {
        daysAgo: 1,
        products: [
          {
            name: 'Embroidered Lawn 3-Piece',
            productUrl: 'https://zayrastudio.example.pk/products/embroidered-lawn-3pc',
            currentPrice: 11250,
            originalPrice: 18750,
            currency: 'PKR',
            discountPercent: 40,
            category: 'Unstitched Lawn',
          },
          {
            name: 'Printed Cambric Shirt',
            productUrl: 'https://zayrastudio.example.pk/products/printed-cambric-shirt',
            currentPrice: 7560,
            originalPrice: 9450,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Casuals',
          },
          {
            name: 'Festive Chiffon Ensemble',
            productUrl: 'https://zayrastudio.example.pk/products/festive-chiffon-ensemble',
            currentPrice: 24920,
            originalPrice: 31150,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Formals',
          },
          {
            name: 'Pastel Karandi Co-ord',
            productUrl: 'https://zayrastudio.example.pk/products/pastel-karandi-coord',
            currentPrice: 15000,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'New Arrivals',
          },
        ],
      },
      {
        daysAgo: 0,
        products: [
          {
            name: 'Embroidered Lawn 3-Piece',
            productUrl: 'https://zayrastudio.example.pk/products/embroidered-lawn-3pc',
            currentPrice: 11250,
            originalPrice: 18750,
            currency: 'PKR',
            discountPercent: 40,
            category: 'Unstitched Lawn',
          },
          {
            name: 'Printed Cambric Shirt',
            productUrl: 'https://zayrastudio.example.pk/products/printed-cambric-shirt',
            currentPrice: 6615,
            originalPrice: 9450,
            currency: 'PKR',
            discountPercent: 30,
            category: 'Casuals',
          },
          {
            name: 'Festive Chiffon Ensemble',
            productUrl: 'https://zayrastudio.example.pk/products/festive-chiffon-ensemble',
            currentPrice: 24920,
            originalPrice: 31150,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Formals',
          },
          {
            name: 'Pastel Karandi Co-ord',
            productUrl: 'https://zayrastudio.example.pk/products/pastel-karandi-coord',
            currentPrice: 15000,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'New Arrivals',
          },
          {
            name: 'Block-Print Linen Tunic',
            productUrl: 'https://zayrastudio.example.pk/products/block-print-linen-tunic',
            currentPrice: 11680,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'New Arrivals',
          },
        ],
      },
    ],
    'demo-noor-loom': [
      {
        daysAgo: 4,
        products: [
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-lawn-emerald',
            currentPrice: 12780,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-cambric-ivory',
            currentPrice: 15620,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Chikankari 2-Piece Suit',
            productUrl: 'https://noorandloom.example.pk/products/chikankari-2pc-suit',
            currentPrice: 18460,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Pret',
          },
        ],
      },
      {
        daysAgo: 3,
        products: [
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-lawn-emerald',
            currentPrice: 12780,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-cambric-ivory',
            currentPrice: 15620,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Chikankari 2-Piece Suit',
            productUrl: 'https://noorandloom.example.pk/products/chikankari-2pc-suit',
            currentPrice: 13845,
            originalPrice: 18460,
            currency: 'PKR',
            discountPercent: 25,
            category: 'Pret',
          },
        ],
      },
      {
        daysAgo: 2,
        products: [
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-lawn-emerald',
            currentPrice: 9585,
            originalPrice: 12780,
            currency: 'PKR',
            discountPercent: 25,
            category: 'Casuals',
          },
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-cambric-ivory',
            currentPrice: 15620,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Chikankari 2-Piece Suit',
            productUrl: 'https://noorandloom.example.pk/products/chikankari-2pc-suit',
            currentPrice: 13845,
            originalPrice: 18460,
            currency: 'PKR',
            discountPercent: 25,
            category: 'Pret',
          },
        ],
      },
      {
        daysAgo: 1,
        products: [
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-lawn-emerald',
            currentPrice: 9585,
            originalPrice: 12780,
            currency: 'PKR',
            discountPercent: 25,
            category: 'Casuals',
          },
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-cambric-ivory',
            currentPrice: 17040,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Chikankari 2-Piece Suit',
            productUrl: 'https://noorandloom.example.pk/products/chikankari-2pc-suit',
            currentPrice: 12000,
            originalPrice: 18460,
            currency: 'PKR',
            discountPercent: 35,
            category: 'Pret',
          },
        ],
      },
      {
        daysAgo: 0,
        products: [
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-lawn-emerald',
            currentPrice: 9585,
            originalPrice: 12780,
            currency: 'PKR',
            discountPercent: 25,
            category: 'Casuals',
          },
          {
            name: 'Printed',
            productUrl: 'https://noorandloom.example.pk/products/printed-cambric-ivory',
            currentPrice: 17040,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
          {
            name: 'Chikankari 2-Piece Suit',
            productUrl: 'https://noorandloom.example.pk/products/chikankari-2pc-suit',
            currentPrice: 12000,
            originalPrice: 18460,
            currency: 'PKR',
            discountPercent: 35,
            category: 'Pret',
          },
          {
            name: 'Handloom Velvet Shawl',
            productUrl: 'https://noorandloom.example.pk/products/handloom-velvet-shawl',
            currentPrice: 22720,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Winter',
          },
        ],
      },
    ],
    'demo-gulmohar-pret': [
      {
        daysAgo: 4,
        products: [
          {
            name: 'Signature Jacquard 3-Piece',
            productUrl: 'https://gulmoharpret.example.pk/products/signature-jacquard-3pc',
            currentPrice: 7490,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Luxury Pret',
          },
          {
            name: 'Cotton Net Bridal Kurta',
            productUrl: 'https://gulmoharpret.example.pk/products/cotton-net-bridal-kurta',
            currentPrice: null,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Atelier',
          },
          {
            name: 'Daily Lawn Kurti',
            productUrl: 'https://gulmoharpret.example.pk/products/daily-lawn-kurti',
            currentPrice: 3290,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
        ],
      },
      {
        daysAgo: 3,
        products: [
          {
            name: 'Signature Jacquard 3-Piece',
            productUrl: 'https://gulmoharpret.example.pk/products/signature-jacquard-3pc',
            currentPrice: 7490,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Luxury Pret',
          },
          {
            name: 'Cotton Net Bridal Kurta',
            productUrl: 'https://gulmoharpret.example.pk/products/cotton-net-bridal-kurta',
            currentPrice: null,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Atelier',
          },
          {
            name: 'Daily Lawn Kurti',
            productUrl: 'https://gulmoharpret.example.pk/products/daily-lawn-kurti',
            currentPrice: 3290,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
        ],
      },
      {
        daysAgo: 2,
        products: [
          {
            name: 'Signature Jacquard 3-Piece',
            productUrl: 'https://gulmoharpret.example.pk/products/signature-jacquard-3pc',
            currentPrice: 5990,
            originalPrice: 7490,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Luxury Pret',
          },
          {
            name: 'Cotton Net Bridal Kurta',
            productUrl: 'https://gulmoharpret.example.pk/products/cotton-net-bridal-kurta',
            currentPrice: null,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Atelier',
          },
          {
            name: 'Daily Lawn Kurti',
            productUrl: 'https://gulmoharpret.example.pk/products/daily-lawn-kurti',
            currentPrice: 3290,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Casuals',
          },
        ],
      },
      {
        daysAgo: 1,
        products: [
          {
            name: 'Signature Jacquard 3-Piece',
            productUrl: 'https://gulmoharpret.example.pk/products/signature-jacquard-3pc',
            currentPrice: 5990,
            originalPrice: 7490,
            currency: 'PKR',
            discountPercent: 20,
            category: 'Luxury Pret',
          },
          {
            name: 'Cotton Net Bridal Kurta',
            productUrl: 'https://gulmoharpret.example.pk/products/cotton-net-bridal-kurta',
            currentPrice: null,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Atelier',
          },
        ],
      },
      {
        daysAgo: 0,
        products: [
          {
            name: 'Signature Jacquard 3-Piece',
            productUrl: 'https://gulmoharpret.example.pk/products/signature-jacquard-3pc',
            currentPrice: 5243,
            originalPrice: 7490,
            currency: 'PKR',
            discountPercent: 30,
            category: 'Luxury Pret',
          },
          {
            name: 'Cotton Net Bridal Kurta',
            productUrl: 'https://gulmoharpret.example.pk/products/cotton-net-bridal-kurta',
            currentPrice: null,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'Atelier',
          },
          {
            name: 'Zari Organza Eid Pret',
            productUrl: 'https://gulmoharpret.example.pk/products/zari-organza-eid-pret',
            currentPrice: 8950,
            originalPrice: null,
            currency: 'PKR',
            discountPercent: null,
            category: 'New Arrivals',
          },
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
        products: dayEntry.products,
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
    'Zayra Studio escalated its sale—Printed Cambric Shirt moved from 20% to 30% off (PKR 6,615, was PKR 9,450) alongside a new Block-Print Linen Tunic at PKR 11,680; consider a weekend flash offer on your matching casual shirts. Gulmohar Pret deepened Signature Jacquard 3-Piece from 20% to 30% off (PKR 5,243, was PKR 7,490) and added Zari Organza Eid Pret at PKR 8,950—spotlight your unstitched luxury line early. Noor & Loom Lahore introduced Handloom Velvet Shawl at PKR 22,720 while holding Casuals at 25% off.';

  return {
    profile: {
      name: 'Sadaf Atelier',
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
