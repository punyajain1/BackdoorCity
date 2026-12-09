import express from 'express';
import cors from 'cors';
import crypto from 'crypto';
import dotenv from 'dotenv';
import { Prisma, PrismaClient } from '@prisma/client';
import { Pool } from 'pg';
import { PrismaPg } from '@prisma/adapter-pg';
import { createClerkClient, verifyToken } from '@clerk/backend';
import {
  generateMysteryItinerary,
  ItineraryBudget,
  ItineraryTimeWindow,
  ItineraryVibe,
} from './itinerary';
import { runAiSantaChat, SantaChatMessage } from './santa';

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

const REMOVED_CATEGORY_PATTERNS = ['gym', 'co-working', 'co working'];

function isRemovedCategoryName(name?: string | null): boolean {
  if (!name) return false;
  const normalized = name.trim().toLowerCase();
  return REMOVED_CATEGORY_PATTERNS.some(
    (pattern) => normalized === pattern || normalized.includes(pattern)
  );
}

// Get all categories
app.get('/api/categories', async (req, res) => {
  try {
    const categories = await prisma.category.findMany();
    // In a real app you might want spot counts per category relative to a city
    res.json(categories.filter((c) => !isRemovedCategoryName(c.name)));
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

// Community feed endpoint: shows spots from the last 15 days; "newest" (New additions) is strictly last 24 hours
app.get('/api/feed', async (req, res) => {
  try {
    const {
      sort = 'recent',
      cityId,
      categoryId,
      search,
      limit = '25',
      offset = '0',
    } = req.query;

    const take = Math.min(Math.max(parseInt(String(limit), 10) || 25, 1), 100);
    const skip = Math.max(parseInt(String(offset), 10) || 0, 0);

    const nowMs = Date.now();
    const fifteenDaysAgo = new Date(nowMs - 15 * 24 * 60 * 60 * 1000);
    const twentyFourHoursAgo = new Date(nowMs - 24 * 60 * 60 * 1000);

    const andFilters: any[] = [{ createdAt: { gte: fifteenDaysAgo } }];

    if (String(sort) === 'newest') {
      andFilters.push({ createdAt: { gte: twentyFourHoursAgo } });
    } else if (String(sort) === 'oldest') {
      andFilters.push({ createdAt: { lt: twentyFourHoursAgo } });
    }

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

    const whereClause: any = { AND: andFilters };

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
      case 'recent':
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

  const clerkSecretKey = process.env.CLERK_SECRET_KEY?.trim();
  const clerkJwtKey = process.env.CLERK_JWT_KEY?.trim();

  if (!clerkSecretKey && !clerkJwtKey) {
    res.status(500).json({ error: 'Authentication is not configured on the server (missing CLERK_SECRET_KEY).' });
    return null;
  }

  try {
    const verifiedPayload = await verifyToken(token, {
      secretKey: clerkSecretKey,
      jwtKey: clerkJwtKey,
      clockSkewInMs: 60_000,
    });
    return { sub: verifiedPayload?.sub ? String(verifiedPayload.sub) : undefined, clerkSecretKey };
  } catch (authError: any) {
    const reason =
      typeof authError?.reason === 'string'
        ? authError.reason
        : typeof authError?.message === 'string'
        ? authError.message
        : '';
    console.warn('Clerk token verification failed:', authError);
    res.status(401).json({
      error: reason
        ? `Invalid or expired session (${reason}). Please sign in again.`
        : 'Invalid or expired session. Please sign in again.',
    });
    return null;
  }
}

async function resolveClerkUserProfile(authResult: {
  sub?: string;
  clerkSecretKey?: string;
}): Promise<{ email: string; name: string; handle: string }> {
  let email = '';
  let name = '';
  let handle = '';
  if (authResult.clerkSecretKey && authResult.sub) {
    try {
      const clerk = createClerkClient({ secretKey: authResult.clerkSecretKey });
      const clerkUser = await clerk.users.getUser(authResult.sub);
      email =
        clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId)
          ?.emailAddress ||
        clerkUser.emailAddresses[0]?.emailAddress ||
        '';
      name = [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(' ').trim();
      handle = clerkUser.username ? `@${clerkUser.username}` : '';
    } catch (userErr) {
      console.warn('Could not fetch Clerk user profile:', userErr);
    }
  }
  return { email, name, handle };
}

function getAdminEmails(): string[] {
  return (process.env.ADMIN_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

async function requireAdminAuth(
  req: express.Request,
  res: express.Response
): Promise<{ sub?: string; email: string } | null> {
  const authResult = await requireClerkAuth(req, res, 'access admin dashboard');
  if (!authResult) return null;

  const adminEmails = getAdminEmails();
  const profile = await resolveClerkUserProfile(authResult);
  const email = profile.email.trim().toLowerCase();

  if (adminEmails.length === 0) {
    res.status(403).json({
      error: 'Admin access is not configured yet (set ADMIN_EMAILS in backend/.env).',
      email: profile.email || null,
    });
    return null;
  }

  if (!email || !adminEmails.includes(email)) {
    res.status(403).json({
      error: 'Admin permission required.',
      email: profile.email || null,
    });
    return null;
  }

  return { sub: authResult.sub, email: profile.email };
}

// Create a new spot (requires signed-in Clerk session)
app.post('/api/spots', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'add a spot');
    if (!authResult) return;

    const { name, area, locationUrl, cityId, categoryId, categoryIds, time, price, description, submitterEmail, submitterHandle } = req.body;

    const profile = await resolveClerkUserProfile(authResult);
    const verifiedEmail =
      profile.email ||
      (typeof submitterEmail === 'string' && submitterEmail.trim()) ||
      '';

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

// Queue an edit request for admin approval (requires signed-in Clerk session)
app.patch('/api/spots/:spotId', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'submit an edit request');
    if (!authResult) return;

    const { spotId } = req.params;
    const {
      name,
      area,
      locationUrl,
      categoryId,
      categoryIds,
      time,
      price,
      description,
      reason,
      submitterEmail,
    } = req.body || {};

    const existing = await prisma.spot.findUnique({
      where: { id: spotId },
      include: { city: true, category: true, categories: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Spot not found' });
    }

    const existingCatIds =
      existing.categories.length > 0
        ? existing.categories.map((c) => c.id)
        : [existing.categoryId];

    const changes: Record<string, Prisma.InputJsonValue | null> = {};
    if (name !== undefined) {
      const nextName = String(name).trim();
      if (nextName && nextName !== existing.name) changes.name = nextName;
    }
    if (area !== undefined) {
      const nextArea = String(area).trim();
      if (nextArea && nextArea !== existing.area) changes.area = nextArea;
    }
    if (locationUrl !== undefined) {
      const nextUrl = String(locationUrl).trim() || null;
      if (nextUrl !== (existing.locationUrl || null)) changes.locationUrl = nextUrl;
    }
    if (time !== undefined) {
      const nextTime = String(time).trim() || null;
      if (nextTime !== (existing.time || null)) changes.time = nextTime;
    }
    if (price !== undefined) {
      const nextPrice = String(price).trim() || null;
      if (nextPrice !== (existing.price || null)) changes.price = nextPrice;
    }
    if (description !== undefined) {
      const nextDesc = String(description).trim() || null;
      if (nextDesc !== (existing.description || null)) changes.description = nextDesc;
    }

    if (Array.isArray(categoryIds) || categoryId !== undefined) {
      const resolved = normalizeCategoryIds(categoryIds, categoryId);
      if (resolved.length === 0) {
        return res.status(400).json({ error: 'At least one category is required' });
      }
      const existingSorted = [...existingCatIds].sort().join(',');
      const resolvedSorted = [...resolved].sort().join(',');
      if (existingSorted !== resolvedSorted) {
        const matchedCats = await prisma.category.findMany({
          where: { id: { in: resolved } },
          select: { id: true, name: true },
        });
        const validIds = new Set(
          matchedCats.filter((c) => !isRemovedCategoryName(c.name)).map((c) => c.id)
        );
        if (resolved.some((cid) => !validIds.has(cid))) {
          return res.status(400).json({ error: 'One or more selected categories are invalid.' });
        }
        changes.categoryIds = resolved;
      }
    }

    if (Object.keys(changes).length === 0) {
      return res.status(400).json({ error: 'No changes detected to submit.' });
    }

    const profile = await resolveClerkUserProfile(authResult);
    const requesterEmail =
      profile.email ||
      (typeof submitterEmail === 'string' && submitterEmail.trim()) ||
      authResult.sub ||
      'authenticated-user';

    const request = await prisma.spotRequest.create({
      data: {
        type: 'EDIT',
        status: 'PENDING',
        spotId: existing.id,
        spotName: existing.name,
        spotArea: existing.area,
        cityName: existing.city?.name || '',
        requesterEmail,
        requesterHandle: profile.handle || profile.name || null,
        reason: typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 300) : null,
        payloadJson: {
          current: {
            name: existing.name,
            area: existing.area,
            locationUrl: existing.locationUrl,
            time: existing.time,
            price: existing.price,
            description: existing.description,
            categoryIds: existingCatIds,
          },
          changes,
        },
      },
    });

    res.status(202).json({
      queued: true,
      status: 'PENDING',
      message: 'Edit request submitted for admin review.',
      request,
    });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: 'Failed to submit edit request' });
  }
});

// Queue a delete request for admin approval (requires signed-in Clerk session)
app.delete('/api/spots/:spotId', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'submit a delete request');
    if (!authResult) return;

    const { spotId } = req.params;
    const reason = typeof req.body?.reason === 'string' ? req.body.reason.trim().slice(0, 300) : null;

    const existing = await prisma.spot.findUnique({
      where: { id: spotId },
      include: { city: true, category: true },
    });
    if (!existing) {
      return res.status(404).json({ error: 'Spot not found' });
    }

    const profile = await resolveClerkUserProfile(authResult);
    const requesterEmail = profile.email || authResult.sub || 'authenticated-user';

    const request = await prisma.spotRequest.create({
      data: {
        type: 'DELETE',
        status: 'PENDING',
        spotId: existing.id,
        spotName: existing.name,
        spotArea: existing.area,
        cityName: existing.city?.name || '',
        requesterEmail,
        requesterHandle: profile.handle || profile.name || null,
        reason,
        payloadJson: {
          current: {
            name: existing.name,
            area: existing.area,
            category: existing.category?.name || '',
            description: existing.description,
            locationUrl: existing.locationUrl,
          },
        },
      },
    });

    res.status(202).json({
      queued: true,
      status: 'PENDING',
      message: 'Delete request submitted for admin review.',
      request,
    });
  } catch (error: any) {
    console.error(error);
    res.status(500).json({ error: 'Failed to submit delete request' });
  }
});

