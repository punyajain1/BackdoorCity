export type SantaMode = 'single_spot' | 'plan' | 'itinerary' | 'clarify';

export interface SantaChatMessage {
  role: 'user' | 'assistant';
  content: string;
}

export interface SantaSpotInput {
  id: string;
  name: string;
  area: string;
  locationUrl?: string | null;
  time?: string | null;
  price?: string | null;
  description?: string | null;
  submitterHandle?: string | null;
  votes?: number;
  tags?: string[];
  cityId: string;
  city?: { id: string; name: string; icon?: string | null } | null;
  category?: { id: string; name: string; icon: string } | null;
  categories?: { id: string; name: string; icon: string }[];
  reviews?: { text: string; submitterHandle?: string | null }[];
}

export interface SantaRecommendation {
  spotId: string;
  slotLabel: string;
  reason: string;
  spot: {
    id: string;
    name: string;
    area: string;
    cityId: string;
    cityName: string;
    locationUrl: string | null;
    time: string | null;
    price: string | null;
    description: string | null;
    submitterHandle: string | null;
    votes: number;
    categoryId: string;
    categoryName: string;
    categoryIcon: string;
    topReview: string | null;
  };
}

export interface SantaChatResponse {
  reply: string;
  mode: SantaMode;
  recommendations: SantaRecommendation[];
  aiPowered: boolean;
  provider?: string;
}

const REMOVED_PATTERNS = ['gym', 'co-working', 'co working'];

function isRemovedCategory(name?: string | null): boolean {
  if (!name) return false;
  const lower = name.trim().toLowerCase();
  return REMOVED_PATTERNS.some((p) => lower === p || lower.includes(p));
}

function getSpotCategories(spot: SantaSpotInput) {
  const raw =
    Array.isArray(spot.categories) && spot.categories.length > 0
      ? spot.categories
      : spot.category
        ? [spot.category]
        : [];
  return raw.filter((c) => c && !isRemovedCategory(c.name));
}

function detectCityFromPrompt(
  prompt: string,
  cities: { id: string; name: string }[]
): { id: string; name: string } | null {
  const lower = prompt.toLowerCase();
  const aliases: Record<string, string[]> = {
    'delhi ncr': ['delhi', 'ncr', 'new delhi', 'gurugram', 'gurgaon', 'noida', 'greater noida', 'faridabad', 'ghaziabad'],
    bangalore: ['bangalore', 'bengaluru', 'blr', 'indiranagar', 'koramangala'],
    mumbai: ['mumbai', 'bombay', 'bandra', 'lower parel', 'colaba'],
    pune: ['pune', 'koregaon'],
    jaipur: ['jaipur', 'pink city'],
    chandigarh: ['chandigarh', 'sector 17'],
  };

  for (const c of cities) {
    const cLower = c.name.toLowerCase();
    if (lower.includes(cLower)) return c;
    const cityAliases = aliases[cLower] || [];
    if (cityAliases.some((a) => lower.includes(a))) return c;
  }
  return null;
}

function inferRequestedIntent(prompt: string): { mode: SantaMode; desiredCount: number } {
  const lower = prompt.toLowerCase();
  if (/\b(itinerary|full day|schedule|timeline|morning to night|day out|crawl|trip)\b/.test(lower)) {
    return { mode: 'itinerary', desiredCount: 4 };
  }
  if (/\b(plan|date plan|hangout|evening out|few spots|couple of places|2-3|3-4|route)\b/.test(lower)) {
    return { mode: 'plan', desiredCount: 3 };
  }
  if (/\b(one spot|single spot|a spot|best spot|one place|suggest a|recommend a|where should i go|find me a)\b/.test(lower)) {
    return { mode: 'single_spot', desiredCount: 1 };
  }
  return { mode: 'single_spot', desiredCount: 2 };
}

