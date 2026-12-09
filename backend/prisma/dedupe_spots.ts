import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';

dotenv.config();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

function normalizeText(str?: string | null): string {
  return (str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[—–]/g, '-')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function getBaseName(name: string): string {
  // Strip branch/location suffix after em-dash, en-dash, or spaced hyphen
  const split = name.split(/\s*[—–]\s*|\s+-\s+/)[0] || name;
  return normalizeText(split);
}

function extractPlaceKey(locationUrl?: string | null): string | null {
  if (!locationUrl) return null;
  try {
    const u = new URL(locationUrl);
    const placeId = u.searchParams.get('query_place_id');
    if (placeId) return `place_id:${placeId}`;
    const cid = u.searchParams.get('cid');
    if (cid) return `cid:${cid}`;
    return `url:${u.origin}${u.pathname}${u.search}`.toLowerCase();
  } catch {
    return locationUrl.trim().toLowerCase();
  }
}

async function main() {
  const apply = process.argv.includes('--apply');

  const spots = await prisma.spot.findMany({
    include: {
      city: true,
      _count: { select: { votes: true, reviews: true } },
    },
    orderBy: { createdAt: 'asc' }, // oldest first
  });

  // Union-Find over spot indices to group duplicates in the same city
  const parent = spots.map((_, i) => i);
  const find = (x: number): number => (parent[x] === x ? x : (parent[x] = find(parent[x])));
  const union = (a: number, b: number) => {
    const ra = find(a);
    const rb = find(b);
    if (ra !== rb) parent[rb] = ra;
  };

  for (let i = 0; i < spots.length; i++) {
    for (let j = i + 1; j < spots.length; j++) {
      const a = spots[i];
      const b = spots[j];
      if (a.cityId !== b.cityId) continue;

      const normA = normalizeText(a.name);
      const normB = normalizeText(b.name);
      const baseA = getBaseName(a.name);
      const baseB = getBaseName(b.name);
      const areaA = normalizeText(a.area);
      const areaB = normalizeText(b.area);
      const placeA = extractPlaceKey(a.locationUrl);
      const placeB = extractPlaceKey(b.locationUrl);

      const sameOrOverlappingArea =
        areaA === areaB || areaA.includes(areaB) || areaB.includes(areaA);

      const exactNameMatch = normA === normB;
      const samePlaceId =
        Boolean(placeA && placeB && placeA === placeB && (placeA.startsWith('place_id:') || placeA.startsWith('cid:')));
      const sameBaseAndArea = baseA.length >= 4 && baseA === baseB && sameOrOverlappingArea;

      // Prefix match in the same area (e.g. "Perch" vs "Perch Wine & Coffee Bar" in Khan Market)
      const isPrefixInSameArea =
        sameOrOverlappingArea &&
        normA.length >= 5 &&
        normB.length >= 5 &&
        (normA.startsWith(normB + ' ') || normB.startsWith(normA + ' '));

      // Specific known near-duplicates in same area (e.g. "Sikkim House" vs "New Sikkim House", "India Gate Drive" vs "Around India Gate")
      const strippedA = normA.replace(/\b(new|around|drive|to|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const strippedB = normB.replace(/\b(new|around|drive|to|the)\b/g, ' ').replace(/\s+/g, ' ').trim();
      const sameCoreInSameArea =
        sameOrOverlappingArea &&
        strippedA.length >= 5 &&
        strippedA === strippedB;

      if (exactNameMatch || samePlaceId || sameBaseAndArea || isPrefixInSameArea || sameCoreInSameArea) {
        union(i, j);
      }
    }
  }

  const groupsMap = new Map<number, typeof spots>();
  for (let i = 0; i < spots.length; i++) {
    const root = find(i);
    const list = groupsMap.get(root) || [];
    list.push(spots[i]);
    groupsMap.set(root, list);
  }

  const dupGroups = Array.from(groupsMap.values()).filter((g) => g.length > 1);

  console.log(`Total spots checked: ${spots.length}`);
  console.log(`Duplicate groups found: ${dupGroups.length}`);

  const idsToDelete: string[] = [];

  for (const group of dupGroups) {
    // Sort ascending by createdAt (oldest first); keep the newest (last)
    group.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    const keep = group[group.length - 1];
    const older = group.slice(0, -1);

    console.log(`\n--- Group (${keep.city.name}) ---`);
    console.log(
      `  KEEP (newest): ${keep.name} | ${keep.area} | created=${keep.createdAt.toISOString()} | votes=${keep._count.votes} | reviews=${keep._count.reviews} | desc=${(keep.description || '').slice(0, 70)}`
    );
    for (const o of older) {
      idsToDelete.push(o.id);
      console.log(
        `  DELETE (older): ${o.name} | ${o.area} | created=${o.createdAt.toISOString()} | votes=${o._count.votes} | reviews=${o._count.reviews} | desc=${(o.description || '').slice(0, 70)} | id=${o.id}`
      );
    }
  }

  if (apply && idsToDelete.length > 0) {
    await prisma.$transaction([
      prisma.review.deleteMany({ where: { spotId: { in: idsToDelete } } }),
      prisma.vote.deleteMany({ where: { spotId: { in: idsToDelete } } }),
      prisma.spot.deleteMany({ where: { id: { in: idsToDelete } } }),
    ]);
    const remaining = await prisma.spot.count();
    console.log(`\nDeleted ${idsToDelete.length} older duplicate(s). Remaining spots in DB: ${remaining}`);
  } else if (!apply) {
    console.log(`\nDry run complete. Run with --apply to delete ${idsToDelete.length} older duplicate(s).`);
  }
}

main()
  .catch((err) => {
    console.error('Dedupe check failed:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
