import { API_URL } from "@/lib/api";
import { filterVisibleCategories } from "@/lib/categories";

export type ItineraryVibe =
  | "surprise"
  | "cozy"
  | "foodie"
  | "date"
  | "hidden"
  | "nightlife";

export type ItineraryBudget = "any" | "budget" | "mid" | "splurge";

export type ItineraryTimeWindow =
  | "full_day"
  | "morning"
  | "afternoon"
  | "evening"
  | "custom";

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

export interface MysteryGiftPayload {
  shortCode?: string;
  cityId: string;
  cityName: string;
  vibe: ItineraryVibe;
  title: string;
  recipientName: string;
  senderName: string;
  note: string;
  stops: MysteryStop[];
  openedCount?: number;
  aiPowered?: boolean;
  provider?: string;
  thumbnail?: string;
  createdAt?: string;
}

export const MYSTERY_GIFT_THUMBNAILS: string[] = [
  "/mystery-gift-thumbnails/card-1.png",
  "/mystery-gift-thumbnails/card-2.png",
  "/mystery-gift-thumbnails/card-3.png",
  "/mystery-gift-thumbnails/card-4.png",
  "/mystery-gift-thumbnails/card-5.png",
  "/mystery-gift-thumbnails/card-6.png",
  "/mystery-gift-thumbnails/card-7.png",
  "/mystery-gift-thumbnails/card-8.png",
];

export function extractThumbnailIndex(thumbnail?: string | null): number | null {
  if (!thumbnail) return null;
  const match = thumbnail.match(/card-([1-8])\.png/);
  return match ? parseInt(match[1], 10) : null;
}

export function pickUniqueThumbnail(excludeUrl?: string): string {
  const pool = excludeUrl
    ? MYSTERY_GIFT_THUMBNAILS.filter((url) => url !== excludeUrl)
    : MYSTERY_GIFT_THUMBNAILS;
  return pool[Math.floor(Math.random() * pool.length)] || MYSTERY_GIFT_THUMBNAILS[0];
}

export function cycleGiftThumbnail(currentUrl?: string): string {
  const idx = currentUrl ? MYSTERY_GIFT_THUMBNAILS.indexOf(currentUrl) : -1;
  return MYSTERY_GIFT_THUMBNAILS[(idx + 1) % MYSTERY_GIFT_THUMBNAILS.length];
}

export function resolveGiftThumbnail(
  gift: Pick<MysteryGiftPayload, "thumbnail" | "shortCode" | "title" | "cityName">
): string {
  if (gift.thumbnail && MYSTERY_GIFT_THUMBNAILS.includes(gift.thumbnail)) {
    return gift.thumbnail;
  }
  const codeMatch = gift.shortCode?.match(/^([1-8])-/);
  if (codeMatch) {
    return MYSTERY_GIFT_THUMBNAILS[parseInt(codeMatch[1], 10) - 1];
  }
  const seed = `${gift.shortCode || ""}|${gift.title}|${gift.cityName}`;
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return MYSTERY_GIFT_THUMBNAILS[hash % MYSTERY_GIFT_THUMBNAILS.length];
}

export const VIBE_OPTIONS: {
  id: ItineraryVibe;
  label: string;
  icon: string;
  desc: string;
}[] = [
  { id: "surprise", label: "Surprise Me", icon: "🎁", desc: "A balanced mix of the city's best" },
  { id: "cozy", label: "Cozy & Slow", icon: "☕", desc: "Cafés, warm corners, slow wander" },
  { id: "foodie", label: "Foodie Trail", icon: "🥘", desc: "Legendary bites & local staples" },
  { id: "date", label: "Date Day", icon: "💐", desc: "Golden hour spots & quiet tables" },
  { id: "hidden", label: "Hidden Gems", icon: "💎", desc: "Off-the-map spots locals guard" },
  { id: "nightlife", label: "After Dark", icon: "🪩", desc: "Gedi routes, bars & late energy" },
];

