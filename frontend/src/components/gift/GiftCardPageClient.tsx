"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import ChristmasGiftCard from "@/components/gift/ChristmasGiftCard";
import { ChristmasToggle, ChristmasTreeIcon, useChristmasTheme } from "@/components/ui/ChristmasTheme";
import { fetchMysteryGiftByCode, MysteryGiftPayload } from "@/lib/mysteryGift";

export default function GiftCardPageClient({
  code,
  initialGift,
}: {
  code: string;
  initialGift: MysteryGiftPayload | null;
}) {
  const { enabled: christmasEnabled } = useChristmasTheme();
  const [gift, setGift] = useState<MysteryGiftPayload | null>(initialGift);
  const [loading, setLoading] = useState(!initialGift);
  const [notFound, setNotFound] = useState(false);

  useEffect(() => {
    if (initialGift) return;
    let active = true;
    fetchMysteryGiftByCode(code)
      .then((data) => {
        if (!active) return;
        if (data) {
          setGift(data);
        } else {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (active) setNotFound(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [code, initialGift]);

  return (
    <div className="min-h-screen bg-black text-white font-sans flex flex-col">
      {/* Top Bar */}
      <header className="border-b border-[#222] bg-[#0a0a0a]/90 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[820px] mx-auto px-5 py-3.5 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-widest text-[#aaa] hover:text-white uppercase transition-colors"
          >
            {christmasEnabled && <ChristmasTreeIcon className="w-3.5 h-3.5" />}
            <span>BackdoorCity</span>
          </Link>

          <div className="flex items-center gap-2.5">
            <ChristmasToggle variant="compact" />
            <Link
              href="/gift"
              className="text-[12px] px-3 py-1.5 rounded-full bg-white text-black font-semibold hover:bg-[#eaeaea] transition-colors"
            >
              🎁 Create one
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 px-4 sm:px-6 py-8 md:py-14">
        <div className="max-w-[760px] mx-auto space-y-6">
          {loading ? (
            <div className="rounded-2xl border border-[#222] bg-[#0a0a0a] p-10 text-center space-y-3 animate-pulse">
              <div className="text-[28px]">🎁</div>
              <div className="text-[15px] font-medium text-white">
                Unsealing your mystery Christmas gift card...
              </div>
              <div className="text-[12px] text-[#666]">
                Fetching the curated spots from BackdoorCity
              </div>
            </div>
          ) : notFound || !gift ? (
            <div className="rounded-2xl border border-[#262626] bg-[#0a0a0a] p-10 text-center space-y-4">
              <div className="text-[32px]">❄️</div>
              <h1 className="text-[22px] font-bold text-white">Gift card not found</h1>
              <p className="text-[14px] text-[#777] max-w-[400px] mx-auto">
                This mystery gift link may have expired or been mistyped. You can curate a fresh
                mystery Christmas itinerary for a friend in seconds.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  href="/gift"
                  className="px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors"
                >
                  🎁 Create a Mystery Gift Card
                </Link>
                <Link
                  href="/"
                  className="px-5 py-2.5 rounded-full border border-[#333] text-[13px] text-[#ccc] hover:text-white hover:border-[#555] transition-colors"
                >
                  Explore BackdoorCity
                </Link>
              </div>
            </div>
          ) : (
            <ChristmasGiftCard gift={gift} />
          )}
        </div>
      </main>
    </div>
  );
}
