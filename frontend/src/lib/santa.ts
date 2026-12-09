import { API_URL } from "@/lib/api";
import { filterVisibleCategories } from "@/lib/categories";

export type SantaMode = "single_spot" | "plan" | "itinerary" | "clarify";

export interface SantaChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface SantaRecommendedSpot {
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
}

export interface SantaRecommendation {
  spotId: string;
  slotLabel: string;
  reason: string;
  spot: SantaRecommendedSpot;
}

export interface SantaChatResponse {
  reply: string;
  mode: SantaMode;
  recommendations: SantaRecommendation[];
  aiPowered: boolean;
  provider?: string;
}

export const SANTA_QUICK_PROMPTS: { label: string; prompt: string }[] = [
  {
    label: "☕ Coffee under ₹500",
    prompt: "Suggest a cozy coffee spot under ₹500 for a relaxed afternoon",
  },
  {
    label: "🎄 Christmas hangout plan",
    prompt: "Make a 3-stop festive evening plan with great food and Christmas vibes",
  },
  {
    label: "🗺️ Full day itinerary",
    prompt: "Build me a full day itinerary from 11am to 9pm mixing coffee, food, and hidden gems",
  },
  {
    label: "💎 Free hidden gem",
    prompt: "Recommend one underrated hidden gem that is free or super budget-friendly",
  },
];

interface RawDbSpot {
  id: string;
  name: string;
  area: string;
  cityId: string;
  city?: { id: string; name: string } | null;
  categoryId?: string;
  category?: { id: string; name: string; icon: string } | null;
  categories?: { id: string; name: string; icon: string }[];
  locationUrl?: string | null;
  time?: string | null;
  price?: string | null;
  description?: string | null;
  desc?: string | null;
  submitterHandle?: string | null;
  votes?: number;
  tags?: string[];
  reviews?: { text?: string; t?: string }[];
}

function inferIntent(prompt: string): { mode: SantaMode; count: number } {
  const lower = prompt.toLowerCase();
  if (/\b(itinerary|full day|schedule|timeline|morning to night|day out|crawl)\b/.test(lower)) {
    return { mode: "itinerary", count: 4 };
  }
  if (/\b(plan|date plan|hangout|evening|few spots|couple of places|route)\b/.test(lower)) {
    return { mode: "plan", count: 3 };
  }
  return { mode: "single_spot", count: 1 };
}

