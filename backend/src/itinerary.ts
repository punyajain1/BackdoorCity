export type ItineraryVibe =
  | 'surprise'
  | 'cozy'
  | 'foodie'
  | 'date'
  | 'hidden'
  | 'nightlife';

export type ItineraryBudget = 'any' | 'budget' | 'mid' | 'splurge';

export type ItineraryTimeWindow =
  | 'full_day'
  | 'morning'
  | 'afternoon'
  | 'evening'
  | 'custom';

export interface CuratedStopInput {
  id: string;
  name: string;
  area: string;
  locationUrl?: string | null;
  time?: string | null;
  price?: string | null;
  description?: string | null;
  submitterHandle?: string | null;
  votes?: number;
  category?: { id: string; name: string; icon: string } | null;
  categories?: { id: string; name: string; icon: string }[];
  reviews?: { text: string; submitterHandle?: string | null }[];
}

export interface MysteryStop {
  order: number;
  timeSlot: string;
  clue: string;
  spot: {
    id: string;
    name: string;
    area: string;
    locationUrl: string | null;
    time: string | null;
    price: string | null;
    description: string | null;
    submitterHandle: string | null;
    votes: number;
    categoryName: string;
    categoryIcon: string;
    topReview: string | null;
  };
}

export interface GeneratedItinerary {
  title: string;
  vibe: ItineraryVibe;
  timeWindow: ItineraryTimeWindow;
  stops: MysteryStop[];
  aiPowered: boolean;
  provider?: string;
}

const REMOVED_PATTERNS = ['gym', 'co-working', 'co working'];

function isRemovedCategory(name?: string | null): boolean {
  if (!name) return false;
  const lower = name.trim().toLowerCase();
  return REMOVED_PATTERNS.some((p) => lower === p || lower.includes(p));
}

function getSpotCategories(spot: CuratedStopInput) {
  const list =
    Array.isArray(spot.categories) && spot.categories.length > 0
      ? spot.categories
      : spot.category
        ? [spot.category]
        : [];
  return list.filter((c) => c && !isRemovedCategory(c.name));
}

function getCategoryScoreForVibe(catName: string, vibe: ItineraryVibe): number {
  const lower = catName.toLowerCase();
  switch (vibe) {
    case 'cozy':
      if (lower.includes('coffee')) return 45;
      if (lower.includes('hidden')) return 32;
      if (lower.includes('food')) return 18;
      return 10;
    case 'foodie':
      if (lower.includes('food')) return 48;
      if (lower.includes('coffee')) return 30;
      if (lower.includes('drink')) return 22;
      return 10;
    case 'date':
      if (lower.includes('date')) return 50;
      if (lower.includes('coffee')) return 28;
      if (lower.includes('gedi') || lower.includes('hidden')) return 24;
      if (lower.includes('drink')) return 22;
      return 10;
    case 'hidden':
      if (lower.includes('hidden')) return 52;
      if (lower.includes('gedi')) return 30;
      if (lower.includes('coffee') || lower.includes('food')) return 20;
      return 10;
    case 'nightlife':
      if (lower.includes('drink')) return 50;
      if (lower.includes('gedi')) return 34;
      if (lower.includes('date') || lower.includes('food')) return 22;
      return 10;
    case 'surprise':
    default:
      return 25;
  }
}

function getBudgetScore(price: string | null | undefined, budget: ItineraryBudget): number {
  if (budget === 'any' || !price) return 0;
  const lower = price.toLowerCase();
  const isFreeOrLow =
    lower.includes('free') ||
    lower.includes('under 200') ||
    lower.includes('150') ||
    lower.includes('300') ||
    (lower.includes('₹') && !lower.includes('₹₹₹'));
  const isMid = lower.includes('200–700') || lower.includes('200-700') || lower.includes('₹₹');
  const isHigh = lower.includes('2000') || lower.includes('₹₹₹');

  if (budget === 'budget') return isFreeOrLow ? 25 : isHigh ? -20 : 5;
  if (budget === 'mid') return isMid ? 25 : 8;
  if (budget === 'splurge') return isHigh ? 25 : isFreeOrLow ? 0 : 12;
  return 0;
}