// Generate a mystery itinerary from database spots for a city (requires signed-in Clerk session)
app.post('/api/itinerary/generate', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'generate a mystery itinerary');
    if (!authResult) return;

    const {
      cityId,
      vibe = 'surprise',
      stopsCount = 3,
      budget = 'any',
      timeWindow = 'full_day',
      startTime,
      endTime,
      preferences,
      excludeSpotIds = [],
    } = req.body || {};

    if (!cityId) {
      return res.status(400).json({ error: 'cityId is required' });
    }

    const city = await prisma.city.findUnique({ where: { id: String(cityId) } });
    if (!city) {
      return res.status(404).json({ error: 'City not found' });
    }

    const spots = await prisma.spot.findMany({
      where: { cityId: String(cityId) },
      include: {
        reviews: {
          orderBy: { createdAt: 'desc' },
          take: 2,
        },
        category: true,
        categories: true,
        _count: { select: { votes: true } },
      },
    });

    const formattedSpots = spots.map(formatSpot);
    const itinerary = await generateMysteryItinerary({
      cityName: city.name,
      spots: formattedSpots,
      vibe: vibe as ItineraryVibe,
      stopsCount: Number(stopsCount) || 3,
      budget: budget as ItineraryBudget,
      timeWindow: timeWindow as ItineraryTimeWindow,
      startTime: typeof startTime === 'string' ? startTime.trim() : undefined,
      endTime: typeof endTime === 'string' ? endTime.trim() : undefined,
      preferences: typeof preferences === 'string' ? preferences.trim().slice(0, 160) : undefined,
      excludeSpotIds: Array.isArray(excludeSpotIds) ? excludeSpotIds.map(String) : [],
    });

    if (itinerary.stops.length === 0) {
      return res.status(404).json({ error: `Not enough spots in ${city.name} to curate an itinerary yet.` });
    }

    res.json({
      city: { id: city.id, name: city.name, icon: city.icon },
      ...itinerary,
    });
  } catch (error) {
    console.error('Failed to generate itinerary:', error);
    res.status(500).json({ error: 'Failed to generate mystery itinerary' });
  }
});