function scoreDbSpot(spot: RawDbSpot, prompt: string): number {
  const lower = prompt.toLowerCase();
  const tokens = lower
    .replace(/[^a-z0-9₹\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3);
  const cats = filterVisibleCategories(
    Array.isArray(spot.categories) && spot.categories.length > 0
      ? spot.categories
      : spot.category
        ? [spot.category]
        : []
  );
  const catNames = cats.map((c) => c.name.toLowerCase()).join(" ");
  const hay = [
    spot.name,
    spot.area,
    spot.city?.name || "",
    catNames,
    spot.description || spot.desc || "",
    ...(spot.tags || []),
  ]
    .join(" ")
    .toLowerCase();

  let score = Math.min((spot.votes || 0) * 1.5, 20);
  for (const t of tokens) {
    if (hay.includes(t)) score += 14;
  }
  if (/\b(coffee|cafe|chai)\b/.test(lower) && catNames.includes("coffee")) score += 26;
  if (/\b(food|eat|dinner|lunch|pizza|dosa|momos)\b/.test(lower) && catNames.includes("food")) score += 26;
  if (/\b(drink|bar|cocktail|party|club|nightlife)\b/.test(lower) && catNames.includes("drink")) score += 28;
  if (/\b(date|romantic|aesthetic)\b/.test(lower) && catNames.includes("date")) score += 26;
  if (/\b(hidden|secret|quiet|museum|park)\b/.test(lower) && catNames.includes("hidden")) score += 26;
  if (/\b(drive|gedi|car)\b/.test(lower) && catNames.includes("gedi")) score += 28;

  const pLower = (spot.price || "").toLowerCase();
  if (/\b(free|zero)\b/.test(lower) && pLower.includes("free")) score += 30;
  if (/\b(budget|cheap|under 500|under 200)\b/.test(lower)) {
    if (pLower.includes("free") || pLower.includes("under 200") || pLower.includes("200–700")) score += 22;
    else if (pLower.includes("₹₹₹")) score -= 16;
  }
  return score;
}

export async function askAiSanta(
  params: {
    messages: SantaChatMessage[];
    cityId?: string;
  },
  token: string | null
): Promise<SantaChatResponse> {
  if (!token) {
    throw new Error("Please sign in to chat with AI Santa.");
  }

  try {
    const res = await fetch(`${API_URL}/api/santa/chat`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    if (res.status === 401) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || "Please sign in again to chat with AI Santa.");
    }
    if (res.ok) {
      return (await res.json()) as SantaChatResponse;
    }
    if (res.status !== 404) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || "AI Santa couldn't respond right now.");
    }
  } catch (err) {
    if (err instanceof Error && !err.message.includes("Failed to fetch")) {
      throw err;
    }
  }

  // Fallback against /api/spots (strictly real DB spots only)
  const qParams = new URLSearchParams();
  if (params.cityId && params.cityId !== "all") {
    qParams.set("cityId", params.cityId);
  }
  const spotsRes = await fetch(`${API_URL}/api/spots?${qParams.toString()}`);
  if (!spotsRes.ok) {
    throw new Error("Could not connect to BackdoorCity database.");
  }
  const rawSpots: RawDbSpot[] = await spotsRes.json();
  const eligible = rawSpots.filter((s) => {
    const cats = filterVisibleCategories(
      Array.isArray(s.categories) && s.categories.length > 0
        ? s.categories
        : s.category
          ? [s.category]
          : []
    );
    return cats.length > 0;
  });

  const latestPrompt =
    [...params.messages].reverse().find((m) => m.role === "user")?.content || "";
  const { mode, count } = inferIntent(latestPrompt);

  const ranked = eligible
    .map((spot) => ({ spot, score: scoreDbSpot(spot, latestPrompt) }))
    .sort((a, b) => b.score - a.score);

  const chosen: RawDbSpot[] = [];
  const usedCats = new Set<string>();
  for (const item of ranked) {
    if (chosen.length >= count) break;
    const catName = item.spot.category?.name || item.spot.categories?.[0]?.name || "";
    if (count > 1 && usedCats.has(catName) && ranked.length > count + 2) continue;
    usedCats.add(catName);
    chosen.push(item.spot);
  }

  const slots =
    mode === "itinerary"
      ? ["11:00 AM · Start", "2:30 PM · Midday", "6:00 PM · Sunset", "8:30 PM · Finale"]
      : mode === "plan"
        ? ["Stop 01", "Stop 02", "Stop 03"]
        : ["Santa Top Pick"];

  const recommendations: SantaRecommendation[] = chosen.map((s, idx) => {
    const cat = s.category || s.categories?.[0] || { id: "", name: "Hidden Gems", icon: "💎" };
    return {
      spotId: s.id,
      slotLabel: slots[idx] || `Pick #${idx + 1}`,
      reason: s.description || s.desc || `Real community spot in ${s.area}.`,
      spot: {
        id: s.id,
        name: s.name,
        area: s.area,
        cityId: s.cityId,
        cityName: s.city?.name || "India",
        locationUrl: s.locationUrl ?? null,
        time: s.time ?? null,
        price: s.price ?? null,
        description: s.description ?? s.desc ?? null,
        submitterHandle: s.submitterHandle ?? null,
        votes: s.votes ?? 0,
        categoryId: cat.id,
        categoryName: cat.name,
        categoryIcon: cat.icon,
        topReview: s.reviews?.[0]?.text || s.reviews?.[0]?.t || null,
      },
    };
  });

  return {
    reply:
      recommendations.length > 0
        ? `Ho ho! Here ${recommendations.length === 1 ? "is a verified spot" : `is a ${recommendations.length}-stop ${mode}`} pulled straight from our BackdoorCity database:`
        : "I couldn't find matching spots in the database for that city yet.",
    mode,
    recommendations,
    aiPowered: false,
  };
}
