import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClerkClient, verifyToken } from '@clerk/backend';

dotenv.config();

const app = express();

const pool = new Pool({ connectionString: process.env.DATABASE_URL });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });

const port = process.env.PORT ? parseInt(process.env.PORT, 10) : 3001;

app.use(cors());
app.use(express.json());

// Basic health check route
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', message: 'Backend is running' });
});

// Get all cities
app.get('/api/cities', async (req, res) => {
  try {
    const cities = await prisma.city.findMany({
      include: {
        _count: { select: { spots: true } }
      }
    });

    res.json(cities);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Get all categories
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await prisma.category.findMany();
    // In a real app you might want spot counts per category relative to a city
    res.json(categories);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

function normalizeCategoryIds(categoryIds?: unknown, categoryId?: unknown): string[] {
  const seen = new Set<string>();
  const result: string[] = [];

  if (Array.isArray(categoryIds)) {
    for (const id of categoryIds) {
      const s = String(id ?? '').trim();
      if (s && !seen.has(s)) {
        seen.add(s);
        result.push(s);
      }
    }
  }

  if (categoryId !== undefined && categoryId !== null) {
    const s = String(categoryId).trim();
    if (s && !seen.has(s)) {
      seen.add(s);
      result.push(s);
    }
  }

  return result;
}

function formatSpot<T extends { category?: any; categories?: any[]; _count?: { votes?: number; reviews?: number } }>(s: T) {
  const seen = new Set<string>();
  const mergedCategories: any[] = [];

  if (s.category && s.category.id) {
    seen.add(s.category.id);
    mergedCategories.push(s.category);
  }
  if (Array.isArray(s.categories)) {
    for (const cat of s.categories) {
      if (cat && cat.id && !seen.has(cat.id)) {
        seen.add(cat.id);
        mergedCategories.push(cat);
      }
    }
  }

  return {
    ...s,
    category: mergedCategories[0] ?? s.category,
    categories: mergedCategories,
    votes: s._count?.votes ?? 0,
    ...(s._count?.reviews !== undefined ? { reviewCount: s._count.reviews } : {}),
  };
}

// Fetch spots, optionally filtered by cityId and categoryId
app.get('/api/spots', async (req, res) => {
  try {
    const { cityId, categoryId } = req.query;

    const whereClause: any = {};
    if (cityId) whereClause.cityId = String(cityId);
    if (categoryId) {
      whereClause.OR = [
        { categoryId: String(categoryId) },
        { categories: { some: { id: String(categoryId) } } },
      ];
    }

    const spots = await prisma.spot.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' },
      include: {
        reviews: {
          orderBy: { createdAt: 'desc' },
        },
        category: true,
        categories: true,
        city: true,
        _count: { select: { votes: true } }
      },
    });

    const formatted = spots.map(formatSpot);

    res.json(formatted);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

// Community feed endpoint: supports new & old additions, top voted, most discussed, filtering & pagination
app.get('/api/feed', async (req, res) => {
  try {
    const {
      sort = 'newest',
      cityId,
      categoryId,
      search,
      limit = '25',
      offset = '0',
    } = req.query;

    const take = Math.min(Math.max(parseInt(String(limit), 10) || 25, 1), 100);
    const skip = Math.max(parseInt(String(offset), 10) || 0, 0);

    const andFilters: any[] = [];
    if (cityId && String(cityId) !== 'all') {
      andFilters.push({ cityId: String(cityId) });
    }
    if (categoryId && String(categoryId) !== 'all') {
      andFilters.push({
        OR: [
          { categoryId: String(categoryId) },
          { categories: { some: { id: String(categoryId) } } },
        ],
      });
    }
    if (search && String(search).trim()) {
      const q = String(search).trim();
      andFilters.push({
        OR: [
          { name: { contains: q, mode: 'insensitive' } },
          { area: { contains: q, mode: 'insensitive' } },
          { description: { contains: q, mode: 'insensitive' } },
          { submitterHandle: { contains: q, mode: 'insensitive' } },
        ],
      });
    }

    const whereClause: any = andFilters.length > 0 ? { AND: andFilters } : {};

    let orderBy: any = { createdAt: 'desc' };
    switch (String(sort)) {
      case 'oldest':
        orderBy = { createdAt: 'asc' };
        break;
      case 'top':
        orderBy = [{ votes: { _count: 'desc' } }, { createdAt: 'desc' }];
        break;
      case 'discussed':
        orderBy = [{ reviews: { _count: 'desc' } }, { createdAt: 'desc' }];
        break;
      case 'newest':
      default:
        orderBy = { createdAt: 'desc' };
        break;
    }

    const [spots, total] = await Promise.all([
      prisma.spot.findMany({
        where: whereClause,
        orderBy,
        take,
        skip,
        include: {
          reviews: {
            orderBy: { createdAt: 'desc' },
          },
          category: true,
          categories: true,
          city: true,
          _count: { select: { votes: true, reviews: true } },
        },
      }),
      prisma.spot.count({ where: whereClause }),
    ]);

    const items = spots.map(formatSpot);

    res.json({
      items,
      total,
      hasMore: skip + items.length < total,
    });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Server error' });
  }
});

async function requireClerkAuth(
  req: express.Request,
  res: express.Response,
  actionDescription: string
): Promise<{ sub?: string; clerkSecretKey?: string } | null> {
  const authHeader = req.headers.authorization;
  const token = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';

  if (!token) {
    res.status(401).json({ error: `Sign in required to ${actionDescription}.` });
    return null;
  }

  const clerkSecretKey = process.env.CLERK_SECRET_KEY;
  const clerkJwtKey = process.env.CLERK_JWT_KEY;

  if (!clerkSecretKey && !clerkJwtKey) {
    res.status(500).json({ error: 'Authentication is not configured on the server (missing CLERK_SECRET_KEY).' });
    return null;
  }

  try {
    const verifiedPayload = await verifyToken(token, {
      secretKey: clerkSecretKey,
      jwtKey: clerkJwtKey,
    });
    return { sub: verifiedPayload?.sub ? String(verifiedPayload.sub) : undefined, clerkSecretKey };
  } catch (authError) {
    console.warn('Clerk token verification failed:', authError);
    res.status(401).json({ error: 'Invalid or expired session. Please sign in again.' });
    return null;
  }
}

// Create a new spot (requires signed-in Clerk session)
app.post('/api/spots', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'add a spot');
    if (!authResult) return;

    const { name, area, locationUrl, cityId, categoryId, categoryIds, time, price, description, submitterEmail, submitterHandle } = req.body;

    let verifiedEmail = typeof submitterEmail === 'string' && submitterEmail.trim()
      ? submitterEmail.trim()
      : '';

    if (authResult.clerkSecretKey && authResult.sub) {
      try {
        const clerk = createClerkClient({ secretKey: authResult.clerkSecretKey });
        const clerkUser = await clerk.users.getUser(authResult.sub);
        const primaryEmail =
          clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)?.emailAddress ||
          clerkUser.emailAddresses[0]?.emailAddress;
        if (primaryEmail) {
          verifiedEmail = primaryEmail;
        }
      } catch (userErr) {
        console.warn('Could not fetch Clerk user profile, falling back to payload:', userErr);
      }
    }

    const resolvedCategoryIds = normalizeCategoryIds(categoryIds, categoryId);
    if (resolvedCategoryIds.length === 0) {
      return res.status(400).json({ error: 'At least one category is required' });
    }

    const newSpot = await prisma.spot.create({
      data: {
        name,
        area,
        locationUrl,
        cityId,
        categoryId: resolvedCategoryIds[0],
        categories: {
          connect: resolvedCategoryIds.map((id) => ({ id })),
        },
        time,
        price,
        description,
        submitterEmail: verifiedEmail || authResult.sub || 'authenticated-user',
        submitterHandle: submitterHandle || 'anonymous',
        verified: false,
        tags: []
      },
      include: {
        reviews: true,
        category: true,
        categories: true,
        city: true,
        _count: { select: { votes: true } }
      }
    });

    res.json(formatSpot(newSpot));
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create spot' });
  }
});