function scoreSpotForPrompt(spot: SantaSpotInput, prompt: string): number {
  const lowerPrompt = prompt.toLowerCase();
  const tokens = lowerPrompt
    .replace(/[^a-z0-9₹\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3);

  const cats = getSpotCategories(spot);
  const catNames = cats.map((c) => c.name.toLowerCase()).join(' ');
  const haystack = [
    spot.name,
    spot.area,
    spot.city?.name || '',
    catNames,
    spot.description || '',
    ...(spot.tags || []),
    ...(spot.reviews || []).map((r) => r.text),
  ]
    .join(' ')
    .toLowerCase();

  let score = Math.min((spot.votes || 0) * 1.5, 20);
  if (spot.reviews && spot.reviews.length > 0) score += 6;

  for (const token of tokens) {
    if (haystack.includes(token)) {
      score += 14;
      if (spot.area.toLowerCase().includes(token) || spot.name.toLowerCase().includes(token)) {
        score += 12;
      }
    }
  }

  // Category/vibe hints
  if (/\b(coffee|cafe|café|chai|espresso|matcha|latte|brunch)\b/.test(lowerPrompt) && catNames.includes('coffee')) {
    score += 28;
  }
  if (/\b(food|eat|hungry|dinner|lunch|breakfast|street food|pizza|dosa|momos|biryani|dessert)\b/.test(lowerPrompt) && catNames.includes('food')) {
    score += 28;
  }
  if (/\b(drink|bar|cocktail|beer|wine|party|club|nightlife|pub)\b/.test(lowerPrompt) && catNames.includes('drink')) {
    score += 30;
  }
  if (/\b(date|romantic|girlfriend|boyfriend|partner|anniversary|aesthetic)\b/.test(lowerPrompt) && catNames.includes('date')) {
    score += 28;
  }
  if (/\b(hidden|secret|offbeat|quiet|underrated|gem|museum|park)\b/.test(lowerPrompt) && catNames.includes('hidden')) {
    score += 28;
  }
  if (/\b(drive|gedi|car|road|cruise|night drive)\b/.test(lowerPrompt) && catNames.includes('gedi')) {
    score += 30;
  }
  if (/\b(christmas|xmas|festive|holiday|market|carnival|mela|gingerbread|hot chocolate)\b/.test(lowerPrompt)) {
    if (haystack.includes('christmas') || haystack.includes('festive') || haystack.includes('hot chocolate') || haystack.includes('mela')) {
      score += 32;
    }
  }

  // Budget / spend hints
  const priceLower = (spot.price || '').toLowerCase();
  if (/\b(free|no entry|zero|broke)\b/.test(lowerPrompt)) {
    if (priceLower.includes('free')) score += 32;
    else if (priceLower.includes('under 200')) score += 14;
    else if (priceLower.includes('₹₹₹')) score -= 18;
  } else if (/\b(cheap|budget|affordable|under 200|under 300|under 500|student)\b/.test(lowerPrompt)) {
    if (priceLower.includes('free') || priceLower.includes('under 200') || priceLower.includes('200–700')) {
      score += 24;
    } else if (priceLower.includes('₹₹₹')) {
      score -= 18;
    }
  } else if (/\b(fancy|luxury|splurge|upscale|fine dining|expensive|treat)\b/.test(lowerPrompt)) {
    if (priceLower.includes('₹₹₹') || priceLower.includes('2000')) score += 24;
  }

  // Time-of-day hints
  const timeLower = (spot.time || '').toLowerCase();
  if (/\b(morning|breakfast|early|8am|9am|10am)\b/.test(lowerPrompt)) {
    if (timeLower.includes('am') || timeLower.includes('07:') || timeLower.includes('08:') || timeLower.includes('09:')) score += 14;
    if (catNames.includes('drink')) score -= 22;
  }
  if (/\b(late|midnight|night|11pm|12am|1am|after dark)\b/.test(lowerPrompt)) {
    if (timeLower.includes('00:00') || timeLower.includes('01:00') || timeLower.includes('24 hours') || timeLower.includes('12 am') || timeLower.includes('1 am') || catNames.includes('drink') || catNames.includes('gedi')) {
      score += 18;
    }
  }

  return score;
}

function hydrateRecommendation(
  spot: SantaSpotInput,
  slotLabel: string,
  reason: string
): SantaRecommendation {
  const cats = getSpotCategories(spot);
  const primaryCat = cats[0] || spot.category || { id: '', name: 'Hidden Gems', icon: '💎' };

  return {
    spotId: spot.id,
    slotLabel,
    reason,
    spot: {
      id: spot.id,
      name: spot.name,
      area: spot.area,
      cityId: spot.cityId,
      cityName: spot.city?.name || 'India',
      locationUrl: spot.locationUrl ?? null,
      time: spot.time ?? null,
      price: spot.price ?? null,
      description: spot.description ?? null,
      submitterHandle: spot.submitterHandle ?? null,
      votes: spot.votes ?? 0,
      categoryId: primaryCat.id,
      categoryName: primaryCat.name,
      categoryIcon: primaryCat.icon,
      topReview: spot.reviews?.[0]?.text ?? null,
    },
  };
}

interface AISantaRawOutput {
  reply: string;
  mode: SantaMode;
  recommendations: { spotId: string; slotLabel: string; reason: string }[];
}

function parseAISantaJSON(
  rawText: string,
  candidateMap: Map<string, SantaSpotInput>
): AISantaRawOutput | null {
  try {
    const parsed = JSON.parse(rawText);
    if (typeof parsed?.reply !== 'string' || !parsed.reply.trim()) return null;

    const validModes: SantaMode[] = ['single_spot', 'plan', 'itinerary', 'clarify'];
    const mode: SantaMode = validModes.includes(parsed.mode) ? parsed.mode : 'plan';
    const rawRecs = Array.isArray(parsed.recommendations) ? parsed.recommendations : [];
    const seen = new Set<string>();
    const recommendations: AISantaRawOutput['recommendations'] = [];

    for (const r of rawRecs) {
      const spotId = String(r?.spotId || '').trim();
      if (!spotId || seen.has(spotId) || !candidateMap.has(spotId)) continue;
      seen.add(spotId);
      recommendations.push({
        spotId,
        slotLabel:
          typeof r?.slotLabel === 'string' && r.slotLabel.trim()
            ? r.slotLabel.trim().slice(0, 42)
            : 'Santa Pick',
        reason:
          typeof r?.reason === 'string' && r.reason.trim()
            ? r.reason.trim().slice(0, 180)
            : 'Matches your vibe and budget from our local database.',
      });
      if (recommendations.length >= 5) break;
    }

    return {
      reply: parsed.reply.trim().slice(0, 800),
      mode,
      recommendations,
    };
  } catch {
    return null;
  }
}

async function callOpenAICompatibleSanta(
  endpoint: string,
  apiKey: string,
  model: string,
  systemPrompt: string,
  messages: SantaChatMessage[],
  candidateMap: Map<string, SantaSpotInput>
): Promise<AISantaRawOutput | null> {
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
        { role: 'system', content: systemPrompt },
        ...messages.slice(-6).map((m) => ({ role: m.role, content: m.content })),
      ],
      temperature: 0.65,
    }),
  });

  if (!resp.ok) {
    const errText = await resp.text().catch(() => '');
    console.warn(`AI Santa provider ${model} returned ${resp.status}:`, errText.slice(0, 200));
    return null;
  }

  const data: any = await resp.json();
  const rawText = data?.choices?.[0]?.message?.content;
  return typeof rawText === 'string' ? parseAISantaJSON(rawText, candidateMap) : null;
}