export const BUDGET_OPTIONS: { id: ItineraryBudget; label: string }[] = [
  { id: "any", label: "Any spend" },
  { id: "budget", label: "Budget (Under ₹500)" },
  { id: "mid", label: "Mid-range (₹₹)" },
  { id: "splurge", label: "Treat Yourself" },
];

export const TIME_WINDOW_OPTIONS: {
  id: ItineraryTimeWindow;
  label: string;
  hours: string;
  icon: string;
}[] = [
  { id: "full_day", label: "Full Day", hours: "10:30 AM – 10:00 PM", icon: "☀️" },
  { id: "morning", label: "Morning & Brunch", hours: "8:30 AM – 1:30 PM", icon: "🥐" },
  { id: "afternoon", label: "Afternoon & Sunset", hours: "1:00 PM – 7:00 PM", icon: "🌤️" },
  { id: "evening", label: "Evening & Night", hours: "6:00 PM – 12:30 AM", icon: "🌙" },
  { id: "custom", label: "Custom Hours", hours: "Pick start & end", icon: "🕒" },
];

export const CLOCK_TIME_OPTIONS: string[] = [
  "8:00 AM",
  "9:00 AM",
  "10:00 AM",
  "11:00 AM",
  "12:00 PM",
  "1:00 PM",
  "2:00 PM",
  "3:00 PM",
  "4:00 PM",
  "5:00 PM",
  "6:00 PM",
  "7:00 PM",
  "8:00 PM",
  "9:00 PM",
  "10:00 PM",
  "11:00 PM",
  "12:00 AM",
];

export const GIFT_NOTE_PRESETS: string[] = [
  "Merry Christmas! Clear your afternoon — I let BackdoorCity pick our secret stops.",
  "No Googling allowed until you unwrap each stop. Happy holidays!",
  "My Christmas gift to you: one mystery day out, curated straight from local favorites.",
  "Bundle up and follow the clues. Coffee & detours are on me!",
];

interface RawSpot {
  id: string;
  name: string;
  area: string;
  locationUrl?: string | null;
  time?: string | null;
  price?: string | null;
  description?: string | null;
  desc?: string | null;
  submitterHandle?: string | null;
  votes?: number;
  category?: { id: string; name: string; icon: string } | null;
  categories?: { id: string; name: string; icon: string }[];
  reviews?: { text?: string; t?: string }[];
}

function getSpotCategories(spot: RawSpot) {
  const raw =
    Array.isArray(spot.categories) && spot.categories.length > 0
      ? spot.categories
      : spot.category
        ? [spot.category]
        : [];
  return filterVisibleCategories(raw);
}

function getCategoryScoreForVibe(catName: string, vibe: ItineraryVibe): number {
  const lower = catName.toLowerCase();
  switch (vibe) {
    case "cozy":
      if (lower.includes("coffee")) return 45;
      if (lower.includes("hidden")) return 32;
      if (lower.includes("food")) return 18;
      return 10;
    case "foodie":
      if (lower.includes("food")) return 48;
      if (lower.includes("coffee")) return 30;
      if (lower.includes("drink")) return 22;
      return 10;
    case "date":
      if (lower.includes("date")) return 50;
      if (lower.includes("coffee")) return 28;
      if (lower.includes("gedi") || lower.includes("hidden")) return 24;
      if (lower.includes("drink")) return 22;
      return 10;
    case "hidden":
      if (lower.includes("hidden")) return 52;
      if (lower.includes("gedi")) return 30;
      if (lower.includes("coffee") || lower.includes("food")) return 20;
      return 10;
    case "nightlife":
      if (lower.includes("drink")) return 50;
      if (lower.includes("gedi")) return 34;
      if (lower.includes("date") || lower.includes("food")) return 22;
      return 10;
    case "surprise":
    default:
      return 25;
  }
}