// Create a new review
app.post('/api/reviews', async (req, res) => {
  try {
    const { text, spotId, submitterEmail, submitterHandle } = req.body;

    if (!text || !String(text).trim() || !spotId) {
      return res.status(400).json({ error: 'Missing required fields' });
    }

    const newReview = await prisma.review.create({
      data: {
        text: String(text).trim(),
        spotId,
        submitterEmail: submitterEmail || 'anonymous@example.com',
        submitterHandle: submitterHandle || 'anonymous'
      }
    });

    res.json(newReview);
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to create review' });
  }
});

// Submit an upvote (Anonymous)
app.post('/api/spots/:spotId/upvote', async (req, res) => {
  try {
    const { spotId } = req.params;

    // Generate a random email just to satisfy the database schema
    const anonEmail = `anon_${Date.now()}_${Math.floor(Math.random() * 10000)}@anonymous.com`;

    const vote = await prisma.vote.create({
      data: { spotId, email: anonEmail }
    });

    const votes = await prisma.vote.count({ where: { spotId } });

    res.json({ ...vote, votes });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to upvote' });
  }
});

// Remove an upvote / Downvote (Anonymous)
app.post('/api/spots/:spotId/downvote', async (req, res) => {
  try {
    const { spotId } = req.params;

    // Find any one existing vote for this spot and delete it
    const vote = await prisma.vote.findFirst({
      where: { spotId },
      orderBy: { createdAt: 'desc' }
    });

    if (vote) {
      await prisma.vote.delete({
        where: { id: vote.id }
      });
      const votes = await prisma.vote.count({ where: { spotId } });
      return res.json({ success: true, message: 'Vote removed', votes });
    }

    const votes = await prisma.vote.count({ where: { spotId } });
    res.json({ success: true, message: 'No votes to remove', votes });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: 'Failed to downvote' });
  }
});

