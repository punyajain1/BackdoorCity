"use client";

import React, { createContext, useContext, useSyncExternalStore } from "react";

const STORAGE_KEY = "backdoorcity:christmas-theme";

interface ChristmasThemeContextValue {
  enabled: boolean;
  toggle: () => void;
  setEnabled: (value: boolean) => void;
}

const ChristmasThemeContext = createContext<ChristmasThemeContextValue>({
  enabled: true,
  toggle: () => {},
  setEnabled: () => {},
});

const listeners = new Set<() => void>();

function emitChange() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  const onStorage = (e: StorageEvent) => {
    if (e.key === STORAGE_KEY) listener();
  };
  if (typeof window !== "undefined") {
    window.addEventListener("storage", onStorage);
  }
  return () => {
    listeners.delete(listener);
    if (typeof window !== "undefined") {
      window.removeEventListener("storage", onStorage);
    }
  };
}

function getSnapshot(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    return raw === null ? true : raw === "true";
  } catch {
    return true;
  }
}

function getServerSnapshot(): boolean {
  return false;
}

function writePreference(value: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Ignore storage errors in restricted contexts
  }
  emitChange();
}

export function ChristmasThemeProvider({ children }: { children: React.ReactNode }) {
  const enabled = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const value: ChristmasThemeContextValue = {
    enabled,
    toggle: () => writePreference(!enabled),
    setEnabled: (next: boolean) => writePreference(next),
  };

  return (
    <ChristmasThemeContext.Provider value={value}>
      {children}
      <ChristmasOverlay enabled={enabled} />
    </ChristmasThemeContext.Provider>
  );
}

export function useChristmasTheme() {
  return useContext(ChristmasThemeContext);
}

interface Snowflake {
  id: number;
  left: string;
  size: number;
  duration: string;
  delay: string;
  opacity: number;
  isGlyph: boolean;
  sway: string;
}

const SNOWFLAKES: Snowflake[] = Array.from({ length: 28 }, (_, i) => {
  const leftPct = ((i * 37 + 11) % 98) + 1;
  const durationSec = 10 + ((i * 5) % 12);
  const delaySec = -((i * 1.7) % 14);
  const size = i % 5 === 0 ? 10 : 2 + (i % 3);
  const opacity = i % 5 === 0 ? 0.22 : 0.16 + ((i % 4) * 0.08);
  const swayPx = i % 2 === 0 ? "18px" : "-18px";
  return {
    id: i,
    left: `${leftPct}%`,
    size,
    duration: `${durationSec}s`,
    delay: `${delaySec.toFixed(1)}s`,
    opacity,
    isGlyph: i % 7 === 0,
    sway: swayPx,
  };
});

const LIGHT_BULBS = Array.from({ length: 24 }, (_, i) => {
  const palette = [
    { color: "#ef4444", glow: "rgba(239, 68, 68, 0.75)" }, // Red
    { color: "#ffffff", glow: "rgba(255, 255, 255, 0.75)" }, // White
    { color: "#22c55e", glow: "rgba(34, 197, 94, 0.75)" }, // Green
  ];
  return {
    id: i,
    ...palette[i % 3],
    delay: `${(i % 6) * 0.45}s`,
  };
});

function ChristmasOverlay({ enabled }: { enabled: boolean }) {
  if (!enabled) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-50 overflow-hidden select-none"
    >
      {/* Top minimalist red-white-green hairline */}
      <div
        className="absolute top-0 left-0 right-0 h-[2px] opacity-90"
        style={{
          background:
            "repeating-linear-gradient(90deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px, #16a34a 28px, #16a34a 42px)",
        }}
      />

      {/* Subtle twinkling string lights along the top edge */}
      <div className="absolute top-[2px] left-0 right-0 flex items-start justify-between px-3 sm:px-6">
        {LIGHT_BULBS.map((bulb, idx) => (
          <div
            key={bulb.id}
            className={`flex flex-col items-center ${idx % 2 === 1 ? "hidden sm:flex" : "flex"}`}
          >
            <div className="w-[1px] h-[4px] bg-[#2a2a2a]" />
            <span
              className="xmas-twinkle block w-[5px] h-[5px] rounded-full"
              style={{
                backgroundColor: bulb.color,
                boxShadow: `0 0 8px 1px ${bulb.glow}`,
                animationDelay: bulb.delay,
              }}
            />
          </div>
        ))}
      </div>

      {/* Gentle white snowfall */}
      {SNOWFLAKES.map((flake) => {
        const flakeStyle: React.CSSProperties & { "--xmas-sway": string } = {
          left: flake.left,
          opacity: flake.opacity,
          animationDuration: flake.duration,
          animationDelay: flake.delay,
          "--xmas-sway": flake.sway,
          ...(flake.isGlyph
            ? { fontSize: `${flake.size}px`, lineHeight: 1 }
            : {
                width: `${flake.size}px`,
                height: `${flake.size}px`,
                borderRadius: "9999px",
                backgroundColor: "#ffffff",
              }),
        };

        return (
          <span
            key={flake.id}
            className="xmas-snowflake absolute -top-4 text-white"
            style={flakeStyle}
          >
            {flake.isGlyph ? "❄" : null}
          </span>
        );
      })}
    </div>
  );
}