function getBudgetScore(price: string | null | undefined, budget: ItineraryBudget): number {
  if (budget === "any" || !price) return 0;
  const lower = price.toLowerCase();
  const isFreeOrLow =
    lower.includes("free") ||
    lower.includes("under 200") ||
    lower.includes("150") ||
    lower.includes("300") ||
    (lower.includes("₹") && !lower.includes("₹₹₹"));
  const isMid = lower.includes("200–700") || lower.includes("200-700") || lower.includes("₹₹");
  const isHigh = lower.includes("2000") || lower.includes("₹₹₹");

  if (budget === "budget") return isFreeOrLow ? 25 : isHigh ? -20 : 5;
  if (budget === "mid") return isMid ? 25 : 8;
  if (budget === "splurge") return isHigh ? 25 : isFreeOrLow ? 0 : 12;
  return 0;
}

function getTimeWindowScore(
  catName: string,
  spotTime: string | null | undefined,
  timeWindow: ItineraryTimeWindow
): number {
  const lowerCat = catName.toLowerCase();
  const lowerTime = (spotTime || "").toLowerCase();

  if (timeWindow === "morning") {
    let score = 0;
    if (lowerCat.includes("coffee")) score += 26;
    if (lowerCat.includes("food") || lowerCat.includes("hidden")) score += 14;
    if (lowerCat.includes("drink")) score -= 35;
    if (lowerTime.includes("am") || lowerTime.includes("morning") || lowerTime.includes("all day")) {
      score += 12;
    }
    return score;
  }

  if (timeWindow === "afternoon") {
    let score = 0;
    if (lowerCat.includes("coffee") || lowerCat.includes("hidden") || lowerCat.includes("food")) {
      score += 18;
    }
    if (lowerCat.includes("date") || lowerCat.includes("gedi")) score += 12;
    return score;
  }

  if (timeWindow === "evening") {
    let score = 0;
    if (lowerCat.includes("drink") || lowerCat.includes("date") || lowerCat.includes("gedi")) {
      score += 24;
    }
    if (lowerCat.includes("food")) score += 16;
    if (lowerTime.includes("evening") || lowerTime.includes("night") || lowerTime.includes("late")) {
      score += 14;
    }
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
  if (mer === "pm" && hours < 12) hours += 12;
  if (mer === "am" && hours === 12) hours = 0;
  return hours * 60 + mins;
}

function formatClockMinutes(totalMins: number): string {
  const normalized = ((totalMins % (24 * 60)) + 24 * 60) % (24 * 60);
  const h24 = Math.floor(normalized / 60);
  const m = normalized % 60;
  const mer = h24 >= 12 ? "PM" : "AM";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${mer}`;
}

function getTimeSlots(
  count: number,
  timeWindow: ItineraryTimeWindow,
  startTime?: string,
  endTime?: string
): string[] {
  if (timeWindow === "custom") {
    const startM = parseClockMinutes(startTime) ?? 11 * 60;
    let endM = parseClockMinutes(endTime) ?? startM + count * 120;
    if (endM <= startM) endM += 12 * 60;
    const span = Math.max(endM - startM, count * 60);
    const step = Math.floor(span / count);
    const labels = ["Warmup", "Detour", "Main Stop", "Finale"];
    return Array.from({ length: count }, (_, idx) => {
      const slotTime = formatClockMinutes(startM + idx * step);
      const label = idx === count - 1 ? "Finale" : labels[idx] || `Stop ${idx + 1}`;
      return `${slotTime} · ${label}`;
    });
  }

  if (timeWindow === "morning") {
    return count === 4
      ? ["8:45 AM · Morning Brew", "10:30 AM · Local Wander", "12:00 PM · Brunch Bite", "1:15 PM · Sweet Finish"]
      : ["9:00 AM · Morning Fuel", "10:45 AM · Mid-Morning Detour", "12:30 PM · Brunch Finale"];
  }

  if (timeWindow === "afternoon") {
    return count === 4
      ? ["1:30 PM · Lunch Spot", "3:15 PM · Coffee Break", "5:00 PM · Hidden Detour", "6:15 PM · Sunset View"]
      : ["1:30 PM · Afternoon Start", "3:45 PM · Coffee & Wander", "5:45 PM · Golden Hour"];
  }

  if (timeWindow === "evening") {
    return count === 4
      ? ["6:15 PM · Golden Hour", "7:45 PM · Dinner & Bites", "9:30 PM · Main Pour", "11:15 PM · Midnight Drive"]
      : ["6:30 PM · Evening Warmup", "8:30 PM · Dinner / Pour", "10:30 PM · Late-Night Finale"];
  }

  return count === 4
    ? ["10:30 AM · Morning Fuel", "1:30 PM · Afternoon Discovery", "5:30 PM · Golden Hour", "8:30 PM · After Dark"]
    : ["11:00 AM · Morning Start", "3:00 PM · Afternoon Detour", "7:30 PM · Evening Finale"];
}

function maskSpotName(text: string, spotName: string): string {
  let sanitized = text;
  const words = spotName
    .split(/\s+/)
    .map((w) => w.replace(/[^a-zA-Z0-9]/g, ""))
    .filter((w) => w.length >= 4);

  if (spotName.trim().length >= 3) {
    const escapedFull = spotName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    sanitized = sanitized.replace(new RegExp(escapedFull, "gi"), "this spot");
  }
  for (const w of words) {
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    sanitized = sanitized.replace(new RegExp(`\\b${escaped}\\b`, "gi"), "the place");
  }
  return sanitized;
}

function buildClue(spot: RawSpot, catName: string, timeSlot: string): string {
  const area = spot.area || "a tucked-away lane";
  const desc = (spot.description || spot.desc || "").trim();
  const cleanSnippet = desc ? maskSpotName(desc, spot.name) : "";
  const firstSentence = cleanSnippet.split(/[.!?]/)[0]?.trim();

  const lowerCat = catName.toLowerCase();
  const intro = lowerCat.includes("coffee")
    ? `Follow the espresso scent toward ${area}.`
    : lowerCat.includes("food")
      ? `Bring an appetite to ${area} for a local favorite.`
      : lowerCat.includes("drink")
        ? `Slip into ${area} when the lights turn low.`
        : lowerCat.includes("gedi")
          ? `Roll down the windows near ${area} for a scenic loop.`
          : lowerCat.includes("date")
            ? `A quiet corner around ${area} made for slow conversation.`
            : `A local-kept secret tucked inside ${area}.`;

  if (firstSentence && firstSentence.length > 18 && firstSentence.length < 130) {
    return `${intro} Hint: "${firstSentence}."`;
  }
  if (spot.price) {
    return `${intro} Expect ${spot.price}${spot.time ? ` · best around ${spot.time}` : ""}.`;
  }
  return `${intro} Unwrap when you reach ${timeSlot.toLowerCase()}.`;
}

function buildTitle(cityName: string, vibe: ItineraryVibe): string {
  const titles: Record<ItineraryVibe, string[]> = {
    surprise: [`The Secret ${cityName} Trail`, `Unwrapped in ${cityName}`, `Winter Detour: ${cityName}`],
    cozy: [`Warm Cups & Quiet Corners in ${cityName}`, `The Cozy ${cityName} Crawl`],
    foodie: [`The Midnight Bite Trail · ${cityName}`, `Locals-Only Feast in ${cityName}`],
    date: [`Golden Hour & After in ${cityName}`, `A Mystery Date in ${cityName}`],
    hidden: [`Backdoors & Hidden Gems · ${cityName}`, `Off the Map in ${cityName}`],
    nightlife: [`After Dark in ${cityName}`, `Late Lights & Routes · ${cityName}`],
  };
  const pool = titles[vibe] || titles.surprise;
  return pool[Math.floor(Math.random() * pool.length)];
}

export function curateMysteryItineraryFromSpots(params: {
  cityName: string;
  spots: RawSpot[];
  vibe?: ItineraryVibe;
  stopsCount?: number;
  budget?: ItineraryBudget;
  timeWindow?: ItineraryTimeWindow;
  startTime?: string;
  endTime?: string;
  excludeSpotIds?: string[];
}): { title: string; vibe: ItineraryVibe; stops: MysteryStop[]; aiPowered: boolean; provider?: string } {
  const vibe: ItineraryVibe = params.vibe || "surprise";
  const budget: ItineraryBudget = params.budget || "any";
  const timeWindow: ItineraryTimeWindow = params.timeWindow || "full_day";
  const requestedCount = Math.min(Math.max(params.stopsCount || 3, 2), 4);
  const excluded = new Set(params.excludeSpotIds || []);

  let candidates = params.spots.filter((s) => getSpotCategories(s).length > 0);
  const nonExcluded = candidates.filter((s) => !excluded.has(s.id));
  if (nonExcluded.length >= Math.min(requestedCount, candidates.length)) {
    candidates = nonExcluded;
  }

  const finalCount = Math.min(requestedCount, candidates.length);
  const timeSlots = getTimeSlots(finalCount, timeWindow, params.startTime, params.endTime);

  const picked: { spot: RawSpot; catName: string; catIcon: string }[] = [];
  const usedSpotIds = new Set<string>();
  const usedCatNames = new Set<string>();
  const usedAreas = new Set<string>();

  for (let i = 0; i < finalCount; i++) {
    const scored = candidates
      .filter((s) => !usedSpotIds.has(s.id))
      .map((spot) => {
        const cats = getSpotCategories(spot);
        let bestCat = cats[0] || { name: "Hidden Gems", icon: "💎" };
        let vibeScore = -999;
        for (const c of cats) {
          const s = getCategoryScoreForVibe(c.name, vibe);
          if (s > vibeScore) {
            vibeScore = s;
            bestCat = c;
          }
        }

        const timeScore = getTimeWindowScore(bestCat.name, spot.time, timeWindow);
        const voteBonus = Math.min((spot.votes || 0) * 1.5, 22);
        const reviewBonus = spot.reviews && spot.reviews.length > 0 ? 8 : 0;
        const budgetScore = getBudgetScore(spot.price, budget);
        const diversityBonus =
          (usedCatNames.has(bestCat.name) ? -18 : 16) +
          (usedAreas.has((spot.area || "").toLowerCase()) ? -10 : 8);
        const jitter = Math.random() * 20;

        let slotBonus = 0;
        const lowerCat = bestCat.name.toLowerCase();
        if (i === 0 && (lowerCat.includes("coffee") || lowerCat.includes("food"))) slotBonus += 14;
        if (
          i === finalCount - 1 &&
          (lowerCat.includes("drink") || lowerCat.includes("date") || lowerCat.includes("gedi"))
        ) {
          slotBonus += 14;
        }

        return {
          spot,
          catName: bestCat.name,
          catIcon: bestCat.icon,
          score: vibeScore + timeScore + voteBonus + reviewBonus + budgetScore + diversityBonus + slotBonus + jitter,
        };
      })
      .sort((a, b) => b.score - a.score);

    const chosen = scored[0];
    if (!chosen) break;
    usedSpotIds.add(chosen.spot.id);
    usedCatNames.add(chosen.catName);
    usedAreas.add((chosen.spot.area || "").toLowerCase());
    picked.push({
      spot: chosen.spot,
      catName: chosen.catName,
      catIcon: chosen.catIcon,
    });
  }

  const stops: MysteryStop[] = picked.map((p, idx) => {
    const timeSlot = timeSlots[idx] || `Stop 0${idx + 1}`;
    const topReview = p.spot.reviews?.[0]?.text || p.spot.reviews?.[0]?.t || null;
    return {
      order: idx + 1,
      timeSlot,
      clue: buildClue(p.spot, p.catName, timeSlot),
      spot: {
        id: p.spot.id,
        name: p.spot.name,
        area: p.spot.area,
        locationUrl: p.spot.locationUrl ?? null,
        time: p.spot.time ?? null,
        price: p.spot.price ?? null,
        description: p.spot.description ?? p.spot.desc ?? null,
        submitterHandle: p.spot.submitterHandle ?? null,
        votes: p.spot.votes ?? 0,
        categoryName: p.catName,
        categoryIcon: p.catIcon,
        topReview,
      },
    };
  });

  return {
    title: buildTitle(params.cityName, vibe),
    vibe,
    stops,
    aiPowered: false,
  };
}

function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const base64 =
    typeof btoa === "function"
      ? btoa(binary)
      : Buffer.from(bytes).toString("base64");
  return base64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromBase64Url(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((str.length + 3) % 4);
  if (typeof atob === "function") {
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }
  return new Uint8Array(Buffer.from(padded, "base64"));
}

export function encodeGiftToken(gift: MysteryGiftPayload): string {
  const compact = {
    v: 1,
    cid: gift.cityId,
    cn: gift.cityName,
    vb: gift.vibe,
    t: gift.title,
    to: gift.recipientName,
    fr: gift.senderName,
    n: gift.note,
    th: extractThumbnailIndex(gift.thumbnail) ?? undefined,
    s: gift.stops.map((st) => ({
      o: st.order,
      ts: st.timeSlot,
      cl: st.clue,
      sp: {
        i: st.spot.id,
        nm: st.spot.name,
        ar: st.spot.area,
        lu: st.spot.locationUrl,
        tm: st.spot.time,
        pr: st.spot.price,
        ds: st.spot.description,
        hd: st.spot.submitterHandle,
        vt: st.spot.votes,
        cn: st.spot.categoryName,
        ci: st.spot.categoryIcon,
        rv: st.spot.topReview,
      },
    })),
  };
  const json = JSON.stringify(compact);
  const bytes = new TextEncoder().encode(json);
  return `c_${toBase64Url(bytes)}`;
}

export function decodeGiftToken(token: string): MysteryGiftPayload | null {
  if (!token || !token.startsWith("c_")) return null;
  try {
    const bytes = fromBase64Url(token.slice(2));
    const json = new TextDecoder().decode(bytes);
    const parsed = JSON.parse(json);
    if (!parsed || !Array.isArray(parsed.s) || !parsed.cn) return null;

    const thumbNum = Number(parsed.th);
    const thumbnail =
      thumbNum >= 1 && thumbNum <= MYSTERY_GIFT_THUMBNAILS.length
        ? MYSTERY_GIFT_THUMBNAILS[thumbNum - 1]
        : undefined;

    return {
      shortCode: token,
      cityId: String(parsed.cid || ""),
      cityName: String(parsed.cn),
      vibe: (parsed.vb || "surprise") as ItineraryVibe,
      title: String(parsed.t || "Mystery Christmas Itinerary"),
      recipientName: String(parsed.to || "Friend"),
      senderName: String(parsed.fr || "Secret Santa"),
      note: String(parsed.n || ""),
      thumbnail,
      stops: (parsed.s as Array<{
        o?: number;
        ts?: string;
        cl?: string;
        sp?: {
          i?: string;
          nm?: string;
          ar?: string;
          lu?: string | null;
          tm?: string | null;
          pr?: string | null;
          ds?: string | null;
          hd?: string | null;
          vt?: number;
          cn?: string;
          ci?: string;
          rv?: string | null;
        };
      }>).map((st, idx) => ({
        order: Number(st.o || idx + 1),
        timeSlot: String(st.ts || `Stop 0${idx + 1}`),
        clue: String(st.cl || ""),
        spot: {
          id: String(st.sp?.i || `spot-${idx}`),
          name: String(st.sp?.nm || "Mystery Spot"),
          area: String(st.sp?.ar || ""),
          locationUrl: st.sp?.lu ?? null,
          time: st.sp?.tm ?? null,
          price: st.sp?.pr ?? null,
          description: st.sp?.ds ?? null,
          submitterHandle: st.sp?.hd ?? null,
          votes: Number(st.sp?.vt ?? 0),
          categoryName: String(st.sp?.cn || "Hidden Gems"),
          categoryIcon: String(st.sp?.ci || "💎"),
          topReview: st.sp?.rv ?? null,
        },
      })),
    };
  } catch {
    return null;
  }
}

export async function generateMysteryItineraryWithFallback(
  params: {
    cityId: string;
    cityName: string;
    vibe: ItineraryVibe;
    stopsCount: number;
    budget: ItineraryBudget;
    timeWindow: ItineraryTimeWindow;
    startTime?: string;
    endTime?: string;
    preferences?: string;
    excludeSpotIds?: string[];
  },
  token: string | null
): Promise<{
  title: string;
  vibe: ItineraryVibe;
  stops: MysteryStop[];
  aiPowered: boolean;
  provider?: string;
}> {
  if (!token) {
    throw new Error("Please sign in to generate a mystery itinerary.");
  }

  try {
    const res = await fetch(`${API_URL}/api/itinerary/generate`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(params),
    });
    if (res.status === 401) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || "Please sign in again to generate a mystery itinerary.");
    }
    if (res.ok) {
      const data = await res.json();
      if (Array.isArray(data?.stops) && data.stops.length > 0) {
        return {
          title: data.title,
          vibe: data.vibe || params.vibe,
          stops: data.stops,
          aiPowered: Boolean(data.aiPowered),
          provider: data.provider,
        };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.toLowerCase().includes("sign in")) {
      throw err;
    }
    console.warn("Backend itinerary generator unavailable, using spot list fallback:", err);
  }

  // Fallback to existing /api/spots endpoint
  const spotsRes = await fetch(`${API_URL}/api/spots?cityId=${encodeURIComponent(params.cityId)}`);
  if (!spotsRes.ok) {
    throw new Error("Could not load spots for this city.");
  }
  const spots: RawSpot[] = await spotsRes.json();
  const curated = curateMysteryItineraryFromSpots({
    cityName: params.cityName,
    spots,
    vibe: params.vibe,
    stopsCount: params.stopsCount,
    budget: params.budget,
    timeWindow: params.timeWindow,
    startTime: params.startTime,
    endTime: params.endTime,
    excludeSpotIds: params.excludeSpotIds,
  });

  if (curated.stops.length === 0) {
    throw new Error(`Not enough spots in ${params.cityName} yet to create a mystery itinerary.`);
  }
  return curated;
}

export async function saveMysteryGiftWithFallback(
  gift: MysteryGiftPayload,
  token: string | null
): Promise<{ shareCode: string; persisted: boolean }> {
  if (!token) {
    throw new Error("Please sign in to create a shareable gift card link.");
  }

  try {
    const res = await fetch(`${API_URL}/api/gifts`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({
        cityId: gift.cityId,
        cityName: gift.cityName,
        vibe: gift.vibe,
        title: gift.title,
        recipientName: gift.recipientName,
        senderName: gift.senderName,
        note: gift.note,
        thumbnail: extractThumbnailIndex(gift.thumbnail),
        stops: gift.stops,
      }),
    });
    if (res.status === 401) {
      const err = await res.json().catch(() => ({}));
      throw new Error(err?.error || "Please sign in again to save your gift card.");
    }
    if (res.ok) {
      const data = await res.json();
      if (data?.shortCode) {
        return { shareCode: String(data.shortCode), persisted: true };
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.toLowerCase().includes("sign in")) {
      throw err;
    }
    console.warn("Backend gift persistence unavailable, using self-contained gift token:", err);
  }

  return { shareCode: encodeGiftToken(gift), persisted: false };
}

export async function fetchMysteryGiftByCode(code: string): Promise<MysteryGiftPayload | null> {
  if (code.startsWith("c_")) {
    return decodeGiftToken(code);
  }

  try {
    const res = await fetch(`${API_URL}/api/gifts/${encodeURIComponent(code)}`, {
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = await res.json();
    const stops = Array.isArray(data?.stopsJson) ? data.stopsJson : [];
    if (!stops.length) return null;

    return {
      shortCode: data.shortCode,
      cityId: data.cityId,
      cityName: data.cityName,
      vibe: (data.vibe || "surprise") as ItineraryVibe,
      title: data.title,
      recipientName: data.recipientName,
      senderName: data.senderName,
      note: data.note,
      thumbnail: resolveGiftThumbnail({
        shortCode: data.shortCode,
        title: data.title,
        cityName: data.cityName,
      }),
      stops,
      openedCount: data.openedCount,
      createdAt: data.createdAt,
    };
  } catch {
    return null;
  }
}
