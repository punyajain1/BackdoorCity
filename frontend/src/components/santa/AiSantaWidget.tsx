"use client";

import React, { useState, useRef, useEffect, useSyncExternalStore } from "react";
import { SignInButton, SignUpButton, useAuth, useUser } from "@clerk/nextjs";
import { FestiveDots } from "@/components/ui/ChristmasTheme";
import {
  SANTA_QUICK_PROMPTS,
  SantaChatMessage,
  SantaMode,
  SantaRecommendation,
  SantaRecommendedSpot,
  askAiSanta,
} from "@/lib/santa";

interface CityOption {
  id: string;
  name: string;
  icon?: string | null;
  _count?: { spots?: number };
}

interface ChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  mode?: SantaMode;
  recommendations?: SantaRecommendation[];
  aiPowered?: boolean;
  provider?: string;
}

interface AiSantaWidgetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cities: CityOption[];
  activeCityId?: string;
  onSelectSpot: (spot: SantaRecommendedSpot) => void;
}

const MODE_LABELS: Record<SantaMode, string> = {
  single_spot: "Spot Pick",
  plan: "Curated Plan",
  itinerary: "Timed Itinerary",
  clarify: "Note",
};

const SANTA_STORAGE_KEY = "backdoorcity:santa-chat";
const SANTA_OWNER_KEY = "backdoorcity:santa-chat-owner";

const INITIAL_TURNS: ChatTurn[] = [
  {
    id: "welcome",
    role: "assistant",
    content:
      "Ho ho! I'm AI Santa. Tell me your vibe, budget, timing, or neighborhood — I'll pick a single spot, a hangout plan, or a full itinerary strictly from BackdoorCity's database.",
  },
];

const santaListeners = new Set<() => void>();
let cachedSantaRaw: string | null | undefined = undefined;
let cachedSantaTurns: ChatTurn[] = INITIAL_TURNS;

function emitSantaChange() {
  santaListeners.forEach((l) => l());
}

function subscribeSanta(listener: () => void) {
  santaListeners.add(listener);
  return () => {
    santaListeners.delete(listener);
  };
}

function getSantaSnapshot(): ChatTurn[] {
  if (typeof window === "undefined") return INITIAL_TURNS;
  try {
    const raw = window.sessionStorage.getItem(SANTA_STORAGE_KEY);
    if (raw === cachedSantaRaw) return cachedSantaTurns;
    cachedSantaRaw = raw;
    if (!raw) {
      cachedSantaTurns = INITIAL_TURNS;
      return cachedSantaTurns;
    }
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      cachedSantaTurns = parsed as ChatTurn[];
      return cachedSantaTurns;
    }
  } catch {
    // Ignore storage parse errors
  }
  cachedSantaTurns = INITIAL_TURNS;
  return cachedSantaTurns;
}

function getSantaServerSnapshot(): ChatTurn[] {
  return INITIAL_TURNS;
}

function writeSantaTurns(next: ChatTurn[]) {
  if (typeof window === "undefined") return;
  try {
    const raw = JSON.stringify(next);
    cachedSantaRaw = raw;
    cachedSantaTurns = next;
    window.sessionStorage.setItem(SANTA_STORAGE_KEY, raw);
  } catch {
    cachedSantaTurns = next;
  }
  emitSantaChange();
}

function clearSantaTurns() {
  if (typeof window === "undefined") return;
  try {
    window.sessionStorage.removeItem(SANTA_STORAGE_KEY);
  } catch {
    // Ignore storage errors
  }
  cachedSantaRaw = null;
  cachedSantaTurns = INITIAL_TURNS;
  emitSantaChange();
}

