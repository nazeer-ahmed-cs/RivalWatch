const IMAGE_BASE = 'https://images.unsplash.com';

const FASHION_IDS = [
  'photo-1483985988355-763728e1935b',
  'photo-1490481651871-ab68de25d43d',
  'photo-1445205170230-053b83016050',
  'photo-1469334031218-e382a71b716b',
  'photo-1441984904996-e0b6ba687e04',
  'photo-1523381210434-271e8be1f52b',
  'photo-1539109136881-3be0616acf4b',
  'photo-1496747611176-843222e1e57c',
  'photo-1487222477894-8943e31ef7b2',
  'photo-1515886657613-9f3515b0c78f',
  'photo-1485462537746-965f33f7f6a7',
  'photo-1509631179647-0177331693ae',
  'photo-1495121605193-b116b5b9c5fe',
  'photo-1529139574466-a303027c1d8b',
  'photo-1492707892479-7bc8d5a4ee93',
  'photo-1558769132-cb1aea458c5e',
  'photo-1485968579580-b6d095142e6e',
  'photo-1551232864-3f0890e580d9',
  'photo-1524504388940-b1c1722653e1',
  'photo-1595777457583-95e059d581b8',
];

const CATEGORY_IMAGES: Record<string, string[]> = {
  'Unstitched Lawn': ['photo-1523381210434-271e8be1f52b', 'photo-1483985988355-763728e1935b'],
  Lawn: ['photo-1523381210434-271e8be1f52b', 'photo-1558769132-cb1aea458c5e'],
  Casuals: ['photo-1490481651871-ab68de25d43d', 'photo-1485968579580-b6d095142e6e'],
  Pret: ['photo-1539109136881-3be0616acf4b', 'photo-1496747611176-843222e1e57c'],
  'Luxury Pret': ['photo-1469334031218-e382a71b716b', 'photo-1551232864-3f0890e580d9'],
  Formals: ['photo-1595777457583-95e059d581b8', 'photo-1515886657613-9f3515b0c78f'],
  Dupattas: ['photo-1495121605193-b116b5b9c5fe', 'photo-1487222477894-8943e31ef7b2'],
  Winter: ['photo-1524504388940-b1c1722653e1', 'photo-1492707892479-7bc8d5a4ee93'],
  Atelier: ['photo-1441984904996-e0b6ba687e04', 'photo-1485462537746-965f33f7f6a7'],
  'New Arrivals': ['photo-1509631179647-0177331693ae', 'photo-1529139574466-a303027c1d8b'],
};

const ACCENTS = ['#881337', '#a8843f', '#9f1239', '#7c2d12', '#4c1d24', '#6d0e2b'];

function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash << 5) - hash + value.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

function buildUrl(id: string, width: number, height?: number): string {
  const params = new URLSearchParams({
    auto: 'format',
    fit: 'crop',
    w: String(width),
    q: '72',
  });
  if (height) params.set('h', String(height));
  return `${IMAGE_BASE}/${id}?${params.toString()}`;
}

export function fashionImageById(id: string, width = 600, height?: number): string {
  return buildUrl(id, width, height);
}

export function productImage(
  name: string,
  category: string | null | undefined,
  width = 96,
  height = 120
): string {
  const pool = (category && CATEGORY_IMAGES[category]) || FASHION_IDS;
  const id = pool[hashString(`${name}|${category ?? ''}`) % pool.length];
  return buildUrl(id, width, height);
}

export function brandCover(name: string, width = 640, height = 320): string {
  const id = FASHION_IDS[hashString(`brand|${name}`) % FASHION_IDS.length];
  return buildUrl(id, width, height);
}

export function heroImage(index: number, width = 460, height = 560): string {
  const id = FASHION_IDS[(index * 7 + 3) % FASHION_IDS.length];
  return buildUrl(id, width, height);
}

const AVATAR_CLASSES = [
  'bg-[#881337] text-white',
  'bg-emerald-800 text-white',
  'bg-indigo-900 text-white',
  'bg-amber-800 text-white',
  'bg-teal-800 text-white',
  'bg-rose-900 text-white',
  'bg-slate-800 text-white',
  'bg-purple-900 text-white',
] as const;

export function brandAvatarClasses(name: string): string {
  const normalized = name.trim().toLowerCase();
  return AVATAR_CLASSES[hashString(normalized) % AVATAR_CLASSES.length];
}

export function brandAccent(name: string): string {
  return ACCENTS[hashString(name) % ACCENTS.length];
}

export function brandMonogram(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'RW';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}
