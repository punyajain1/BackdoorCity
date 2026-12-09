"use client";

import React, { useState } from "react";
import { SignInButton, SignUpButton, useAuth, useUser } from "@clerk/nextjs";
import ChristmasGiftCard from "@/components/gift/ChristmasGiftCard";
import { ChristmasTreeIcon, FestiveDots } from "@/components/ui/ChristmasTheme";
import {
  BUDGET_OPTIONS,
  CLOCK_TIME_OPTIONS,
  GIFT_NOTE_PRESETS,
  ItineraryBudget,
  ItineraryTimeWindow,
  ItineraryVibe,
  MysteryGiftPayload,
  TIME_WINDOW_OPTIONS,
  VIBE_OPTIONS,
  MYSTERY_GIFT_THUMBNAILS,
  cycleGiftThumbnail,
  generateMysteryItineraryWithFallback,
  pickUniqueThumbnail,
  saveMysteryGiftWithFallback,
} from "@/lib/mysteryGift";

export interface GiftCityOption {
  id: string;
  name: string;
  icon?: string | null;
  _count?: { spots?: number };
}

interface MysteryGiftBuilderProps {
  cities: GiftCityOption[];
  initialCityId?: string;
}

function buildSampleGiftPreview(params: {
  cityId: string;
  cityName: string;
  vibe: ItineraryVibe;
  timeWindow: ItineraryTimeWindow;
  startTime: string;
  endTime: string;
  stopsCount: number;
  recipientName: string;
  senderName: string;
  note: string;
}): MysteryGiftPayload {
  const slotLabels =
    params.timeWindow === "morning"
      ? ["9:00 AM · Morning Fuel", "10:45 AM · Mid-Morning Detour", "12:15 PM · Brunch Finale", "1:15 PM · Sweet Finish"]
      : params.timeWindow === "afternoon"
        ? ["1:30 PM · Afternoon Start", "3:30 PM · Coffee & Wander", "5:30 PM · Golden Hour", "6:45 PM · Sunset Bite"]
        : params.timeWindow === "evening"
          ? ["6:30 PM · Evening Warmup", "8:15 PM · Dinner & Bites", "10:00 PM · Main Pour", "11:30 PM · Midnight Drive"]
          : params.timeWindow === "custom"
            ? [`${params.startTime} · First Stop`, "Mid-window · Secret Detour", "Later · Main Highlight", `${params.endTime} · Finale`]
            : ["11:00 AM · Morning Start", "2:30 PM · Afternoon Detour", "6:00 PM · Golden Hour", "8:45 PM · After Dark"];

  const sampleStops = [
    {
      name: "Tucked-Away Roastery (Sample)",
      area: "Artsy Quarter",
      categoryName: "Coffee",
      categoryIcon: "☕",
      price: "₹₹ 200–700",
      time: "9am – 8pm",
      clue: `Follow the espresso scent toward a quiet courtyard in ${params.cityName} where nobody rushes you.`,
      desc: "Sample stop: your real itinerary will pull a top-rated local coffee or warmup spot from the database.",
    },
    {
      name: "Secret Alley Kitchen (Sample)",
      area: "Old Town Lane",
      categoryName: "Food",
      categoryIcon: "🥘",
      price: "₹ under 200",
      time: "12pm – 10pm",
      clue: `Bring an appetite to a century-old lane in ${params.cityName} known mostly to locals.`,
      desc: "Sample stop: Groq AI will sequence a real food or hidden gem spot matching your timing and budget.",
    },
    {
      name: "Hidden Sunset Overlook (Sample)",
      area: "Heritage Ridge",
      categoryName: "Hidden Gems",
      categoryIcon: "💎",
      price: "Free",
      time: "5pm – 8pm",
      clue: `A calm stone perch in ${params.cityName} with golden-hour light and zero tourist crowds.`,
      desc: "Sample stop: unwrap real local gems, gedi routes, or date spots curated by AI.",
    },
    {
      name: "After-Dark Listening Room (Sample)",
      area: "South Block",
      categoryName: "Drinks?",
      categoryIcon: "🪩",
      price: "₹₹₹ 700–2000",
      time: "7pm – 1am",
      clue: `Slip behind an unmarked door in ${params.cityName} when the evening lights turn low.`,
      desc: "Sample stop: a real late-evening hangout tailored to your chosen vibe.",
    },
  ];

  const count = Math.min(Math.max(params.stopsCount, 3), 4);
  const vibeThumbMap: Record<ItineraryVibe, string> = {
    surprise: MYSTERY_GIFT_THUMBNAILS[0],
    cozy: MYSTERY_GIFT_THUMBNAILS[2],
    foodie: MYSTERY_GIFT_THUMBNAILS[1],
    date: MYSTERY_GIFT_THUMBNAILS[3],
    hidden: MYSTERY_GIFT_THUMBNAILS[4],
    nightlife: MYSTERY_GIFT_THUMBNAILS[7],
  };

  return {
    cityId: params.cityId,
    cityName: params.cityName,
    vibe: params.vibe,
    title: `Sample: Secret ${params.cityName} Trail`,
    recipientName: params.recipientName.trim() || "Friend",
    senderName: params.senderName.trim() || "Secret Santa",
    note: params.note.trim() || GIFT_NOTE_PRESETS[0],
    thumbnail: vibeThumbMap[params.vibe] || MYSTERY_GIFT_THUMBNAILS[0],
    stops: sampleStops.slice(0, count).map((s, idx) => ({
      order: idx + 1,
      timeSlot: slotLabels[idx] || `Stop 0${idx + 1}`,
      clue: s.clue,
      spot: {
        id: `sample-${idx + 1}`,
        name: s.name,
        area: s.area,
        locationUrl: null,
        time: s.time,
        price: s.price,
        description: s.desc,
        submitterHandle: "@backdoorcity",
        votes: 24 - idx * 3,
        categoryName: s.categoryName,
        categoryIcon: s.categoryIcon,
        topReview: "This is a live sample preview — sign in to curate real spots from BackdoorCity.",
      },
    })),
  };
}