function getTimeWindowScore(
  catName: string,
  spotTime: string | null | undefined,
  timeWindow: ItineraryTimeWindow
): number {
  const lowerCat = catName.toLowerCase();
  const lowerTime = (spotTime || '').toLowerCase();

  if (timeWindow === 'morning') {
    let score = 0;
    if (lowerCat.includes('coffee')) score += 26;
    if (lowerCat.includes('food') || lowerCat.includes('hidden')) score += 14;
    if (lowerCat.includes('drink')) score -= 35;
    if (lowerTime.includes('am') || lowerTime.includes('morning') || lowerTime.includes('all day')) {
      score += 12;
    }
    if (lowerTime.includes('evening') || lowerTime.includes('night') || lowerTime.includes('pm -')) {
      if (!lowerTime.includes('am')) score -= 12;
    }
    return score;
  }

  if (timeWindow === 'afternoon') {
    let score = 0;
    if (lowerCat.includes('coffee') || lowerCat.includes('hidden') || lowerCat.includes('food')) {
      score += 18;
    }
    if (lowerCat.includes('date') || lowerCat.includes('gedi')) score += 12;
    if (lowerTime.includes('sunset') || lowerTime.includes('afternoon') || lowerTime.includes('all day')) {
      score += 10;
    }
    return score;
  }

  if (timeWindow === 'evening') {
    let score = 0;
    if (lowerCat.includes('drink') || lowerCat.includes('date') || lowerCat.includes('gedi')) {
      score += 24;
    }
    if (lowerCat.includes('food')) score += 16;
    if (lowerTime.includes('evening') || lowerTime.includes('night') || lowerTime.includes('late')) {
      score += 14;
    }
    if (lowerTime.includes('morning only')) score -= 25;
    return score;
  }

  return 0;
}

