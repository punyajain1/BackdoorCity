"use client";

import React, { useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  MysteryGiftPayload,
  VIBE_OPTIONS,
  resolveGiftThumbnail,
} from "@/lib/mysteryGift";
import { ChristmasTreeIcon, FestiveDots } from "@/components/ui/ChristmasTheme";

const toSlug = (str: string) =>
  str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)+/g, "");

interface ChristmasGiftCardProps {
  gift: MysteryGiftPayload;
  shareUrl?: string;
  isPreview?: boolean;
  isSample?: boolean;
  onShuffle?: () => void;
  onChangeThumbnail?: () => void;
  shuffling?: boolean;
}

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, i) => ({
  id: i,
  left: `${(i * 4.2 + 2) % 96}%`,
  color: i % 3 === 0 ? "#ef4444" : i % 3 === 1 ? "#ffffff" : "#22c55e",
  delay: `${(i % 6) * 0.08}s`,
  duration: `${1.4 + (i % 4) * 0.3}s`,
}));

export default function ChristmasGiftCard({
  gift,
  shareUrl,
  isPreview = false,
  isSample = false,
  onShuffle,
  onChangeThumbnail,
  shuffling = false,
}: ChristmasGiftCardProps) {
  const [envelopeOpened, setEnvelopeOpened] = useState(false);
  const [revealedOrders, setRevealedOrders] = useState<Set<number>>(new Set());
  const [showConfetti, setShowConfetti] = useState(false);
  const [copied, setCopied] = useState(false);

  const vibeMeta = VIBE_OPTIONS.find((v) => v.id === gift.vibe) || VIBE_OPTIONS[0];
  const allRevealed = gift.stops.length > 0 && revealedOrders.size >= gift.stops.length;
  const thumbnailUrl = resolveGiftThumbnail(gift);

  const triggerBurst = () => {
    setShowConfetti(true);
    setTimeout(() => setShowConfetti(false), 2200);
  };

  const handleOpenEnvelope = () => {
    setEnvelopeOpened(true);
    triggerBurst();
  };

  const handleRevealStop = (order: number) => {
    if (!envelopeOpened) setEnvelopeOpened(true);
    setRevealedOrders((prev) => {
      const next = new Set(prev);
      next.add(order);
      return next;
    });
    if (revealedOrders.size === 0) {
      triggerBurst();
    }
  };

  const handleRevealAll = () => {
    setEnvelopeOpened(true);
    setRevealedOrders(new Set(gift.stops.map((s) => s.order)));
    triggerBurst();
  };

  const handleResetSeal = () => {
    setEnvelopeOpened(false);
    setRevealedOrders(new Set());
  };

  const getShareUrl = () =>
    shareUrl || (typeof window !== "undefined" ? window.location.href : "");

  const shareText = `🎁 ${gift.senderName} sent ${
    gift.recipientName === "Friend" ? "you" : gift.recipientName
  } a mystery Christmas itinerary in ${gift.cityName} (${gift.stops.length} secret stops) — tap to unwrap!`;

  const handleCopy = async () => {
    const url = getShareUrl();
    if (!url) return;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="relative rounded-2xl border border-[#2c2c2c] bg-[#0a0a0a] overflow-hidden shadow-[0_0_50px_rgba(0,0,0,0.9)]">
      {/* Top Red-White-Green Christmas Ribbon */}
      <div
        className="h-[3px] w-full"
        style={{
          background:
            "repeating-linear-gradient(90deg, #dc2626 0px, #dc2626 16px, #ffffff 16px, #ffffff 32px, #16a34a 32px, #16a34a 48px)",
        }}
      />

      {/* Confetti burst when unwrapping */}
      {showConfetti && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-30 overflow-hidden"
        >
          {CONFETTI_PIECES.map((piece) => (
            <span
              key={piece.id}
              className="xmas-confetti absolute top-0 w-1.5 h-3 rounded-xs"
              style={{
                left: piece.left,
                backgroundColor: piece.color,
                animationDelay: piece.delay,
                animationDuration: piece.duration,
              }}
            />
          ))}
        </div>
      )}

      {/* Unique Mystery Gift Card Thumbnail Cover */}
      <div className="relative h-[170px] sm:h-[210px] w-full overflow-hidden border-b border-[#1d1d1d] bg-[#060606]">
        <Image
          src={thumbnailUrl}
          alt={`${gift.title} Christmas gift card cover`}
          fill
          sizes="(max-width: 768px) 100vw, 760px"
          className="object-cover object-center"
          priority
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0a0a0a] via-black/35 to-black/20" />

        <div className="absolute top-3.5 left-4 right-4 flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/75 backdrop-blur-sm border border-white/15 text-[11px] font-medium text-[#eee]">
            <ChristmasTreeIcon className="w-3.5 h-3.5" />
            <span className="tracking-wider uppercase">Christmas Mystery Card</span>
            <FestiveDots />
          </div>

          {isPreview && onChangeThumbnail && (
            <button
              type="button"
              onClick={onChangeThumbnail}
              className="text-[11px] px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-sm border border-white/20 text-[#eee] hover:bg-black hover:border-white/40 transition-colors cursor-pointer"
            >
              🎨 Switch cover
            </button>
          )}
        </div>

        <div className="absolute bottom-3.5 left-4 right-4 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] px-2.5 py-1 rounded-full bg-black/75 backdrop-blur-sm border border-white/15 text-[#ddd] font-medium">
            {gift.cityName} · {gift.stops.length} secret stops
          </span>
          {isPreview && (
            <button
              type="button"
              onClick={envelopeOpened ? handleResetSeal : handleRevealAll}
              className="text-[11px] px-2.5 py-1 rounded-full border border-white/20 bg-black/75 backdrop-blur-sm text-[#eee] hover:bg-black hover:border-white/40 transition-colors cursor-pointer"
            >
              {envelopeOpened ? "Preview sealed" : "Peek destinations"}
            </button>
          )}
        </div>
      </div>

      {/* Card Header */}
      <div className="p-6 md:p-8 border-b border-[#1d1d1d]">

        {/* To / From & Message */}
        <div className="space-y-2 mb-5">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 text-[13px] text-[#888]">
            <span>
              To <strong className="text-white font-semibold">{gift.recipientName}</strong>
            </span>
            <span className="text-[#333]">·</span>
            <span>
              From <strong className="text-white font-semibold">{gift.senderName}</strong>
            </span>
            <span className="text-[#333]">·</span>
            <span className="inline-flex items-center gap-1 text-[#aaa]">
              <span>{vibeMeta.icon}</span>
              <span>{vibeMeta.label}</span>
            </span>
          </div>

          <h2 className="text-[26px] md:text-[34px] font-bold text-white tracking-tight leading-[1.15]">
            {gift.title}
          </h2>

          {gift.note && (
            <p className="text-[14px] text-[#aaa] leading-relaxed italic border-l-2 border-red-500/70 pl-3.5 py-0.5 mt-3">
              &ldquo;{gift.note}&rdquo;
            </p>
          )}
        </div>

        {/* Envelope Action Bar */}
        {!envelopeOpened ? (
          <div className="rounded-xl border border-[#262626] bg-black/80 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#141414] border border-[#2e2e2e] flex items-center justify-center text-[22px] shrink-0">
                🎁
              </div>
              <div>
                <div className="text-[14px] font-semibold text-white">
                  {gift.stops.length} mystery destinations sealed inside
                </div>
                <div className="text-[12px] text-[#777]">
                  Unwrap the card to read the clues and reveal each spot one by one.
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={handleOpenEnvelope}
              className="shrink-0 inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors cursor-pointer"
            >
              <span>🎁</span>
              <span>Unwrap Gift Card</span>
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="text-[12px] text-[#888]">
              {allRevealed ? (
                <span className="text-green-400 font-medium">
                  ✓ All {gift.stops.length} mystery stops unwrapped!
                </span>
              ) : (
                <span>
                  Tap any wrapped stop below to reveal its destination ({revealedOrders.size}/
                  {gift.stops.length} opened)
                </span>
              )}
            </div>
            <div className="flex items-center gap-2">
              {!allRevealed && (
                <button
                  type="button"
                  onClick={handleRevealAll}
                  className="text-[12px] px-3 py-1.5 rounded-lg bg-white text-black font-semibold hover:bg-[#eaeaea] transition-colors"
                >
                  Reveal all stops
                </button>
              )}
              {isPreview && onShuffle && (
                <button
                  type="button"
                  onClick={onShuffle}
                  disabled={shuffling}
                  className="text-[12px] px-3 py-1.5 rounded-lg border border-[#333] bg-black text-[#ccc] hover:text-white hover:border-[#555] transition-colors disabled:opacity-50"
                >
                  {shuffling ? "Shuffling..." : "↻ Shuffle stops"}
                </button>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Stops List */}
      <div className="p-6 md:p-8 space-y-4 bg-black/40">
        {gift.stops.map((stop, idx) => {
          const isRevealed = revealedOrders.has(stop.order);
          const accentBorder =
            idx % 3 === 0
              ? "border-l-red-500/80"
              : idx % 3 === 1
                ? "border-l-white/80"
                : "border-l-green-500/80";

          const spotPath = `/${toSlug(gift.cityName)}/${toSlug(stop.spot.categoryName)}/${toSlug(
            stop.spot.name
          )}`;

          return (
            <div
              key={`${stop.spot.id}-${stop.order}`}
              className={`rounded-xl border border-[#242424] border-l-2 ${accentBorder} bg-[#0d0d0d] p-5 transition-all`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="flex items-center gap-2">
                  <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#161616] border border-[#2a2a2a] text-[#bbb]">
                    STOP 0{stop.order}
                  </span>
                  <span className="text-[12px] font-medium text-[#aaa]">{stop.timeSlot}</span>
                </div>

                <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-[#141414] border border-[#282828] text-[#999]">
                  <span>{stop.spot.categoryIcon}</span>
                  <span>{stop.spot.categoryName}</span>
                </span>
              </div>

              {!isRevealed ? (
                <div className="space-y-3.5">
                  <p className="text-[14px] text-[#d4d4d8] leading-relaxed">{stop.clue}</p>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-[#1b1b1b]">
                    <div className="flex items-center gap-2 text-[12px] text-[#666]">
                      <span>🔒</span>
                      <span className="tracking-wide">Destination sealed · {stop.spot.area}</span>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleRevealStop(stop.order)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-[#333] bg-[#151515] text-white text-[12px] font-semibold hover:bg-white hover:text-black hover:border-white transition-colors cursor-pointer"
                    >
                      <span>🎁</span>
                      <span>{envelopeOpened ? "Tap to reveal stop" : "Unwrap this stop"}</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="animate-in fade-in duration-300 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-[20px] font-bold text-white tracking-tight">
                        {stop.spot.name}
                      </h3>
                      <div className="text-[13px] text-[#888] mt-0.5 flex flex-wrap items-center gap-2">
                        <span>📍 {stop.spot.area}</span>
                        {stop.spot.time && (
                          <>
                            <span className="text-[#333]">·</span>
                            <span>🕒 {stop.spot.time}</span>
                          </>
                        )}
                        {stop.spot.price && (
                          <>
                            <span className="text-[#333]">·</span>
                            <span>{stop.spot.price}</span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="text-[11px] font-mono px-2.5 py-1 rounded-md bg-[#141414] border border-[#2a2a2a] text-[#bbb]">
                      ▲ {stop.spot.votes}
                    </div>
                  </div>

                  {stop.spot.description && (
                    <p className="text-[14px] text-[#ccc] leading-relaxed">
                      {stop.spot.description}
                    </p>
                  )}

                  {stop.spot.topReview && (
                    <div className="rounded-lg bg-black/60 border border-[#202020] px-3.5 py-2.5 text-[12px] text-[#999] italic">
                      Local note: &ldquo;{stop.spot.topReview}&rdquo;
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-2.5 pt-2 border-t border-[#1b1b1b]">
                    {isSample ? (
                      <span className="text-[11px] text-[#777] italic">
                        Sample preview stop · Sign in to generate real spots &amp; map links
                      </span>
                    ) : (
                      <>
                        <a
                          href={
                            stop.spot.locationUrl ||
                            `https://maps.google.com/maps?q=${encodeURIComponent(
                              `${stop.spot.name} ${stop.spot.area} ${gift.cityName}`
                            )}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors"
                        >
                          Open in Maps ↗
                        </a>
                        <Link
                          href={spotPath}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[#333] bg-black text-[#ccc] text-[12px] font-medium hover:text-white hover:border-[#555] transition-colors"
                        >
                          View on BackdoorCity →
                        </Link>
                      </>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Share & Viral Loop Footer */}
      {!isPreview && (
        <div className="p-6 md:px-8 border-t border-[#1d1d1d] bg-[#080808] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3.5 py-2 rounded-lg border border-[#333] bg-[#111] text-[12px] font-medium text-white hover:border-[#555] transition-colors"
            >
              {copied ? "✓ Link copied!" : "Copy gift link"}
            </button>
            <button
              type="button"
              onClick={() => {
                const url = getShareUrl();
                window.open(
                  `https://wa.me/?text=${encodeURIComponent(`${shareText} ${url}`)}`,
                  "_blank"
                );
              }}
              className="px-3.5 py-2 rounded-lg border border-[#333] text-[12px] font-medium text-green-400 hover:border-green-400/50 hover:bg-green-400/10 transition-colors"
            >
              WhatsApp
            </button>
            <button
              type="button"
              onClick={() => {
                const url = getShareUrl();
                window.open(
                  `https://twitter.com/intent/tweet?text=${encodeURIComponent(
                    shareText
                  )}&url=${encodeURIComponent(url)}`,
                  "_blank"
                );
              }}
              className="px-3.5 py-2 rounded-lg border border-[#333] text-[12px] font-medium text-white hover:border-white/50 hover:bg-white/10 transition-colors"
            >
              Share on X
            </button>
          </div>

          <Link
            href="/gift"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-full bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors"
          >
            <span>🎁</span>
            <span>Gift a mystery day to a friend →</span>
          </Link>
        </div>
      )}

      {/* Bottom Red-White-Green Christmas Ribbon */}
      <div
        className="h-[2px] w-full opacity-80"
        style={{
          background:
            "repeating-linear-gradient(90deg, #16a34a 0px, #16a34a 16px, #ffffff 16px, #ffffff 32px, #dc2626 32px, #dc2626 48px)",
        }}
      />
    </div>
  );
}