// Save a shareable Christmas mystery gift card (requires signed-in Clerk session)
app.post('/api/gifts', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'create a mystery gift card');
    if (!authResult) return;

    const {
      cityId,
      cityName,
      vibe = 'surprise',
      title,
      recipientName,
      senderName,
      note,
      thumbnail,
      stops,
    } = req.body || {};

    if (!cityId || !cityName || !title || !Array.isArray(stops) || stops.length === 0) {
      return res.status(400).json({ error: 'Missing required gift card fields' });
    }

    const thumbNum = Number(thumbnail);
    const randomHex = crypto.randomBytes(4).toString('hex');
    const shortCode =
      Number.isInteger(thumbNum) && thumbNum >= 1 && thumbNum <= 8
        ? `${thumbNum}-${randomHex}`
        : randomHex;

    const gift = await prisma.mysteryGift.create({
      data: {
        shortCode,
        cityId: String(cityId),
        cityName: String(cityName),
        vibe: String(vibe),
        title: String(title).slice(0, 120),
        recipientName: String(recipientName || 'Friend').trim().slice(0, 60) || 'Friend',
        senderName: String(senderName || 'Secret Santa').trim().slice(0, 60) || 'Secret Santa',
        note: String(note || 'Unwrap your mystery city day out!').trim().slice(0, 300),
        stopsJson: stops,
      },
    });

    res.json({
      shortCode: gift.shortCode,
      gift,
    });
  } catch (error) {
    console.error('Failed to create mystery gift:', error);
    res.status(500).json({ error: 'Failed to save mystery gift card' });
  }
});