/** Crisp minimalist pine tree + ornament icon in green, red, and white */
export function ChristmasTreeIcon({ className = "w-3.5 h-3.5" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {/* White star */}
      <circle cx="12" cy="3" r="1.4" fill="#ffffff" />
      {/* Green tree tiers */}
      <path d="M12 4.5L7 10.5H17L12 4.5Z" fill="#22c55e" />
      <path d="M12 8.5L5.5 15H18.5L12 8.5Z" fill="#16a34a" />
      <path d="M12 12.5L4 19.5H20L12 12.5Z" fill="#15803d" />
      {/* Red & white ornaments */}
      <circle cx="10.5" cy="12" r="1" fill="#ef4444" />
      <circle cx="14" cy="14.5" r="1" fill="#ffffff" />
      <circle cx="9" cy="17" r="1.1" fill="#ef4444" />
      <circle cx="15" cy="17.5" r="1" fill="#ffffff" />
      {/* Trunk */}
      <rect x="10.75" y="19.5" width="2.5" height="2.5" rx="0.5" fill="#d4d4d8" />
    </svg>
  );
}

/** Three subtle red, white, green festive dots */
export function FestiveDots({ className = "" }: { className?: string }) {
  return (
    <span className={`inline-flex items-center gap-1 ${className}`} aria-hidden="true">
      <span className="w-1.5 h-1.5 rounded-full bg-red-500" />
      <span className="w-1.5 h-1.5 rounded-full bg-white" />
      <span className="w-1.5 h-1.5 rounded-full bg-green-500" />
    </span>
  );
}

export function ChristmasToggle({ variant = "sidebar" }: { variant?: "sidebar" | "compact" }) {
  const { enabled, toggle } = useChristmasTheme();

  if (variant === "compact") {
    return (
      <button
        type="button"
        onClick={toggle}
        aria-pressed={enabled}
        title={enabled ? "Turn off Christmas look" : "Turn on Christmas look"}
        className={`inline-flex items-center justify-center gap-1.5 px-2 py-1 rounded-md border text-[11px] font-medium transition-colors shrink-0 ${
          enabled
            ? "bg-[#111] border-green-500/40 text-white hover:border-[#4a4a4a]"
            : "bg-black border-[#262626] text-[#777] hover:text-white hover:border-[#444]"
        }`}
      >
        <ChristmasTreeIcon className={`w-3.5 h-3.5 ${enabled ? "" : "grayscale opacity-60"}`} />
        <span className="hidden sm:inline">Xmas</span>
        {enabled && <FestiveDots className="hidden sm:inline-flex" />}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={enabled}
      title={enabled ? "Turn off Christmas look" : "Turn on Christmas look"}
      className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-left transition-colors ${
        enabled
          ? "bg-[#0a0a0a] border-[#2c2c2c] hover:border-[#444] text-white"
          : "bg-[#0a0a0a] border-[#1f1f1f] hover:border-[#333] text-[#777] hover:text-[#bbb]"
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        <ChristmasTreeIcon className={`w-3.5 h-3.5 shrink-0 ${enabled ? "" : "grayscale opacity-55"}`} />
        <span className="text-[12px] font-medium truncate">christmas look</span>
        {enabled && <FestiveDots className="shrink-0" />}
      </div>

      {/* Switch pill */}
      <span
        className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full border transition-colors ${
          enabled
            ? "bg-green-950/70 border-green-500/60"
            : "bg-[#181818] border-[#333]"
        }`}
      >
        <span
          className={`inline-block h-2.5 w-2.5 rounded-full transition-transform ${
            enabled
              ? "translate-x-3.5 bg-white shadow-[0_0_6px_rgba(239,68,68,0.8)]"
              : "translate-x-0.5 bg-[#666]"
          }`}
        />
      </span>
    </button>
  );
}