function parseClockMinutes(timeStr?: string): number | null {
  if (!timeStr) return null;
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(am|pm)?$/i);
  if (!match) return null;
  let hours = parseInt(match[1], 10);
  const mins = parseInt(match[2], 10);
  const mer = match[3]?.toLowerCase();
  if (mer === 'pm' && hours < 12) hours += 12;
  if (mer === 'am' && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function formatClockMinutes(totalMins: number): string {
  const normalized = ((totalMins % (24 * 60)) + 24 * 60) % (24 * 60);
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const mer = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${mer}`;
}

function describeTimingWindow(
  timeWindow: ItineraryTimeWindow,
  startTime?: string,
  endTime?: string
): string {
  if (timeWindow === 'custom' && (startTime || endTime)) {
    return `Custom window from ${startTime || '11:00 AM'} to ${endTime || '9:00 PM'}`;
  }
  switch (timeWindow) {
    case 'morning':
      return 'Morning & Brunch (8:30 AM – 1:30 PM)';
    case 'afternoon':
      return 'Afternoon & Sunset (1:00 PM – 7:00 PM)';
    case 'evening':
      return 'Evening & Late Night (6:00 PM – 12:30 AM)';
    case 'full_day':
    default:
      return 'Full Day Out (10:30 AM – 10:00 PM)';
  }
}

function getFallbackTimeSlots(
  count: number,
  timeWindow: ItineraryTimeWindow,
  startTime?: string,
  endTime?: string
): string[] {
  if (timeWindow === 'custom') {
    const startM = parseClockMinutes(startTime) ?? 11 * 60;
    let endM = parseClockMinutes(endTime) ?? startM + count * 120;
    if (endM <= startM) endM += 12 * 60;
    const span = Math.max(endM - startM, count * 60);
    const step = Math.floor(span / count);
    const labels = ['Warmup', 'Detour', 'Main Stop', 'Finale'];
    return Array.from({ length: count }, (_, idx) => {
      const slotTime = formatClockMinutes(startM + idx * step);
      const label = idx === count - 1 ? 'Finale' : labels[idx] || `Stop ${idx + 1}`;
      return `${slotTime} · ${label}`;
    });
  }

  if (timeWindow === 'morning') {
    return count === 4
      ? ['8:45 AM · Morning Brew', '10:30 AM · Local Wander', '12:00 PM · Brunch Bite', '1:15 PM · Sweet Finish']
      : ['9:00 AM · Morning Fuel', '10:45 AM · Mid-Morning Detour', '12:30 PM · Brunch Finale'];
  }

  if (timeWindow === 'afternoon') {
    return count === 4
      ? ['1:30 PM · Lunch Spot', '3:15 PM · Coffee Break', '5:00 PM · Hidden Detour', '6:15 PM · Sunset View']
      : ['1:30 PM · Afternoon Start', '3:45 PM · Coffee & Wander', '5:45 PM · Golden Hour'];
  }

  if (timeWindow === 'evening') {
    return count === 4
      ? ['6:15 PM · Golden Hour', '7:45 PM · Dinner & Bites', '9:30 PM · Main Pour', '11:15 PM · Midnight Drive']
      : ['6:30 PM · Evening Warmup', '8:30 PM · Dinner / Pour', '10:30 PM · Late-Night Finale'];
  }

  // full_day
  return count === 4
    ? ['10:30 AM · Morning Fuel', '1:30 PM · Afternoon Discovery', '5:30 PM · Golden Hour', '8:30 PM · After Dark']
    : ['11:00 AM · Morning Start', '3:00 PM · Afternoon Detour', '7:30 PM · Evening Finale'];
}

function maskSpotNameInText(text: string, spotName: string): string {
  let sanitized = text;
  const words = spotName
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ''))
    .filter((w) => w.length >= 4);

  if (spotName.trim().length >= 3) {
    const escapedFull = spotName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    sanitized = sanitized.replace(new RegExp(escapedFull, 'gi'), 'this spot');
  }
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    sanitized = sanitized.replace(new RegExp(`\\b${escaped}\\b`, 'gi'), 'the place');
  }
  return sanitized;
}

function buildFallbackClue(spot: CuratedStopInput, catName: string, timeSlot: string): string {
  const area = spot.area || 'a tucked-away lane';
  const desc = (spot.description || '').trim();
  const cleanSnippet = desc ? maskSpotNameInText(desc, spot.name) : '';
  const firstSentence = cleanSnippet.split(/[.!?]/)[0]?.trim();

  const lowerCat = catName.toLowerCase();
  const intro = lowerCat.includes('coffee')
    ? `Follow the espresso scent toward ${area}.`
    : lowerCat.includes('food')
      ? `Bring an appetite to ${area} for a local favorite.`
      : lowerCat.includes('drink')
        ? `Slip into ${area} when the lights turn low.`
        : lowerCat.includes('gedi')
          ? `Roll down the windows near ${area} for a scenic loop.`
          : lowerCat.includes('date')
            ? `A quiet corner around ${area} made for slow conversation.`
            : `A local-kept secret tucked inside ${area}.`;

  if (firstSentence && firstSentence.length > 18 && firstSentence.length < 130) {
    return `${intro} Hint: "${firstSentence}."`;
  }
  if (spot.price) {
    return `${intro} Expect ${spot.price}${spot.time ? ` · open ${spot.time}` : ''}.`;
  }
  return `${intro} Unwrap around ${timeSlot}.`;
}

function buildItineraryTitle(cityName: string, vibe: ItineraryVibe): string {
  const titles: Record<ItineraryVibe, string[]> = {
    surprise: [
      `The Secret ${cityName} Trail`,
      `Unwrapped in ${cityName}`,
      `Winter Detour: ${cityName}`,
    ],
    cozy: [
      `Warm Cups & Quiet Corners in ${cityName}`,
      `The Cozy ${cityName} Crawl`,
    ],
    foodie: [
      `The Midnight Bite Trail · ${cityName}`,
      `Locals-Only Feast in ${cityName}`,
    ],
    date: [
      `Golden Hour & After in ${cityName}`,
      `A Mystery Date in ${cityName}`,
    ],
    hidden: [
      `Backdoors & Hidden Gems · ${cityName}`,
      `Off the Map in ${cityName}`,
    ],
    nightlife: [
      `After Dark in ${cityName}`,
      `Late Lights & Routes · ${cityName}`,
    ],
  };
  const pool = titles[vibe] || titles.surprise;
  return pool[Math.floor(Math.random() * pool.length)];
}

interface AICuratedSelection {
  title: string;
  stops: {
    spotId: string;
    timeSlot: string;
    clue: string;
  }[];
}

function parseAICurationJSON(
  rawText: string,
  candidateMap: Map<string, { spot: CuratedStopInput; catName: string; catIcon: string }>,
  expectedCount: number
): AICuratedSelection | null {
  try {
    const parsed = JSON.parse(rawText);
    if (typeof parsed?.title !== 'string' || !parsed.title.trim() || !Array.isArray(parsed?.stops)) {
      return null;
    }

    const seenIds = new Set<string>();
    const validStops: AICuratedSelection['stops'] = [];

    for (const item of parsed.stops) {
      const spotId = String(item?.spotId || '').trim();
      const entry = candidateMap.get(spotId);
      if (!entry || seenIds.has(spotId)) continue;
      seenIds.add(spotId);

      const timeSlot =
        typeof item?.timeSlot === 'string' && item.timeSlot.trim()
          ? item.timeSlot.trim().slice(0, 48)
          : `Stop 0${validStops.length + 1}`;
      const rawClue = typeof item?.clue === 'string' && item.clue.trim() ? item.clue.trim() : '';
      const clue = rawClue
        ? maskSpotNameInText(rawClue, entry.spot.name)
        : buildFallbackClue(entry.spot, entry.catName, timeSlot);

      validStops.push({ spotId, timeSlot, clue });
      if (validStops.length >= expectedCount) break;
    }

    if (validStops.length < Math.min(2, expectedCount)) {
      return null;
    }

    return {
      title: parsed.title.trim().slice(0, 90),
      stops: validStops,
    };
  } catch {
    return null;
  }
}

async function callOpenAICompatibleCuration(
  endpoint: string,
  apiKey: string,
  model: string,
  prompt: string,
  candidateMap: Map<string, { spot: CuratedStopInput; catName: string; catIcon: string }>,
  expectedCount: number
): Promise<AICuratedSelection | null> {
  const resp = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model,
      response_format: { type: 'json_object' },
      messages: [
        {
          role: 'system',
          content:
            'You are a hyper-local Indian city concierge curating thoughtful, geographically sensible, time-appropriate mystery itineraries from a verified database. Always output valid JSON only.',
        },
        { role: 'user', content: prompt },
      ],
      temperature: 0.75,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.warn(`AI provider ${model} returned ${resp.status}:`, errText.slice(0, 200));
    return null;
  }

  const data: any = await resp.json();
  const rawText = data?.choices?.[0]?.message?.content;
  return typeof rawText === 'string'
    ? parseAICurationJSON(rawText, candidateMap, expectedCount)
    : null;
}

async function curateWithAI(params: {
  cityName: string;
  vibe: ItineraryVibe;
  budget: ItineraryBudget;
  timeWindow: ItineraryTimeWindow;
  startTime?: string;
  endTime?: string;
  preferences?: string;
  stopsCount: number;
  candidates: { spot: CuratedStopInput; catName: string; catIcon: string }[];
}): Promise<{ selection: AICuratedSelection; provider: string } | null> {
  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  if (!groqKey && !geminiKey && !openAiKey) {
    return null;
  }

  const candidateMap = new Map(params.candidates.map((c) => [c.spot.id, c]));
  const timingDesc = describeTimingWindow(params.timeWindow, params.startTime, params.endTime);

  const catalogText = params.candidates
    .map(({ spot, catName }) => {
      const desc = (spot.description || '').replace(/\s+/g, ' ').trim().slice(0, 110);
      return `- id: "${spot.id}" | name: "${spot.name}" | cat: ${catName} | area: ${spot.area} | hours: ${spot.time || 'Anytime'} | price: ${spot.price || 'Variable'} | votes: ${spot.votes || 0}${desc ? ` | note: "${desc}"` : ''}`;
    })
    .join('\n');

  const prompt = `Curate a ${params.stopsCount}-stop Christmas mystery itinerary in ${params.cityName}.

User requirements:
- Vibe: ${params.vibe}
- Timing: ${timingDesc}
- Budget: ${params.budget}
${params.preferences ? `- Extra user preferences: ${params.preferences}` : ''}

Rules:
1. Pick EXACTLY ${params.stopsCount} distinct spots from the candidate list below using their exact "id". Never invent spots.
2. Sequence them in realistic chronological & neighborhood flow for the user's Timing (${timingDesc}). Respect each spot's "hours" and category (e.g., coffee/breakfast earlier, sunset/scenic mid-late afternoon, bars/drinks/late food in evening/night).
3. Give each stop a realistic clock timeSlot fitting ${timingDesc} (e.g. "4:15 PM · Warmup Coffee", "6:30 PM · Sunset Detour").
4. Write a short, enticing 1-sentence mystery clue (max 22 words) for each stop that hints at the area, vibe, or dish WITHOUT mentioning the spot's name.
5. Write a punchy 4-6 word festive itinerary title.

Return strict JSON ONLY in this shape:
{
  "title": "string",
  "stops": [
    { "spotId": "exact-id", "timeSlot": "4:15 PM · Label", "clue": "1-sentence clue without spot name" }
  ]
}

Candidate database spots in ${params.cityName}:
${catalogText}`;

  try {
    if (groqKey) {
      const primaryModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
      const groqModels = Array.from(new Set([primaryModel, 'llama-3.1-8b-instant']));
      for (const model of groqModels) {
        const selection = await callOpenAICompatibleCuration(
          'https://api.groq.com/openai/v1/chat/completions',
          groqKey,
          model,
          prompt,
          candidateMap,
          params.stopsCount
        );
        if (selection) {
          return { selection, provider: `groq:${model}` };
        }
      }
    }

    if (geminiKey) {
      const resp = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.75 },
          }),
        }
      );
      if (resp.ok) {
        const data: any = await resp.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const selection =
          typeof rawText === 'string'
            ? parseAICurationJSON(rawText, candidateMap, params.stopsCount)
            : null;
        if (selection) {
          return { selection, provider: 'gemini:2.0-flash' };
        }
      }
    }

    if (openAiKey) {
      const selection = await callOpenAICompatibleCuration(
        'https://api.openai.com/v1/chat/completions',
        openAiKey,
        'gpt-4o-mini',
        prompt,
        candidateMap,
        params.stopsCount
      );
      if (selection) {
        return { selection, provider: 'openai:gpt-4o-mini' };
      }
    }
  } catch (err) {
    console.warn('AI itinerary curation failed, falling back to local scorer:', err);
  }

  return null;
}

export async function generateMysteryItinerary(params: {
  cityName: string;
  spots: CuratedStopInput[];
  vibe?: ItineraryVibe;
  stopsCount?: number;
  budget?: ItineraryBudget;
  timeWindow?: ItineraryTimeWindow;
  startTime?: string;
  endTime?: string;
  preferences?: string;
  excludeSpotIds?: string[];
}): Promise<GeneratedItinerary> {
  const vibe: ItineraryVibe = params.vibe || 'surprise';
  const budget: ItineraryBudget = params.budget || 'any';
  const timeWindow: ItineraryTimeWindow = params.timeWindow || 'full_day';
  const requestedCount = Math.min(Math.max(params.stopsCount || 3, 2), 4);
  const excluded = new Set(params.excludeSpotIds || []);

  // Filter eligible spots (excluding removed categories)
  let candidates = params.spots.filter((s) => getSpotCategories(s).length > 0);
  const nonExcluded = candidates.filter((s) => !excluded.has(s.id));
  if (nonExcluded.length >= Math.min(requestedCount, candidates.length)) {
    candidates = nonExcluded;
  }

  const finalCount = Math.min(requestedCount, candidates.length);

  // Score all eligible spots to select top ~28 diverse candidates for AI (fits well inside Groq free TPM)
  const preScored = candidates
    .map((spot) => {
      const cats = getSpotCategories(spot);
      let bestCat = cats[0] || { name: 'Hidden Gems', icon: '💎' };
      let vibeScore = -999;
      for (const c of cats) {
        const s = getCategoryScoreForVibe(c.name, vibe);
        if (s > vibeScore) {
          vibeScore = s;
          bestCat = c;
        }
      }
      const timeScore = getTimeWindowScore(bestCat.name, spot.time, timeWindow);
      const budgetScore = getBudgetScore(spot.price, budget);
      const voteBonus = Math.min((spot.votes || 0) * 1.5, 22);
      const reviewBonus = spot.reviews && spot.reviews.length > 0 ? 8 : 0;
      const jitter = Math.random() * 14;

      return {
        spot,
        catName: bestCat.name,
        catIcon: bestCat.icon,
        baseScore: vibeScore + timeScore + budgetScore + voteBonus + reviewBonus + jitter,
      };
    })
    .sort((a, b) => b.baseScore - a.baseScore);

  const aiPool = preScored.slice(0, 28);
  const aiResult =
    finalCount > 0
      ? await curateWithAI({
          cityName: params.cityName,
          vibe,
          budget,
          timeWindow,
          startTime: params.startTime,
          endTime: params.endTime,
          preferences: params.preferences,
          stopsCount: finalCount,
          candidates: aiPool,
        })
      : null;

  if (aiResult) {
    const poolMap = new Map(aiPool.map((c) => [c.spot.id, c]));
    const stops: MysteryStop[] = aiResult.selection.stops.map((chosen, idx) => {
      const entry = poolMap.get(chosen.spotId)!;
      return {
        order: idx + 1,
        timeSlot: chosen.timeSlot,
        clue: chosen.clue,
        spot: {
          id: entry.spot.id,
          name: entry.spot.name,
          area: entry.spot.area,
          locationUrl: entry.spot.locationUrl ?? null,
          time: entry.spot.time ?? null,
          price: entry.spot.price ?? null,
          description: entry.spot.description ?? null,
          submitterHandle: entry.spot.submitterHandle ?? null,
          votes: entry.spot.votes ?? 0,
          categoryName: entry.catName,
          categoryIcon: entry.catIcon,
          topReview: entry.spot.reviews?.[0]?.text ?? null,
        },
      };
    });

    return {
      title: aiResult.selection.title,
      vibe,
      timeWindow,
      stops,
      aiPowered: true,
      provider: aiResult.provider,
    };
  }

  // Heuristic fallback when no external AI key is active or rate-limited
  const timeSlots = getFallbackTimeSlots(finalCount, timeWindow, params.startTime, params.endTime);
  const picked: { spot: CuratedStopInput; catName: string; catIcon: string }[] = [];
  const usedSpotIds = new Set<string>();
  const usedCatNames = new Set<string>();
  const usedAreas = new Set<string>();

  for (let i = 0; i < finalCount; i++) {
    const scored = preScored
      .filter((item) => !usedSpotIds.has(item.spot.id))
      .map((item) => {
        const diversityBonus =
          (usedCatNames.has(item.catName) ? -18 : 16) +
          (usedAreas.has(item.spot.area.toLowerCase()) ? -10 : 8);

        let slotBonus = 0;
        const lowerCat = item.catName.toLowerCase();
        if (i === 0 && (lowerCat.includes('coffee') || lowerCat.includes('food'))) slotBonus += 14;
        if (
          i === finalCount - 1 &&
          (lowerCat.includes('drink') || lowerCat.includes('date') || lowerCat.includes('gedi'))
        ) {
          slotBonus += 14;
        }

        return {
          ...item,
          score: item.baseScore + diversityBonus + slotBonus + Math.random() * 12,
        };
      })
      .sort((a, b) => b.score - a.score);

    const chosen = scored[0];
    if (!chosen) break;
    usedSpotIds.add(chosen.spot.id);
    usedCatNames.add(chosen.catName);
    usedAreas.add(chosen.spot.area.toLowerCase());
    picked.push({
      spot: chosen.spot,
      catName: chosen.catName,
      catIcon: chosen.catIcon,
    });
  }

  const stops: MysteryStop[] = picked.map((p, idx) => {
    const timeSlot = timeSlots[idx] || `Stop 0${idx + 1}`;
    return {
      order: idx + 1,
      timeSlot,
      clue: buildFallbackClue(p.spot, p.catName, timeSlot),
      spot: {
        id: p.spot.id,
        name: p.spot.name,
        area: p.spot.area,
        locationUrl: p.spot.locationUrl ?? null,
        time: p.spot.time ?? null,
        price: p.spot.price ?? null,
        description: p.spot.description ?? null,
        submitterHandle: p.spot.submitterHandle ?? null,
        votes: p.spot.votes ?? 0,
        categoryName: p.catName,
        categoryIcon: p.catIcon,
        topReview: p.spot.reviews?.[0]?.text ?? null,
      },
    };
  });

  return {
    title: buildItineraryTitle(params.cityName, vibe),
    vibe,
    timeWindow,
    stops,
    aiPowered: false,
  };
}