// Retrieve a shareable Christmas mystery gift card by shortCode
app.get('/api/gifts/:code', async (req, res) => {
  try {
    const { code } = req.params;
    const gift = await prisma.mysteryGift.findFirst({
      where: {
        OR: [{ shortCode: code }, { id: code }],
      },
    });

    if (!gift) {
      return res.status(404).json({ error: 'Gift card not found' });
    }

    const updated = await prisma.mysteryGift.update({
      where: { id: gift.id },
      data: { openedCount: { increment: 1 } },
    });

    res.json(updated);
  } catch (error) {
    console.error('Failed to load mystery gift:', error);
    res.status(500).json({ error: 'Failed to load mystery gift card' });
  }
});

// AI Santa chatbot: recommends single spots, plans, or itineraries strictly from DB spots (requires signed-in Clerk session)
app.post('/api/santa/chat', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'chat with AI Santa');
    if (!authResult) return;

    const { messages, cityId } = req.body || {};
    if (!Array.isArray(messages) || messages.length === 0) {
      return res.status(400).json({ error: 'messages array is required' });
    }

    const sanitizedMessages: SantaChatMessage[] = messages
      .filter((m: any) => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
      .slice(-8)
      .map((m: any) => ({ role: m.role, content: m.content.trim() }));

    if (sanitizedMessages.length === 0) {
      return res.status(400).json({ error: 'At least one valid message is required' });
    }

    const whereSpot: any = {};
    if (cityId && String(cityId) !== 'all') {
      whereSpot.cityId = String(cityId);
    }

    const [cities, spots] = await Promise.all([
      prisma.city.findMany({ select: { id: true, name: true } }),
      prisma.spot.findMany({
        where: whereSpot,
        include: {
          reviews: {
            orderBy: { createdAt: 'desc' },
            take: 2,
          },
          category: true,
          categories: true,
          city: true,
          _count: { select: { votes: true } },
        },
      }),
    ]);

    const formattedSpots = spots.map(formatSpot);
    const result = await runAiSantaChat({
      messages: sanitizedMessages,
      allSpots: formattedSpots,
      cities,
      cityId: cityId ? String(cityId) : undefined,
    });

    res.json(result);
  } catch (error) {
    console.error('AI Santa chat error:', error);
    res.status(500).json({ error: 'AI Santa had trouble checking the nice list. Please try again.' });
  }
});