export default function AiSantaWidget({
  open,
  onOpenChange,
  cities,
  activeCityId,
  onSelectSpot,
}: AiSantaWidgetProps) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const turns = useSyncExternalStore(
    subscribeSanta,
    getSantaSnapshot,
    getSantaServerSnapshot
  );

  const [selectedCityId, setSelectedCityId] = useState<string>(activeCityId || "all");
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const scrollEndRef = useRef<HTMLDivElement>(null);
  const turnSeqRef = useRef<number>(0);

  // Clear AI Santa sessionStorage chat automatically if user signs out or switches account
  useEffect(() => {
    if (!isLoaded || typeof window === "undefined") return;
    try {
      const prevOwner = window.sessionStorage.getItem(SANTA_OWNER_KEY);
      if (isSignedIn && user?.id) {
        if (prevOwner && prevOwner !== user.id) {
          clearSantaTurns();
        }
        window.sessionStorage.setItem(SANTA_OWNER_KEY, user.id);
      } else if (!isSignedIn && prevOwner) {
        clearSantaTurns();
        window.sessionStorage.removeItem(SANTA_OWNER_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [isLoaded, isSignedIn, user?.id]);

  useEffect(() => {
    if (open) {
      scrollEndRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [turns, loading, open]);

  const availableCities = cities.filter((c) => (c._count?.spots ?? 1) > 0);

  const sendPrompt = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || loading) return;

    if (!isLoaded || !isSignedIn) {
      setError("Please sign in to send a message to AI Santa.");
      return;
    }

    setError("");
    setLoading(true);

    try {
      const token = await getToken();
      if (!token) {
        setError("Authentication session expired. Please sign in again.");
        setLoading(false);
        return;
      }

      turnSeqRef.current += 1;
      const userTurn: ChatTurn = {
        id: `u-${turnSeqRef.current}-${turns.length}`,
        role: "user",
        content: trimmed,
      };

      const nextTurns = [...turns, userTurn];
      writeSantaTurns(nextTurns);
      setInput("");

      const apiMessages: SantaChatMessage[] = nextTurns
        .filter((t) => t.id !== "welcome")
        .map((t) => ({ role: t.role, content: t.content }));

      const res = await askAiSanta(
        {
          messages: apiMessages,
          cityId: selectedCityId,
        },
        token
      );

      turnSeqRef.current += 1;
      const assistantTurn: ChatTurn = {
        id: `a-${turnSeqRef.current}-${nextTurns.length}`,
        role: "assistant",
        content: res.reply,
        mode: res.mode,
        recommendations: res.recommendations,
        aiPowered: res.aiPowered,
        provider: res.provider,
      };
      writeSantaTurns([...nextTurns, assistantTurn]);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "AI Santa couldn't reach the sleigh right now."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setError("");
    clearSantaTurns();
  };

  return (
    <>
      {/* Floating AI Santa Pill Trigger */}
      {!open && (
        <button
          type="button"
          onClick={() => onOpenChange(true)}
          aria-label="Open AI Santa chatbot"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#0d0d0d] border border-[#333] text-white text-[13px] font-semibold shadow-[0_10px_30px_rgba(0,0,0,0.85)] hover:border-red-500/60 hover:bg-[#151515] transition-all cursor-pointer"
        >
          <span className="text-[16px]">🎅</span>
          <span>Ask AI Santa</span>
          <FestiveDots />
        </button>
      )}

      {/* AI Santa Chat Drawer */}
      {open && (
        <div className="fixed bottom-3 right-3 left-3 sm:left-auto sm:bottom-5 sm:right-5 z-50 sm:w-[430px] h-[min(640px,calc(100vh-5.5rem))] rounded-2xl border border-[#2e2e2e] bg-[#0a0a0a] shadow-[0_24px_70px_rgba(0,0,0,0.95)] flex flex-col overflow-hidden animate-in fade-in duration-200">
          {/* Top Christmas Ribbon */}
          <div
            className="h-[3px] w-full shrink-0"
            style={{
              background:
                "repeating-linear-gradient(90deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px, #16a34a 28px, #16a34a 42px)",
            }}
          />

          {/* Drawer Header */}
          <div className="px-4 py-3 border-b border-[#1f1f1f] bg-[#0d0d0d] flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-lg bg-[#161616] border border-[#2c2c2c] flex items-center justify-center text-[17px] shrink-0">
                🎅
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-[13px] font-bold text-white truncate">AI Santa</span>
                  <FestiveDots />
                </div>
                <div className="text-[10px] text-[#777] truncate">
                  Plans, itineraries &amp; picks · DB spots only
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={selectedCityId}
                onChange={(e) => setSelectedCityId(e.target.value)}
                aria-label="Filter AI Santa by city"
                className="bg-black border border-[#2a2a2a] rounded-md px-2 py-1 text-[11px] text-[#ddd] outline-none focus:border-[#555] max-w-[115px]"
              >
                <option value="all">All cities</option>
                {availableCities.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleReset}
                title="Start new chat"
                className="px-2 py-1 rounded-md border border-[#2a2a2a] text-[11px] text-[#888] hover:text-white hover:border-[#444] transition-colors"
              >
                New
              </button>

              <button
                type="button"
                onClick={() => onOpenChange(false)}
                aria-label="Close AI Santa"
                className="w-7 h-7 flex items-center justify-center rounded-md text-[#888] hover:text-white hover:bg-[#1a1a1a] transition-colors"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
            {turns.map((turn) => (
              <div
                key={turn.id}
                className={`flex flex-col ${
                  turn.role === "user" ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[92%] rounded-xl px-3.5 py-2.5 text-[13px] leading-relaxed ${
                    turn.role === "user"
                      ? "bg-white text-black font-medium"
                      : "bg-[#121212] border border-[#242424] text-[#e4e4e7]"
                  }`}
                >
                  {turn.role === "assistant" && turn.mode && (
                    <div className="flex items-center justify-between gap-2 mb-1.5 pb-1.5 border-b border-[#222] text-[10px]">
                      <span className="font-semibold uppercase tracking-wider text-green-400">
                        {MODE_LABELS[turn.mode]}
                      </span>
                      <span className="text-[#777]">
                        {turn.aiPowered ? "⚡ Groq AI · DB only" : "DB match"}
                      </span>
                    </div>
                  )}

                  <p>{turn.content}</p>
                </div>

                {/* Clickable DB Spot Recommendations */}
                {turn.recommendations && turn.recommendations.length > 0 && (
                  <div className="w-full space-y-2.5 mt-2.5">
                    {turn.recommendations.map((rec, idx) => {
                      const accent =
                        idx % 3 === 0
                          ? "border-l-red-500/80"
                          : idx % 3 === 1
                            ? "border-l-white/80"
                            : "border-l-green-500/80";

                      return (
                        <div
                          key={`${rec.spotId}-${idx}`}
                          className={`rounded-xl border border-[#242424] border-l-2 ${accent} bg-[#0f0f0f] p-3.5 space-y-2`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-[#181818] border border-[#2a2a2a] text-[#ccc]">
                              {rec.slotLabel}
                            </span>
                            <span className="text-[10px] px-2 py-0.5 rounded bg-black border border-[#262626] text-[#999]">
                              {rec.spot.categoryIcon} {rec.spot.categoryName}
                            </span>
                          </div>

                          <div>
                            <div className="text-[14px] font-bold text-white leading-snug">
                              {rec.spot.name}
                            </div>
                            <div className="text-[11px] text-[#888] mt-0.5 flex flex-wrap items-center gap-1.5">
                              <span>📍 {rec.spot.area}</span>
                              {rec.spot.cityName && (
                                <>
                                  <span className="text-[#444]">·</span>
                                  <span>{rec.spot.cityName}</span>
                                </>
                              )}
                              {rec.spot.price && (
                                <>
                                  <span className="text-[#444]">·</span>
                                  <span className="text-[#bbb]">{rec.spot.price}</span>
                                </>
                              )}
                            </div>
                          </div>

                          {rec.spot.time && (
                            <div className="text-[11px] text-[#777]">🕒 {rec.spot.time}</div>
                          )}

                          <p className="text-[12px] text-[#bbb] leading-relaxed">{rec.reason}</p>

                          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-[#1c1c1c]">
                            <button
                              type="button"
                              onClick={() => onSelectSpot(rec.spot)}
                              className="px-2.5 py-1 rounded-md bg-white text-black text-[11px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
                            >
                              Open Spot →
                            </button>
                            <a
                              href={
                                rec.spot.locationUrl ||
                                `https://maps.google.com/maps?q=${encodeURIComponent(
                                  `${rec.spot.name} ${rec.spot.area} ${rec.spot.cityName}`
                                )}`
                              }
                              target="_blank"
                              rel="noopener noreferrer"
                              className="px-2.5 py-1 rounded-md border border-[#333] bg-black text-[#ccc] text-[11px] hover:text-white hover:border-[#555] transition-colors"
                            >
                              Maps ↗
                            </a>
                            <span className="ml-auto text-[10px] font-mono text-[#666]">
                              ▲ {rec.spot.votes}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}

            {turns.length === 1 && (
              <div className="space-y-2 pt-1">
                <div className="text-[10px] font-semibold uppercase tracking-widest text-[#666]">
                  Try asking Santa
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SANTA_QUICK_PROMPTS.map((qp) =>
                    !isSignedIn ? (
                      <SignInButton key={qp.label} mode="modal">
                        <button
                          type="button"
                          onClick={() => setInput(qp.prompt)}
                          className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#111] text-[#ccc] hover:text-white hover:border-[#444] transition-colors cursor-pointer"
                        >
                          {qp.label}
                        </button>
                      </SignInButton>
                    ) : (
                      <button
                        key={qp.label}
                        type="button"
                        onClick={() => sendPrompt(qp.prompt)}
                        className="text-left text-[11px] px-2.5 py-1.5 rounded-lg border border-[#262626] bg-[#111] text-[#ccc] hover:text-white hover:border-[#444] transition-colors cursor-pointer"
                      >
                        {qp.label}
                      </button>
                    )
                  )}
                </div>
              </div>
            )}

            {loading && (
              <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-[#121212] border border-[#242424] text-[12px] text-[#999] animate-pulse">
                <span>🎅</span>
                <span>Checking BackdoorCity spots for you...</span>
              </div>
            )}

            {error && (
              <div className="text-[12px] text-red-400 border border-red-400/30 bg-red-400/5 rounded-lg px-3 py-2">
                {error}
              </div>
            )}

            <div ref={scrollEndRef} />
          </div>

          {/* Sign-in reminder banner when logged out */}
          {isLoaded && !isSignedIn && (
            <div className="px-3.5 py-2 border-t border-[#1f1f1f] bg-[#111] flex items-center justify-between gap-2 shrink-0">
              <span className="text-[11px] text-[#aaa]">
                🔒 Sign in to send messages to AI Santa
              </span>
              <div className="flex items-center gap-1.5 shrink-0">
                <SignInButton mode="modal">
                  <button
                    type="button"
                    className="px-2.5 py-1 rounded bg-white text-black text-[11px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
                  >
                    Sign in
                  </button>
                </SignInButton>
                <SignUpButton mode="modal">
                  <button
                    type="button"
                    className="px-2 py-1 rounded border border-[#333] text-[#ccc] text-[11px] hover:text-white transition-colors cursor-pointer"
                  >
                    Sign up
                  </button>
                </SignUpButton>
              </div>
            </div>
          )}

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendPrompt(input);
            }}
            className="p-3 border-t border-[#1f1f1f] bg-[#0d0d0d] flex items-center gap-2 shrink-0"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Vibe, budget, single spot, or full plan..."
              className="flex-1 bg-black border border-[#2c2c2c] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
            />
            {!isLoaded ? (
              <button
                type="button"
                disabled
                className="shrink-0 px-3 py-2 rounded-lg bg-white/60 text-black text-[12px] font-semibold opacity-60"
              >
                ...
              </button>
            ) : !isSignedIn ? (
              <SignInButton mode="modal">
                <button
                  type="button"
                  className="shrink-0 px-3 py-2 rounded-lg bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
                >
                  Sign in
                </button>
              </SignInButton>
            ) : (
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="shrink-0 px-3.5 py-2 rounded-lg bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-40 cursor-pointer"
              >
                Ask
              </button>
            )}
          </form>
        </div>
      )}
    </>
  );
}