// Edit an existing spot (partial update, requires signed-in Clerk session)
app.patch('/api/spots/:spotId', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'edit a spot');
    if (!authResult) return;

    const { spotId } = req.params;
    const { name, area, locationUrl, categoryId, categoryIds, time, price, description, submitterHandle, tags, verified, submitterEmail } = req.body;

    // ── EMAIL VERIFICATION (DISABLED) ──────────────────────────────────────
    // TODO: Enable this block once OTP auth is live
    //
    // const spot = await prisma.spot.findUnique({ where: { id: spotId } });
    // if (!spot) return res.status(404).json({ error: 'Spot not found' });
    // if (spot.submitterEmail !== submitterEmail) {
    //   return res.status(403).json({ error: 'Email does not match original submitter' });
    // }
    // ───────────────────────────────────────────────────────────────────────

    // Only include fields that were actually provided in the request
    const updateData: any = {};
    if (name !== undefined) updateData.name = name;
    if (area !== undefined) updateData.area = area;
    if (locationUrl !== undefined) updateData.locationUrl = locationUrl;
    if (Array.isArray(categoryIds)) {
      const resolved = normalizeCategoryIds(categoryIds, undefined);
      if (resolved.length === 0) {
        return res.status(400).json({ error: 'At least one category is required' });
      }
      updateData.categoryId = resolved[0];
      updateData.categories = {
        set: resolved.map((id) => ({ id })),
      };
    } else if (categoryId !== undefined) {
      updateData.categoryId = categoryId;
      updateData.categories = {
        connect: [{ id: String(categoryId) }],
      };
    }
    if (time !== undefined) updateData.time = time;
    if (price !== undefined) updateData.price = price;
    if (description !== undefined) updateData.description = description;
    if (submitterHandle !== undefined) updateData.submitterHandle = submitterHandle;
    if (tags !== undefined) updateData.tags = tags;
    if (verified !== undefined) updateData.verified = verified;

    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No valid fields provided to update' });
    }

    const updatedSpot = await prisma.spot.update({
      where: { id: spotId },
      data: updateData,
      include: {
        reviews: {
          orderBy: { createdAt: 'desc' },
        },
        category: true,
        categories: true,
        city: true,
        _count: { select: { votes: true } }
      }
    });

    res.json(formatSpot(updatedSpot));
  } catch (error: any) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Spot not found' });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to update spot' });
  }
});

// Delete an existing spot along with its reviews and votes (requires signed-in Clerk session)
app.delete('/api/spots/:spotId', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'delete a spot');
    if (!authResult) return;

    const { spotId } = req.params;

    const existing = await prisma.spot.findUnique({ where: { id: spotId } });
    if (!existing) {
      return res.status(404).json({ error: 'Spot not found' });
    }

    // ── EMAIL VERIFICATION (DISABLED) ──────────────────────────────────────
    // TODO: Enable this block once OTP auth is live
    // const { submitterEmail } = req.body || {};
    // if (existing.submitterEmail !== submitterEmail) {
    //   return res.status(403).json({ error: 'Email does not match original submitter' });
    // }
    // ───────────────────────────────────────────────────────────────────────

    await prisma.$transaction([
      prisma.review.deleteMany({ where: { spotId } }),
      prisma.vote.deleteMany({ where: { spotId } }),
      prisma.spot.delete({ where: { id: spotId } }),
    ]);

    res.json({ success: true, id: spotId });
  } catch (error: any) {
    if (error.code === 'P2025') {
      return res.status(404).json({ error: 'Spot not found' });
    }
    console.error(error);
    res.status(500).json({ error: 'Failed to delete spot' });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Server is running at http://0.0.0.0:${port}`);
});