// Public endpoint for users to send messages / feedback / suggestions to admin
app.post('/api/messages', async (req, res) => {
  try {
    const { message, topic = 'General', senderName, senderHandle, senderEmail } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: 'Message text is required.' });
    }

    const saved = await prisma.userMessage.create({
      data: {
        message: String(message).trim().slice(0, 1500),
        topic: String(topic || 'General').trim().slice(0, 40) || 'General',
        senderName: typeof senderName === 'string' && senderName.trim() ? senderName.trim().slice(0, 80) : null,
        senderHandle: typeof senderHandle === 'string' && senderHandle.trim()
          ? (senderHandle.trim().startsWith('@') ? senderHandle.trim() : `@${senderHandle.trim()}`).slice(0, 60)
          : null,
        senderEmail: typeof senderEmail === 'string' && senderEmail.trim() ? senderEmail.trim().slice(0, 120) : null,
        status: 'UNREAD',
      },
    });

    res.status(201).json(saved);
  } catch (error) {
    console.error('Failed to save user message:', error);
    res.status(500).json({ error: 'Failed to send message.' });
  }
});

// Check whether current Clerk user is configured as an Admin
app.get('/api/admin/me', async (req, res) => {
  try {
    const authResult = await requireClerkAuth(req, res, 'check admin access');
    if (!authResult) return;

    const adminEmails = getAdminEmails();
    const profile = await resolveClerkUserProfile(authResult);
    const email = profile.email.trim().toLowerCase();

    res.json({
      isAdmin: adminEmails.length > 0 && Boolean(email) && adminEmails.includes(email),
      email: profile.email || null,
      configured: adminEmails.length > 0,
    });
  } catch (error) {
    console.error('Failed to check admin status:', error);
    res.status(500).json({ error: 'Failed to check admin status' });
  }
});

// Admin: list spot edit/delete requests + counts
app.get('/api/admin/requests', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const status = req.query.status ? String(req.query.status).toUpperCase() : undefined;
    const whereClause = status && ['PENDING', 'APPROVED', 'REJECTED'].includes(status)
      ? { status }
      : {};

    const [requests, pendingCount, unreadMessagesCount, categories] = await Promise.all([
      prisma.spotRequest.findMany({
        where: whereClause,
        orderBy: { createdAt: 'desc' },
        take: 100,
      }),
      prisma.spotRequest.count({ where: { status: 'PENDING' } }),
      prisma.userMessage.count({ where: { status: 'UNREAD' } }),
      prisma.category.findMany({ select: { id: true, name: true, icon: true } }),
    ]);

    res.json({
      requests,
      pendingCount,
      unreadMessagesCount,
      categories,
    });
  } catch (error) {
    console.error('Failed to fetch admin requests:', error);
    res.status(500).json({ error: 'Failed to load requests' });
  }
});