export async function runAiSantaChat(params: {
  messages: SantaChatMessage[];
  allSpots: SantaSpotInput[];
  cities: { id: string; name: string }[];
  cityId?: string;
}): Promise<SantaChatResponse> {
  const cleanMessages = params.messages
    .filter((m) => m && typeof m.content === 'string' && m.content.trim())
    .map((m) => ({ role: m.role, content: m.content.trim().slice(0, 600) }));

  const latestUserMsg =
    [...cleanMessages].reverse().find((m) => m.role === 'user')?.content || '';

  // Filter eligible spots (excluding removed categories)
  let eligible = params.allSpots.filter((s) => getSpotCategories(s).length > 0);

  // Filter by selected city or city mentioned in prompt
  let targetCityName = 'All Cities';
  if (params.cityId && params.cityId !== 'all') {
    const explicit = params.cities.find((c) => c.id === params.cityId);
    if (explicit) {
      targetCityName = explicit.name;
      eligible = eligible.filter((s) => s.cityId === explicit.id);
    }
  } else if (latestUserMsg) {
    const detected = detectCityFromPrompt(latestUserMsg, params.cities);
    if (detected) {
      targetCityName = detected.name;
      eligible = eligible.filter((s) => s.cityId === detected.id);
    }
  }

  if (eligible.length === 0) {
    return {
      reply:
        "Ho ho—I couldn't find any spots matching that city in our database yet! Try selecting All Cities or another city.",
      mode: 'clarify',
      recommendations: [],
      aiPowered: false,
    };
  }

  const combinedContextPrompt = cleanMessages
    .filter((m) => m.role === 'user')
    .slice(-3)
    .map((m) => m.content)
    .join(' ');

  const scoredPool = eligible
    .map((spot) => ({
      spot,
      score: scoreSpotForPrompt(spot, combinedContextPrompt || latestUserMsg),
    }))
    .sort((a, b) => b.score - a.score);

  // Pick top ~32 candidates for Groq (fits comfortably inside free-tier TPM)
  const candidates = scoredPool.slice(0, 32).map((x) => x.spot);
  const candidateMap = new Map(candidates.map((s) => [s.id, s]));

  const catalogText = candidates
    .map((s) => {
      const cats = getSpotCategories(s).map((c) => c.name).join(', ');
      const desc = (s.description || '').replace(/\s+/g, ' ').trim().slice(0, 100);
      return `- id:"${s.id}" | name:"${s.name}" | city:${s.city?.name || ''} | area:${s.area} | cat:${cats} | hours:${s.time || 'Anytime'} | price:${s.price || 'Variable'} | votes:${s.votes || 0}${desc ? ` | note:"${desc}"` : ''}`;
    })
    .join('\n');

  const systemPrompt = `You are "AI Santa", a warm, witty, local Indian city concierge on BackdoorCity (current scope: ${targetCityName}).
Your job is to recommend a single spot, a hangout plan, or a full time-slotted itinerary matching the user's vibe, budget/spend, timing, and area—STRICTLY using ONLY spots from the Database Catalog provided below.

Strict rules:
1. NEVER invent, guess, or mention any spot name or place that is not in the Database Catalog below. Every recommendation MUST use an exact "id" from the catalog.
2. Match the user's request type:
   - If they ask for a single spot / one recommendation / best place -> mode: "single_spot" (1–2 spots).
   - If they ask for a plan / evening / hangout / date -> mode: "plan" (2–3 spots).
   - If they ask for an itinerary / full day / timed schedule -> mode: "itinerary" (3–4 spots in realistic chronological order with clock time slots like "11:00 AM · Coffee", "2:00 PM · Lunch", "6:00 PM · Sunset").
3. Respect budget/spending ("free", "under 200", "under 500", "₹₹", "splurge"), vibe, opening hours ("hours"), and city/neighborhood. If no spot fits an exact constraint (e.g. a spot in the catalog has price "Variable"), mention that transparently and pick the closest real DB matches.
4. Keep "reply" concise, festive (subtle Santa charm without overdoing emojis), and helpful (2–4 sentences max).

Return strict JSON ONLY:
{
  "reply": "string",
  "mode": "single_spot" | "plan" | "itinerary" | "clarify",
  "recommendations": [
    { "spotId": "exact-id-from-catalog", "slotLabel": "Best Match or 4:00 PM · Warmup", "reason": "1 concise sentence why it fits" }
  ]
}

Database Catalog (${candidates.length} verified spots):
${catalogText}`;

  const groqKey = process.env.GROQ_API_KEY;
  const geminiKey = process.env.GEMINI_API_KEY;
  const openAiKey = process.env.OPENAI_API_KEY;

  try {
    if (groqKey) {
      const primaryModel = process.env.GROQ_MODEL || 'llama-3.3-70b-versatile';
      const groqModels = Array.from(new Set([primaryModel, 'llama-3.1-8b-instant']));
      for (const model of groqModels) {
        const aiOut = await callOpenAICompatibleSanta(
          'https://api.groq.com/openai/v1/chat/completions',
          groqKey,
          model,
          systemPrompt,
          cleanMessages,
          candidateMap
        );
        if (aiOut) {
          return {
            reply: aiOut.reply,
            mode: aiOut.mode,
            recommendations: aiOut.recommendations.map((r) =>
              hydrateRecommendation(candidateMap.get(r.spotId)!, r.slotLabel, r.reason)
            ),
            aiPowered: true,
            provider: `groq:${model}`,
          };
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
            contents: [
              {
                parts: [
                  {
                    text: `${systemPrompt}\n\nConversation:\n${cleanMessages.map((m) => `${m.role}: ${m.content}`).join('\n')}`,
                  },
                ],
              },
            ],
            generationConfig: { responseMimeType: 'application/json', temperature: 0.65 },
          }),
        }
      );
      if (resp.ok) {
        const data: any = await resp.json();
        const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        const aiOut =
          typeof rawText === 'string' ? parseAISantaJSON(rawText, candidateMap) : null;
        if (aiOut) {
          return {
            reply: aiOut.reply,
            mode: aiOut.mode,
            recommendations: aiOut.recommendations.map((r) =>
              hydrateRecommendation(candidateMap.get(r.spotId)!, r.slotLabel, r.reason)
            ),
            aiPowered: true,
            provider: 'gemini:2.0-flash',
          };
        }
      }
    }

    if (openAiKey) {
      const aiOut = await callOpenAICompatibleSanta(
        'https://api.openai.com/v1/chat/completions',
        openAiKey,
        'gpt-4o-mini',
        systemPrompt,
        cleanMessages,
        candidateMap
      );
      if (aiOut) {
        return {
          reply: aiOut.reply,
          mode: aiOut.mode,
          recommendations: aiOut.recommendations.map((r) =>
            hydrateRecommendation(candidateMap.get(r.spotId)!, r.slotLabel, r.reason)
          ),
          aiPowered: true,
          provider: 'openai:gpt-4o-mini',
        };
      }
    }
  } catch (err) {
    console.warn('AI Santa LLM call failed, using DB matcher fallback:', err);
  }

  // Deterministic DB-only fallback
  const { mode, desiredCount } = inferRequestedIntent(latestUserMsg);
  const picked: SantaSpotInput[] = [];
  const usedCats = new Set<string>();
  for (const item of scoredPool) {
    if (picked.length >= desiredCount) break;
    const catName = getSpotCategories(item.spot)[0]?.name || '';
    if (desiredCount > 1 && usedCats.has(catName) && scoredPool.length > desiredCount + 2) {
      continue;
    }
    usedCats.add(catName);
    picked.push(item.spot);
  }
  if (picked.length === 0 && candidates[0]) {
    picked.push(candidates[0]);
  }

  const slotLabels =
    mode === 'itinerary'
      ? ['11:00 AM · First Stop', '2:30 PM · Midday', '6:00 PM · Golden Hour', '8:30 PM · Finale']
      : mode === 'plan'
        ? ['Stop 01 · Start', 'Stop 02 · Next', 'Stop 03 · Finish']
        : ['Santa Top Pick', 'Runner-up Pick'];

  const recommendations = picked.map((spot, idx) =>
    hydrateRecommendation(
      spot,
      slotLabels[idx] || `Pick #${idx + 1}`,
      spot.description || `Matched from BackdoorCity in ${spot.area}.`
    )
  );

  return {
    reply:
      mode === 'single_spot'
        ? `Ho ho! Here's a top verified spot from our ${targetCityName === 'All Cities' ? 'BackdoorCity' : targetCityName} database matching your prompt:`
        : `Here's a ${recommendations.length}-stop ${mode} curated straight from our ${targetCityName === 'All Cities' ? 'BackdoorCity' : targetCityName} database:`,
    mode,
    recommendations,
    aiPowered: false,
  };
}
