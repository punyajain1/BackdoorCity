import fs from 'fs';
import path from 'path';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

interface DiscoverySpot {
  name: string;
  area: string;
  city: string;
  category: string;
  categories?: string[];
  submitterEmail?: string;
  description?: string | null;
  locationUrl?: string | null;
  time?: string | null;
  price?: string | null;
  entryFeeFromINR?: number | null;
  submitterHandle?: string | null;
  tags?: string[];
  sourceSection?: string;
}

function normalizeName(str: string): string {
  return str
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, '-')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function normalizeCategoryName(raw?: string | null): string {
  const clean = (raw || '').trim().toLowerCase();
  if (!clean) return 'Hidden Gems';
  if (clean.includes('derink') || clean.includes('drink')) return 'Drinks?';
  if (clean.includes('coff') || clean.includes('cafe')) return 'Coffee';
  if (clean.includes('food')) return 'Food';
  if (clean.includes('gedi')) return 'Gedi Routes';
  if (clean.includes('date')) return 'Date Plans';
  if (clean.includes('hidden')) return 'Hidden Gems';
  return raw!.trim();
}

function resolvePrice(spot: DiscoverySpot): string | null {
  if (spot.price && spot.price.trim()) return spot.price.trim();
  if (spot.entryFeeFromINR === 0) return 'Free';
  if (typeof spot.entryFeeFromINR === 'number') {
    if (spot.entryFeeFromINR < 200) return '₹ under 200';
    if (spot.entryFeeFromINR <= 700) return '₹₹ 200–700';
    if (spot.entryFeeFromINR <= 2000) return '₹₹₹ 700–2000';
    return '₹₹₹₹ 2000+';
  }
  return null;
}

async function main() {
  const jsonPath = path.resolve(__dirname, '../../backdoorcity-discovery-combined-2026-12-09.json');
  const raw = fs.readFileSync(jsonPath, 'utf8');
  const parsed = JSON.parse(raw) as { spots: DiscoverySpot[] };
  const items = parsed.spots || [];

  const [cities, categories, existingSpots] = await Promise.all([
    prisma.city.findMany(),
    prisma.category.findMany(),
    prisma.spot.findMany({ select: { id: true, name: true, cityId: true } }),
  ]);

  const cityMap = new Map(cities.map((c) => [c.name.trim().toLowerCase(), c]));
  const catMap = new Map(categories.map((c) => [c.name.trim().toLowerCase(), c]));

  const existingByCity = new Set(
    existingSpots.map((s) => `${s.cityId}:${normalizeName(s.name)}`)
  );

  let inserted = 0;
  let skippedDuplicate = 0;
  let skippedInvalid = 0;

  for (const item of items) {
    const city = cityMap.get((item.city || '').trim().toLowerCase());
    if (!city) {
      console.warn(`Skipping "${item.name}": city "${item.city}" not found in DB.`);
      skippedInvalid++;
      continue;
    }

    const dedupeKey = `${city.id}:${normalizeName(item.name)}`;
    if (existingByCity.has(dedupeKey)) {
      skippedDuplicate++;
      continue;
    }

    const rawCatList = Array.isArray(item.categories) && item.categories.length > 0
      ? item.categories
      : [item.category];

    const resolvedCatIds: string[] = [];
    const seenCatIds = new Set<string>();
    for (const rawCat of rawCatList) {
      const normalized = normalizeCategoryName(rawCat);
      const matched = catMap.get(normalized.toLowerCase());
      if (matched && !seenCatIds.has(matched.id)) {
        seenCatIds.add(matched.id);
        resolvedCatIds.push(matched.id);
      }
    }

    if (resolvedCatIds.length === 0) {
      console.warn(`Skipping "${item.name}": no matching category found for ${JSON.stringify(rawCatList)}.`);
      skippedInvalid++;
      continue;
    }

    const handle = item.submitterHandle?.trim()
      ? item.submitterHandle.trim().startsWith('@')
        ? item.submitterHandle.trim()
        : `@${item.submitterHandle.trim()}`
      : null;

    await prisma.spot.create({
      data: {
        name: item.name.trim(),
        area: item.area.trim(),
        locationUrl: item.locationUrl?.trim() || null,
        cityId: city.id,
        categoryId: resolvedCatIds[0],
        categories: {
          connect: resolvedCatIds.map((id) => ({ id })),
        },
        time: item.time?.trim() || null,
        price: resolvePrice(item),
        description: item.description?.trim() || null,
        submitterEmail: item.submitterEmail?.trim() || 'bot@backdoorcity.in',
        submitterHandle: handle,
        verified: false,
        tags: Array.isArray(item.tags) ? item.tags.map((t) => t.trim()).filter(Boolean) : [],
      },
    });

    existingByCity.add(dedupeKey);
    inserted++;
  }

  const totalSpotsAfter = await prisma.spot.count();
  console.log(
    JSON.stringify(
      {
        processed: items.length,
        inserted,
        skippedDuplicate,
        skippedInvalid,
        totalSpotsInDb: totalSpotsAfter,
      },
      null,
      2
    )
  );
}

main()
  .catch((err) => {
    console.error('Discovery import failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