// Admin: allow (approve & apply) an edit or delete request
app.post('/api/admin/requests/:id/allow', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { id } = req.params;
    const request = await prisma.spotRequest.findUnique({ where: { id } });
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }
    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: `Request is already ${request.status.toLowerCase()}.` });
    }

    if (request.type === 'DELETE') {
      await prisma.$transaction([
        prisma.review.deleteMany({ where: { spotId: request.spotId } }),
        prisma.vote.deleteMany({ where: { spotId: request.spotId } }),
        prisma.spot.deleteMany({ where: { id: request.spotId } }),
        prisma.spotRequest.update({
          where: { id: request.id },
          data: {
            status: 'APPROVED',
            reviewedBy: admin.email,
            reviewedAt: new Date(),
          },
        }),
        prisma.spotRequest.updateMany({
          where: {
            spotId: request.spotId,
            status: 'PENDING',
            id: { not: request.id },
          },
          data: {
            status: 'REJECTED',
            reviewedBy: 'auto-closed (spot deleted)',
            reviewedAt: new Date(),
          },
        }),
      ]);

      return res.json({ success: true, action: 'DELETED', id: request.id });
    }

    if (request.type === 'EDIT') {
      const existingSpot = await prisma.spot.findUnique({ where: { id: request.spotId } });
      if (!existingSpot) {
        await prisma.spotRequest.update({
          where: { id: request.id },
          data: {
            status: 'REJECTED',
            reviewedBy: 'auto-closed (spot missing)',
            reviewedAt: new Date(),
          },
        });
        return res.status(404).json({ error: 'Target spot no longer exists; request closed.' });
      }

      const payload = (request.payloadJson || {}) as { changes?: Record<string, any> };
      const changes = payload.changes || {};
      const updateData: any = {};
      if (changes.name !== undefined) updateData.name = changes.name;
      if (changes.area !== undefined) updateData.area = changes.area;
      if (changes.locationUrl !== undefined) updateData.locationUrl = changes.locationUrl;
      if (changes.time !== undefined) updateData.time = changes.time;
      if (changes.price !== undefined) updateData.price = changes.price;
      if (changes.description !== undefined) updateData.description = changes.description;
      if (Array.isArray(changes.categoryIds) && changes.categoryIds.length > 0) {
        const normalizedCatIds = normalizeCategoryIds(changes.categoryIds, undefined);
        if (normalizedCatIds.length > 0) {
          updateData.categoryId = normalizedCatIds[0];
          updateData.categories = {
            set: normalizedCatIds.map((cid) => ({ id: cid })),
          };
        }
      }

      if (Object.keys(updateData).length === 0) {
        return res.status(400).json({ error: 'Edit request contains no applicable field changes.' });
      }

      await prisma.$transaction([
        prisma.spot.update({
          where: { id: request.spotId },
          data: updateData,
        }),
        prisma.spotRequest.update({
          where: { id: request.id },
          data: {
            status: 'APPROVED',
            reviewedBy: admin.email,
            reviewedAt: new Date(),
          },
        }),
      ]);

      return res.json({ success: true, action: 'EDITED', id: request.id });
    }

    res.status(400).json({ error: 'Unknown request type' });
  } catch (error) {
    console.error('Failed to allow request:', error);
    res.status(500).json({ error: 'Failed to approve request' });
  }
});

// Admin: discard (reject) an edit or delete request
app.post('/api/admin/requests/:id/discard', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { id } = req.params;
    const request = await prisma.spotRequest.findUnique({ where: { id } });
    if (!request) {
      return res.status(404).json({ error: 'Request not found' });
    }
    if (request.status !== 'PENDING') {
      return res.status(400).json({ error: `Request is already ${request.status.toLowerCase()}.` });
    }

    const updated = await prisma.spotRequest.update({
      where: { id },
      data: {
        status: 'REJECTED',
        reviewedBy: admin.email,
        reviewedAt: new Date(),
      },
    });

    res.json({ success: true, request: updated });
  } catch (error) {
    console.error('Failed to discard request:', error);
    res.status(500).json({ error: 'Failed to discard request' });
  }
});

// Admin: list user messages
app.get('/api/admin/messages', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const messages = await prisma.userMessage.findMany({
      orderBy: { createdAt: 'desc' },
      take: 150,
    });
    res.json({ messages });
  } catch (error) {
    console.error('Failed to load user messages:', error);
    res.status(500).json({ error: 'Failed to load user messages' });
  }
});

// Admin: update user message status (UNREAD | READ | RESOLVED)
app.patch('/api/admin/messages/:id', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { id } = req.params;
    const status = String(req.body?.status || '').toUpperCase();
    if (!['UNREAD', 'READ', 'RESOLVED'].includes(status)) {
      return res.status(400).json({ error: 'Invalid status' });
    }

    const updated = await prisma.userMessage.update({
      where: { id },
      data: { status },
    });
    res.json({ message: updated });
  } catch (error) {
    console.error('Failed to update message status:', error);
    res.status(500).json({ error: 'Failed to update message' });
  }
});

// Admin: delete user message
app.delete('/api/admin/messages/:id', async (req, res) => {
  try {
    const admin = await requireAdminAuth(req, res);
    if (!admin) return;

    const { id } = req.params;
    await prisma.userMessage.delete({ where: { id } });
    res.json({ success: true, id });
  } catch (error) {
    console.error('Failed to delete message:', error);
    res.status(500).json({ error: 'Failed to delete message' });
  }
});

app.listen(port, "0.0.0.0", () => {
  console.log(`Server is running at http://0.0.0.0:${port}`);
});