export default function MysteryGiftBuilder({
  cities,
  initialCityId,
}: MysteryGiftBuilderProps) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();

  const availableCities = cities.filter((c) => (c._count?.spots ?? 1) > 0);
  const [selectedCityId, setSelectedCityId] = useState<string>(
    initialCityId || availableCities[0]?.id || ""
  );
  const [vibe, setVibe] = useState<ItineraryVibe>("surprise");
  const [timeWindow, setTimeWindow] = useState<ItineraryTimeWindow>("full_day");
  const [startTime, setStartTime] = useState<string>("4:00 PM");
  const [endTime, setEndTime] = useState<string>("10:00 PM");
  const [preferences, setPreferences] = useState<string>("");
  const [stopsCount, setStopsCount] = useState<number>(3);
  const [budget, setBudget] = useState<ItineraryBudget>("any");

  const [recipientName, setRecipientName] = useState<string>("");
  const [senderName, setSenderName] = useState<string>(
    user?.firstName || user?.username || ""
  );
  const [note, setNote] = useState<string>(GIFT_NOTE_PRESETS[0]);

  const [generating, setGenerating] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const [draftGift, setDraftGift] = useState<MysteryGiftPayload | null>(null);
  const [shareUrl, setShareUrl] = useState<string>("");
  const [copied, setCopied] = useState<boolean>(false);

  const selectedCity =
    availableCities.find((c) => c.id === selectedCityId) || availableCities[0];

  const sampleGift = buildSampleGiftPreview({
    cityId: selectedCity?.id || "sample",
    cityName: selectedCity?.name || "Delhi NCR",
    vibe,
    timeWindow,
    startTime,
    endTime,
    stopsCount,
    recipientName,
    senderName: senderName || user?.firstName || "",
    note,
  });

  const handleGenerate = async (excludePrevious = false) => {
    if (!isSignedIn) {
      setError("Please sign in to generate a mystery itinerary.");
      return;
    }
    if (!selectedCity) {
      setError("Please select a city first.");
      return;
    }
    setError("");
    setGenerating(true);
    setShareUrl("");

    try {
      const token = await getToken();
      if (!token) {
        setError("Authentication session expired. Please sign in again.");
        return;
      }

      const excludeSpotIds =
        excludePrevious && draftGift ? draftGift.stops.map((s) => s.spot.id) : [];

      const result = await generateMysteryItineraryWithFallback(
        {
          cityId: selectedCity.id,
          cityName: selectedCity.name,
          vibe,
          stopsCount,
          budget,
          timeWindow,
          startTime: timeWindow === "custom" ? startTime : undefined,
          endTime: timeWindow === "custom" ? endTime : undefined,
          preferences: preferences.trim() || undefined,
          excludeSpotIds,
        },
        token
      );

      setDraftGift({
        cityId: selectedCity.id,
        cityName: selectedCity.name,
        vibe: result.vibe,
        title: result.title,
        recipientName: recipientName.trim() || "Friend",
        senderName: senderName.trim() || user?.firstName || "Secret Santa",
        note: note.trim() || GIFT_NOTE_PRESETS[0],
        thumbnail: pickUniqueThumbnail(draftGift?.thumbnail),
        stops: result.stops,
        aiPowered: result.aiPowered,
        provider: result.provider,
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Could not curate a mystery itinerary right now.";
      setError(msg);
    } finally {
      setGenerating(false);
    }
  };

  const handleCreateGiftLink = async () => {
    if (!draftGift) return;
    if (!isSignedIn) {
      setError("Please sign in to create a shareable gift card link.");
      return;
    }
    setSaving(true);
    setError("");

    const finalizedGift: MysteryGiftPayload = {
      ...draftGift,
      recipientName: recipientName.trim() || "Friend",
      senderName: senderName.trim() || user?.firstName || "Secret Santa",
      note: note.trim() || GIFT_NOTE_PRESETS[0],
    };

    try {
      const token = await getToken();
      if (!token) {
        setError("Authentication session expired. Please sign in again.");
        return;
      }
      const { shareCode } = await saveMysteryGiftWithFallback(finalizedGift, token);
      const url = `${window.location.origin}/gift/${shareCode}`;
      setDraftGift(finalizedGift);
      setShareUrl(url);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to create shareable gift card link. Please try again.";
      setError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleCopyShareUrl = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  const shareText = draftGift
    ? `🎁 I made ${
        draftGift.recipientName === "Friend" ? "you" : draftGift.recipientName
      } a mystery Christmas itinerary in ${draftGift.cityName} on BackdoorCity — tap to unwrap your ${
        draftGift.stops.length
      } secret stops!`
    : "";

  return (
    <div className="animate-in fade-in duration-300 space-y-6">
      {/* Header Bento */}
      <div className="rounded-2xl border border-[#242424] bg-[#0a0a0a] p-6 md:p-7 relative overflow-hidden">
        <div
          className="absolute top-0 left-0 right-0 h-[2px] opacity-85"
          style={{
            background:
              "repeating-linear-gradient(90deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px, #16a34a 28px, #16a34a 42px)",
          }}
        />
        <div className="flex flex-wrap items-center gap-2.5 mb-3">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#111] border border-[#2a2a2a] text-[10px] font-semibold tracking-[0.2em] uppercase text-[#ccc]">
            <ChristmasTreeIcon className="w-3 h-3" />
            <span>AI Mystery Gift Card</span>
            <FestiveDots />
          </span>
        </div>
        <h1 className="text-[28px] md:text-[38px] font-bold text-white tracking-tight leading-[1.12] mb-2">
          Gift a Mystery Day Out.
        </h1>
        <p className="text-[14px] text-[#888] leading-relaxed max-w-[580px]">
          Our curator picks real local spots from BackdoorCity, seals them behind atmospheric clues,
          and wraps them into a digital Christmas gift card. Your friend only discovers where they&apos;re
          going when they unwrap it.
        </p>
      </div>

      {/* Interactive Configurator Form + Live Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:items-start">
        <div className="lg:col-span-5 space-y-5 rounded-2xl border border-[#222] bg-[#0a0a0a] p-5 md:p-6">
          {/* City */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
              1. Destination City
            </label>
            <select
              value={selectedCity?.id || ""}
              onChange={(e) => {
                setSelectedCityId(e.target.value);
                setDraftGift(null);
                setShareUrl("");
              }}
              className="w-full bg-black border border-[#2e2e2e] rounded-lg px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#555] transition-colors"
            >
              {availableCities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon ? `${c.icon} ` : ""}
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          {/* Vibe */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
              2. Pick the Vibe
            </label>
            <div className="grid grid-cols-2 gap-2">
              {VIBE_OPTIONS.map((opt) => {
                const active = vibe === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setVibe(opt.id);
                      setShareUrl("");
                    }}
                    className={`text-left p-2.5 rounded-lg border transition-colors ${
                      active
                        ? "bg-[#1a1a1a] border-white/60 text-white"
                        : "bg-black border-[#242424] text-[#999] hover:border-[#444] hover:text-white"
                    }`}
                  >
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold mb-0.5">
                      <span>{opt.icon}</span>
                      <span>{opt.label}</span>
                    </div>
                    <div className="text-[10px] text-[#666] leading-snug">{opt.desc}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Timing & Schedule */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
              3. Timing &amp; Schedule
            </label>
            <div className="grid grid-cols-2 gap-2">
              {TIME_WINDOW_OPTIONS.map((opt) => {
                const active = timeWindow === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTimeWindow(opt.id);
                      setShareUrl("");
                    }}
                    className={`text-left p-2.5 rounded-lg border transition-colors ${
                      opt.id === "custom" ? "col-span-2" : ""
                    } ${
                      active
                        ? "bg-[#1a1a1a] border-white/60 text-white"
                        : "bg-black border-[#242424] text-[#999] hover:border-[#444] hover:text-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-[12px] font-semibold">
                      <span className="flex items-center gap-1.5">
                        <span>{opt.icon}</span>
                        <span>{opt.label}</span>
                      </span>
                      <span className="text-[10px] font-normal text-[#777]">{opt.hours}</span>
                    </div>
                  </button>
                );
              })}
            </div>

            {timeWindow === "custom" && (
              <div className="grid grid-cols-2 gap-2.5 mt-2.5">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#666] mb-1">
                    Start time
                  </label>
                  <select
                    value={startTime}
                    onChange={(e) => {
                      setStartTime(e.target.value);
                      setShareUrl("");
                    }}
                    className="w-full bg-black border border-[#2e2e2e] rounded-lg px-2.5 py-2 text-[12px] text-white outline-none focus:border-[#555]"
                  >
                    {CLOCK_TIME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-[#666] mb-1">
                    End time
                  </label>
                  <select
                    value={endTime}
                    onChange={(e) => {
                      setEndTime(e.target.value);
                      setShareUrl("");
                    }}
                    className="w-full bg-black border border-[#2e2e2e] rounded-lg px-2.5 py-2 text-[12px] text-white outline-none focus:border-[#555]"
                  >
                    {CLOCK_TIME_OPTIONS.map((t) => (
                      <option key={t} value={t}>
                        {t}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}
          </div>

          {/* Stops & Budget */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
                Stops
              </label>
              <div className="grid grid-cols-2 gap-1.5">
                {[3, 4].map((count) => (
                  <button
                    key={count}
                    type="button"
                    onClick={() => setStopsCount(count)}
                    className={`py-2 rounded-lg border text-[12px] font-medium transition-colors ${
                      stopsCount === count
                        ? "bg-white text-black border-white"
                        : "bg-black text-[#999] border-[#262626] hover:text-white"
                    }`}
                  >
                    {count} stops
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
                Budget
              </label>
              <select
                value={budget}
                onChange={(e) => setBudget(e.target.value as ItineraryBudget)}
                className="w-full bg-black border border-[#2e2e2e] rounded-lg px-2.5 py-2 text-[12px] text-white outline-none focus:border-[#555]"
              >
                {BUDGET_OPTIONS.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Optional AI Preferences */}
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
              Extra Preferences (Optional)
            </label>
            <input
              value={preferences}
              onChange={(e) => {
                setPreferences(e.target.value);
                setShareUrl("");
              }}
              placeholder="e.g. near South Delhi, chill rooftops, veg-friendly..."
              className="w-full bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[12px] text-white outline-none focus:border-[#555] placeholder-[#555]"
            />
          </div>

          {/* Personalization */}
          <div className="space-y-3 pt-2 border-t border-[#1d1d1d]">
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666]">
              4. Personalize Your Gift Card
            </label>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                value={recipientName}
                onChange={(e) => {
                  setRecipientName(e.target.value);
                  setShareUrl("");
                  if (draftGift) {
                    setDraftGift({ ...draftGift, recipientName: e.target.value || "Friend" });
                  }
                }}
                placeholder="To: Friend's name"
                className="bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
              />
              <input
                value={senderName}
                onChange={(e) => {
                  setSenderName(e.target.value);
                  setShareUrl("");
                  if (draftGift) {
                    setDraftGift({
                      ...draftGift,
                      senderName: e.target.value || "Secret Santa",
                    });
                  }
                }}
                placeholder="From: Your name"
                className="bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
              />
            </div>

            <textarea
              value={note}
              onChange={(e) => {
                setNote(e.target.value);
                setShareUrl("");
                if (draftGift) {
                  setDraftGift({ ...draftGift, note: e.target.value });
                }
              }}
              placeholder="Write a personal Christmas note..."
              className="w-full bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555] min-h-[72px] resize-none"
            />

            <div className="flex flex-wrap gap-1.5">
              {GIFT_NOTE_PRESETS.map((preset, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => {
                    setNote(preset);
                    setShareUrl("");
                    if (draftGift) setDraftGift({ ...draftGift, note: preset });
                  }}
                  className="text-[10px] px-2 py-1 rounded-md border border-[#262626] bg-black text-[#888] hover:text-white hover:border-[#444] transition-colors"
                >
                  Preset #{i + 1}
                </button>
              ))}
            </div>
          </div>

          {error && (
            <div className="text-[12px] text-red-400 border border-red-400/30 bg-red-400/5 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {!isLoaded ? (
            <button
              type="button"
              disabled
              className="w-full py-2.5 px-4 rounded-xl bg-white/70 text-black text-[13px] font-semibold opacity-60"
            >
              Checking sign-in...
            </button>
          ) : !isSignedIn ? (
            <SignInButton mode="modal">
              <button
                type="button"
                className="w-full py-2.5 px-4 rounded-xl bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
              >
                🔒 Sign in to Generate Mystery Itinerary
              </button>
            </SignInButton>
          ) : (
            <button
              type="button"
              onClick={() => handleGenerate(false)}
              disabled={generating || !selectedCity}
              className="w-full py-2.5 px-4 rounded-xl bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-50 cursor-pointer"
            >
              {generating
                ? "Curating mystery stops..."
                : draftGift
                  ? "✨ Re-generate Mystery Itinerary"
                  : "✨ Generate Mystery Itinerary"}
            </button>
          )}
        </div>

        {/* Right Preview & Share Panel */}
        <div className="lg:col-span-7 lg:sticky lg:top-0 lg:max-h-[calc(100vh-4rem)] lg:overflow-y-auto lg:overscroll-contain lg:pr-1 space-y-4">
          {!draftGift ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-[#111] border border-[#2c2c2c] text-[#ccc]">
                  <span>✨</span>
                  <span>
                    Interactive Sample Preview —{" "}
                    {isSignedIn
                      ? "hit Generate to curate real spots"
                      : "sign in to generate real spots & share"}
                  </span>
                </span>
              </div>

              <ChristmasGiftCard gift={sampleGift} isPreview={true} isSample={true} />

              <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="text-[14px] font-semibold text-white">
                    {isSignedIn
                      ? `Ready to curate real ${selectedCity?.name || ""} spots?`
                      : "Sign in to generate your final gift card"}
                  </div>
                  <div className="text-[12px] text-[#777]">
                    {isSignedIn
                      ? "AI will select real BackdoorCity destinations matching your timing and vibe."
                      : "Your form choices are saved. Recipients can unwrap your shared link without logging in."}
                  </div>
                </div>

                {!isSignedIn ? (
                  <div className="flex items-center gap-2 shrink-0">
                    <SignInButton mode="modal">
                      <button
                        type="button"
                        className="px-4 py-2 rounded-full bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
                      >
                        Sign in &amp; Generate
                      </button>
                    </SignInButton>
                    <SignUpButton mode="modal">
                      <button
                        type="button"
                        className="px-4 py-2 rounded-full border border-[#333] bg-black text-[#ccc] text-[12px] font-medium hover:text-white hover:border-[#555] transition-colors cursor-pointer"
                      >
                        Sign up
                      </button>
                    </SignUpButton>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleGenerate(false)}
                    disabled={generating || !selectedCity}
                    className="shrink-0 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <span>✨</span>
                    <span>
                      {generating ? "Curating..." : `Generate for ${selectedCity?.name || "City"}`}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                {draftGift.aiPowered ? (
                  <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-green-950/50 border border-green-500/40 text-green-300 font-medium">
                    <span>⚡</span>
                    <span>Curated by AI ({draftGift.provider || "Groq"})</span>
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-full bg-[#111] border border-[#2c2c2c] text-[#999]">
                    <span>Local curator fallback (restart/deploy backend with GROQ_API_KEY for Groq AI)</span>
                  </span>
                )}
              </div>

              <ChristmasGiftCard
                gift={draftGift}
                isPreview={true}
                onShuffle={() => handleGenerate(true)}
                onChangeThumbnail={() => {
                  setShareUrl("");
                  setDraftGift({
                    ...draftGift,
                    thumbnail: cycleGiftThumbnail(draftGift.thumbnail),
                  });
                }}
                shuffling={generating}
              />

              {/* Wrap & Share Box */}
              <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] p-5 space-y-4">
                {!shareUrl ? (
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                      <div className="text-[14px] font-semibold text-white">
                        Ready to send this mystery gift?
                      </div>
                      <div className="text-[12px] text-[#777]">
                        Lock this itinerary and get a shareable Christmas gift card link.
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCreateGiftLink}
                      disabled={saving}
                      className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      <span>🎁</span>
                      <span>{saving ? "Wrapping gift..." : "Create Shareable Gift Link"}</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12px] font-semibold text-green-400">
                        ✓ Your Christmas Gift Card is wrapped &amp; ready to share!
                      </span>
                      <a
                        href={shareUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[12px] text-white underline underline-offset-4 decoration-[#555] hover:decoration-white"
                      >
                        Open Gift Card ↗
                      </a>
                    </div>

                    <div className="flex items-center gap-2">
                      <input
                        readOnly
                        value={shareUrl}
                        onClick={(e) => (e.target as HTMLInputElement).select()}
                        className="flex-1 bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[12px] font-mono text-[#ccc] outline-none"
                      />
                      <button
                        type="button"
                        onClick={handleCopyShareUrl}
                        className="shrink-0 px-4 py-2 rounded-lg bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors"
                      >
                        {copied ? "Copied!" : "Copy link"}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() =>
                          window.open(
                            `https://wa.me/?text=${encodeURIComponent(`${shareText} ${shareUrl}`)}`,
                            "_blank"
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#333] text-[12px] font-medium text-green-400 hover:border-green-400/50 hover:bg-green-400/10 transition-colors"
                      >
                        Send via WhatsApp
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          window.open(
                            `https://twitter.com/intent/tweet?text=${encodeURIComponent(
                              shareText
                            )}&url=${encodeURIComponent(shareUrl)}`,
                            "_blank"
                          )
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#333] text-[12px] font-medium text-white hover:border-white/50 hover:bg-white/10 transition-colors"
                      >
                        Share on X
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (navigator.share) {
                            navigator
                              .share({
                                title: draftGift.title,
                                text: shareText,
                                url: shareUrl,
                              })
                              .catch(() => {});
                          } else {
                            handleCopyShareUrl();
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-[#333] text-[12px] font-medium text-pink-400 hover:border-pink-400/50 hover:bg-pink-400/10 transition-colors"
                      >
                        Share / Story
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
