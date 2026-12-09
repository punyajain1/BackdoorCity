"use client";

import { useState, useEffect, useCallback } from "react";
import { SignInButton, SignUpButton, useAuth, useUser } from "@clerk/nextjs";
import { ChristmasTreeIcon, FestiveDots, useChristmasTheme } from "@/components/ui/ChristmasTheme";
import { API_URL } from "@/lib/api";
import { filterVisibleCategories } from "@/lib/categories";

export interface FeedCity {
  id: string;
  name: string;
  icon?: string | null;
}

export interface FeedCategory {
  id: string;
  name: string;
  icon: string;
}

export interface FeedReview {
  id?: string;
  text: string;
  submitterHandle?: string | null;
  createdAt?: string;
}

export interface FeedSpot {
  id: string;
  name: string;
  area: string;
  locationUrl?: string | null;
  cityId: string;
  categoryId: string;
  city?: FeedCity;
  category?: FeedCategory;
  categories?: FeedCategory[];
  time?: string | null;
  price?: string | null;
  description?: string | null;
  desc?: string | null;
  verified?: boolean;
  submitterHandle?: string | null;
  tags?: string[];
  reviews?: FeedReview[];
  votes?: number;
  reviewCount?: number;
  createdAt?: string;
}

type SortOption = "recent" | "newest" | "oldest" | "top" | "discussed";

const FIFTEEN_DAYS_MS = 15 * 24 * 60 * 60 * 1000;
const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function isWithinLast15Days(dateStr?: string): boolean {
  if (!dateStr) return false;
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return false;
  return Date.now() - ts <= FIFTEEN_DAYS_MS;
}

function isWithinLast24Hours(dateStr?: string): boolean {
  if (!dateStr) return false;
  const ts = new Date(dateStr).getTime();
  if (Number.isNaN(ts)) return false;
  const diff = Date.now() - ts;
  return diff >= 0 && diff <= TWENTY_FOUR_HOURS_MS;
}

interface CommunityFeedScreenProps {
  cities: FeedCity[];
  categories: FeedCategory[];
  localVotes: Record<string, number>;
  votedSpotIds: Set<string>;
  voteLoading: Record<string, boolean>;
  localReviews: Record<string, FeedReview[]>;
  refreshTrigger?: number;
  onUpvote: (spotId: string, currentVotes: number) => void;
  onDownvote: (spotId: string, currentVotes: number) => void;
  onReviewAdded: (spotId: string, review: FeedReview) => void;
  onOpenSpot: (spot: FeedSpot) => void;
  onSpotDeleted?: (spotId: string) => void;
  onAddSpot: () => void;
}

const PAGE_SIZE = 21;

function formatRelativeDate(dateStr?: string): { label: string; isNew: boolean } {
  if (!dateStr) return { label: "", isNew: false };
  const date = new Date(dateStr);
  if (Number.isNaN(date.getTime())) return { label: "", isNew: false };

  const diffMs = Date.now() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  const diffHours = Math.floor(diffMs / 3600000);
  const diffDays = Math.floor(diffMs / 86400000);

  const isNew = diffMs >= 0 && diffMs < TWENTY_FOUR_HOURS_MS;

  if (diffMins < 1) return { label: "just now", isNew };
  if (diffMins < 60) return { label: `${diffMins}m ago`, isNew };
  if (diffHours < 24) return { label: `${diffHours}h ago`, isNew };
  if (diffDays < 14) return { label: `${diffDays}d ago`, isNew };

  return {
    label: date.toLocaleDateString(undefined, {
      day: "numeric",
      month: "short",
      year: "numeric",
    }),
    isNew,
  };
}

function formatHandle(handle?: string | null): string {
  if (!handle || !handle.trim()) return "anonymous";
  const trimmed = handle.trim();
  if (trimmed.toLowerCase() === "anonymous") return "anonymous";
  return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

function mergeSpotReviews(local: FeedReview[] = [], remote: FeedReview[] = []): FeedReview[] {
  const seen = new Set<string>();
  const merged: FeedReview[] = [];
  for (const r of [...local, ...remote]) {
    const key = r.id || `${r.submitterHandle}-${r.text}-${r.createdAt}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(r);
    }
  }
  return merged;
}

/**
 * Returns responsive Bento grid span classes for a 7-card flush cycle:
 * Desktop (12 cols): [7+5], [4+4+4], [5+7]
 * Tablet  (6 cols):  [6], [3+3], [3+3], [3+3]
 */
function getBentoCardLayout(index: number): { spanClass: string; isWide: boolean } {
  const pos = index % 7;
  switch (pos) {
    case 0:
      return { spanClass: "md:col-span-6 lg:col-span-7", isWide: true };
    case 1:
      return { spanClass: "md:col-span-3 lg:col-span-5", isWide: false };
    case 2:
    case 3:
    case 4:
      return { spanClass: "md:col-span-3 lg:col-span-4", isWide: false };
    case 5:
      return { spanClass: "md:col-span-3 lg:col-span-5", isWide: false };
    case 6:
      return { spanClass: "md:col-span-3 lg:col-span-7", isWide: true };
    default:
      return { spanClass: "md:col-span-3 lg:col-span-4", isWide: false };
  }
}

export default function CommunityFeedScreen({
  cities,
  categories,
  localVotes,
  votedSpotIds,
  voteLoading,
  localReviews,
  refreshTrigger = 0,
  onUpvote,
  onDownvote,
  onReviewAdded,
  onOpenSpot,
  onSpotDeleted,
  onAddSpot,
}: CommunityFeedScreenProps) {
  const { isLoaded: authLoaded, isSignedIn } = useUser();
  const { getToken } = useAuth();
  const { enabled: christmasEnabled } = useChristmasTheme();

  const [sort, setSort] = useState<SortOption>("recent");
  const [selectedCityId, setSelectedCityId] = useState<string>("all");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [searchInput, setSearchInput] = useState<string>("");
  const [debouncedSearch, setDebouncedSearch] = useState<string>("");

  const [items, setItems] = useState<FeedSpot[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [hasMore, setHasMore] = useState<boolean>(false);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadingMore, setLoadingMore] = useState<boolean>(false);
  const [error, setError] = useState<string>("");

  const [expandedComments, setExpandedComments] = useState<Set<string>>(new Set());
  const [draftText, setDraftText] = useState<Record<string, string>>({});
  const [draftHandle, setDraftHandle] = useState<Record<string, string>>({});
  const [commentSubmitting, setCommentSubmitting] = useState<Record<string, boolean>>({});
  const [commentError, setCommentError] = useState<Record<string, string>>({});
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteCardError, setDeleteCardError] = useState<Record<string, string>>({});
  const [deleteCardSuccess, setDeleteCardSuccess] = useState<Record<string, string>>({});

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const requestFeedPage = useCallback(
    async (offset: number, signal?: AbortSignal): Promise<{ items: FeedSpot[]; total: number; hasMore: boolean }> => {
      const params = new URLSearchParams();
      params.set("sort", sort);
      params.set("limit", String(PAGE_SIZE));
      params.set("offset", String(offset));
      if (selectedCityId !== "all") params.set("cityId", selectedCityId);
      if (selectedCategoryId !== "all") params.set("categoryId", selectedCategoryId);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(`${API_URL}/api/feed?${params.toString()}`, { signal });

      if (res.status === 404) {
        const fallbackParams = new URLSearchParams();
        if (selectedCityId !== "all") fallbackParams.set("cityId", selectedCityId);
        if (selectedCategoryId !== "all") fallbackParams.set("categoryId", selectedCategoryId);
        const fallbackRes = await fetch(`${API_URL}/api/spots?${fallbackParams.toString()}`, { signal });
        if (!fallbackRes.ok) throw new Error("Failed to load spots");
        const allSpots: FeedSpot[] = await fallbackRes.json();

        const q = debouncedSearch.toLowerCase();
        const filtered = allSpots.filter((s) => {
          if (!isWithinLast15Days(s.createdAt)) return false;
          if (sort === "newest" && !isWithinLast24Hours(s.createdAt)) return false;
          if (sort === "oldest" && isWithinLast24Hours(s.createdAt)) return false;
          if (!q) return true;
          return (
            s.name.toLowerCase().includes(q) ||
            s.area.toLowerCase().includes(q) ||
            (s.description || "").toLowerCase().includes(q) ||
            (s.submitterHandle || "").toLowerCase().includes(q)
          );
        });

        filtered.sort((a, b) => {
          if (sort === "oldest") {
            return new Date(a.createdAt || 0).getTime() - new Date(b.createdAt || 0).getTime();
          }
          if (sort === "top") {
            return (b.votes ?? 0) - (a.votes ?? 0);
          }
          if (sort === "discussed") {
            return (b.reviews?.length ?? 0) - (a.reviews?.length ?? 0);
          }
          return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
        });

        const slice = filtered.slice(offset, offset + PAGE_SIZE);
        return {
          items: slice,
          total: filtered.length,
          hasMore: offset + slice.length < filtered.length,
        };
      }

      if (!res.ok) {
        const errPayload = await res.json().catch(() => ({}));
        throw new Error(errPayload?.error || `Failed to load community feed (${res.status})`);
      }

      const data = await res.json();
      const rawFetched: FeedSpot[] = data.items || [];
      const fetchedItems = rawFetched.filter((s) => {
        if (!isWithinLast15Days(s.createdAt)) return false;
        if (sort === "newest") return isWithinLast24Hours(s.createdAt);
        if (sort === "oldest") return !isWithinLast24Hours(s.createdAt);
        return true;
      });
      return {
        items: fetchedItems,
        total: data.total ?? fetchedItems.length,
        hasMore: Boolean(data.hasMore),
      };
    },
    [sort, selectedCityId, selectedCategoryId, debouncedSearch]
  );

  useEffect(() => {
    const controller = new AbortController();

    requestFeedPage(0, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setItems(result.items);
        setTotal(result.total);
        setHasMore(result.hasMore);
        setError("");
        setLoading(false);
      })
      .catch((err) => {
        if (controller.signal.aborted || (err as Error)?.name === "AbortError") return;
        console.warn("Community feed fetch failed:", err);
        setError("Couldn't load the community feed. Make sure the backend is running (restart backend dev server if schema changed) and retry.");
        setLoading(false);
      });

    return () => controller.abort();
  }, [requestFeedPage, refreshTrigger]);

  const handleLoadMore = async () => {
    setLoadingMore(true);
    try {
      const result = await requestFeedPage(items.length);
      setItems((prev) => [...prev, ...result.items]);
      setTotal(result.total);
      setHasMore(result.hasMore);
      setError("");
    } catch (err) {
      console.warn("Failed to load more feed items:", err);
      setError("Couldn't load more spots. Please retry.");
    } finally {
      setLoadingMore(false);
    }
  };

  const handleRetry = async () => {
    setLoading(true);
    setError("");
    try {
      const result = await requestFeedPage(0);
      setItems(result.items);
      setTotal(result.total);
      setHasMore(result.hasMore);
    } catch (err) {
      console.warn("Community feed fetch failed:", err);
      setError("Couldn't load the community feed. Make sure the backend is running (restart backend dev server if schema changed) and retry.");
    } finally {
      setLoading(false);
    }
  };

  const toggleComments = (spotId: string) => {
    setExpandedComments((prev) => {
      const next = new Set(prev);
      if (next.has(spotId)) {
        next.delete(spotId);
      } else {
        next.add(spotId);
      }
      return next;
    });
  };

  const handleSubmitComment = async (spotId: string) => {
    const text = (draftText[spotId] || "").trim();
    if (!text) {
      setCommentError((prev) => ({ ...prev, [spotId]: "Write a comment before posting." }));
      return;
    }

    setCommentError((prev) => ({ ...prev, [spotId]: "" }));
    setCommentSubmitting((prev) => ({ ...prev, [spotId]: true }));

    const rawHandle = (draftHandle[spotId] || "").trim();
    const formattedHandle = rawHandle
      ? rawHandle.startsWith("@")
        ? rawHandle
        : `@${rawHandle}`
      : "anonymous";

    try {
      const res = await fetch(`${API_URL}/api/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          spotId,
          submitterEmail: "anonymous@example.com",
          submitterHandle: formattedHandle,
        }),
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        setCommentError((prev) => ({
          ...prev,
          [spotId]: errData?.error || "Failed to post comment.",
        }));
        return;
      }

      const saved: FeedReview = await res.json();
      onReviewAdded(spotId, saved);
      setDraftText((prev) => ({ ...prev, [spotId]: "" }));
      setExpandedComments((prev) => {
        const next = new Set(prev);
        next.add(spotId);
        return next;
      });
    } catch (err) {
      console.error("Failed to post comment:", err);
      setCommentError((prev) => ({ ...prev, [spotId]: "Network error. Please try again." }));
    } finally {
      setCommentSubmitting((prev) => ({ ...prev, [spotId]: false }));
    }
  };

  const handleDeleteSpot = async (spotId: string) => {
    if (!isSignedIn) {
      setDeleteCardError((prev) => ({
        ...prev,
        [spotId]: "Sign in required to delete a spot.",
      }));
      return;
    }
    setDeleteCardError((prev) => ({ ...prev, [spotId]: "" }));
    setDeletingId(spotId);
    try {
      const token = await getToken();
      if (!token) {
        setDeleteCardError((prev) => ({
          ...prev,
          [spotId]: "Session expired. Please sign in again.",
        }));
        return;
      }

      const res = await fetch(`${API_URL}/api/spots/${spotId}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setDeleteCardError((prev) => ({
          ...prev,
          [spotId]: data?.error || "Failed to delete spot.",
        }));
        return;
      }
      if (data?.queued) {
        setConfirmDeleteId(null);
        setDeleteCardSuccess((prev) => ({
          ...prev,
          [spotId]:
            data?.message ||
            "Delete request sent to admin for review.",
        }));
        return;
      }
      setItems((prev) => prev.filter((item) => item.id !== spotId));
      setTotal((prev) => Math.max(0, prev - 1));
      setConfirmDeleteId(null);
      onSpotDeleted?.(spotId);
    } catch (err) {
      console.warn("Failed to delete spot:", err);
      setDeleteCardError((prev) => ({
        ...prev,
        [spotId]: "Network error. Please try again.",
      }));
    } finally {
      setDeletingId(null);
    }
  };

  const hasActiveFilters =
    selectedCityId !== "all" || selectedCategoryId !== "all" || debouncedSearch.length > 0;

  const clearFilters = () => {
    setSelectedCityId("all");
    setSelectedCategoryId("all");
    setSearchInput("");
    setDebouncedSearch("");
  };

  const sortOptions: { id: SortOption; label: string }[] = [
    { id: "recent", label: "Last 15 days" },
    { id: "newest", label: "New additions (24h)" },
    { id: "oldest", label: "Earlier (1–15d)" },
    { id: "top", label: "Top voted" },
    { id: "discussed", label: "Most discussed" },
  ];

  return (
    <div className="animate-in fade-in duration-300 space-y-4">
      {/* Top Bento Hero + Quick Mode Tiles */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Main Hero Bento Tile */}
        <div className="lg:col-span-8 rounded-2xl border border-[#242424] bg-[#0a0a0a] p-6 md:p-7 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-3 mb-3">
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold tracking-[0.25em] text-[#666] uppercase">
                  community feed
                </span>
                {christmasEnabled && (
                  <span className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-[#111] border border-[#2a2a2a] text-[10px] font-medium text-[#ccc]">
                    <ChristmasTreeIcon className="w-3 h-3" />
                    <FestiveDots />
                  </span>
                )}
              </div>
              {!loading && (
                <span className="text-[11px] font-mono px-2.5 py-0.5 rounded-full bg-[#151515] border border-[#2a2a2a] text-[#999]">
                  {total} {total === 1 ? "spot" : "spots"}
                </span>
              )}
            </div>
            <h1 className="text-[30px] md:text-[38px] font-bold text-white tracking-tight leading-[1.12] mb-2.5">
              Community Feed
            </h1>
            <p className="text-[14px] text-[#888] leading-relaxed max-w-[540px]">
              Spots added in the last 15 days across Indian cities — upvote the ones you vouch for
              and drop notes directly in the grid. Anything from the last 24 hours is marked{" "}
              <span className="text-white font-medium">New</span>.
            </p>
          </div>

          <div className="mt-6 pt-4 border-t border-[#1d1d1d] flex flex-wrap items-center gap-2.5">
            <button
              onClick={onAddSpot}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors"
            >
              <span>+</span>
              <span>Add a spot</span>
            </button>
            {sortOptions.map((opt) => {
              const active = sort === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setSort(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-[12px] font-medium border transition-colors ${active
                    ? "bg-[#1f1f1f] text-white border-[#444]"
                    : "bg-black/60 text-[#777] border-[#222] hover:text-white hover:border-[#383838]"
                    }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Bento Stack: New Additions vs Old Additions */}
        <div className="lg:col-span-4 grid grid-cols-2 lg:grid-cols-1 gap-4">
          <button
            onClick={() => setSort("newest")}
            className={`text-left rounded-2xl border p-5 transition-all flex flex-col justify-between ${sort === "newest"
              ? "bg-[#141414] border-white/40"
              : "bg-[#0a0a0a] border-[#222] hover:border-[#3a3a3a]"
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#777]">
                Last 24 Hours
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${sort === "newest"
                  ? "bg-white text-black"
                  : "bg-[#161616] text-[#888] border border-[#2a2a2a]"
                  }`}
              >
                ✦ New
              </span>
            </div>
            <div>
              <div className="text-[16px] font-bold text-white mb-0.5">New additions</div>
              <div className="text-[12px] text-[#777] leading-snug">
                Only spots added in the last 24 hours
              </div>
            </div>
          </button>

          <button
            onClick={() => setSort("oldest")}
            className={`text-left rounded-2xl border p-5 transition-all flex flex-col justify-between ${sort === "oldest"
              ? "bg-[#141414] border-white/40"
              : "bg-[#0a0a0a] border-[#222] hover:border-[#3a3a3a]"
              }`}
          >
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold tracking-wider uppercase text-[#777]">
                1–15 Days Ago
              </span>
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${sort === "oldest"
                  ? "bg-white text-black"
                  : "bg-[#161616] text-[#888] border border-[#2a2a2a]"
                  }`}
              >
                ◷ Earlier
              </span>
            </div>
            <div>
              <div className="text-[16px] font-bold text-white mb-0.5">Earlier this fortnight</div>
              <div className="text-[12px] text-[#777] leading-snug">
                Recent spots from the past 15 days
              </div>
            </div>
          </button>
        </div>
      </div>

      {/* Filter Bento Bar */}
      <div className="rounded-2xl border border-[#222] bg-[#0a0a0a] p-3.5">
        <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center">
          <div className="sm:col-span-6 relative">
            <svg
              className="absolute left-3 top-1/2 -translate-y-1/2 text-[#555]"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
            >
              <circle cx="11" cy="11" r="8" />
              <path d="m21 21-4.3-4.3" />
            </svg>
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search spots, areas, or @handles..."
              className="w-full bg-black border border-[#262626] rounded-lg py-2 pl-8 pr-3 text-[13px] text-white outline-none focus:border-[#555] transition-colors placeholder-[#555]"
            />
          </div>

          <div className="sm:col-span-3">
            <select
              value={selectedCityId}
              onChange={(e) => setSelectedCityId(e.target.value)}
              aria-label="Filter by city"
              className="w-full bg-black border border-[#262626] rounded-lg py-2 px-2.5 text-[13px] text-white outline-none focus:border-[#555] transition-colors"
            >
              <option value="all">All cities</option>
              {cities.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.icon ? `${c.icon} ` : ""}
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-3 flex items-center gap-2">
            <select
              value={selectedCategoryId}
              onChange={(e) => setSelectedCategoryId(e.target.value)}
              aria-label="Filter by category"
              className="w-full bg-black border border-[#262626] rounded-lg py-2 px-2.5 text-[13px] text-white outline-none focus:border-[#555] transition-colors"
            >
              <option value="all">All categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.icon} {cat.name}
                </option>
              ))}
            </select>
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                title="Clear filters"
                className="shrink-0 px-2.5 py-2 rounded-lg border border-[#2a2a2a] text-[12px] text-[#888] hover:text-white hover:border-[#444] transition-colors"
              >
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Bento Grid Feed */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4">
          {Array.from({ length: 7 }).map((_, idx) => {
            const { spanClass } = getBentoCardLayout(idx);
            return (
              <div
                key={idx}
                className={`${spanClass} bg-[#0a0a0a] border border-[#222] rounded-2xl p-5 animate-pulse flex flex-col justify-between min-h-[210px]`}
              >
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <div className="h-5 w-24 bg-neutral-800 rounded" />
                    <div className="h-5 w-20 bg-neutral-800 rounded" />
                    <div className="ml-auto h-4 w-14 bg-neutral-800/60 rounded" />
                  </div>
                  <div className="h-6 w-2/3 bg-neutral-800 rounded" />
                  <div className="h-4 w-full bg-neutral-800/60 rounded" />
                  <div className="h-4 w-4/5 bg-neutral-800/40 rounded" />
                </div>
                <div className="flex gap-2 pt-4 mt-4 border-t border-[#181818]">
                  <div className="h-8 w-20 bg-neutral-800 rounded-lg" />
                  <div className="h-8 w-24 bg-neutral-800/70 rounded-lg" />
                </div>
              </div>
            );
          })}
        </div>
      ) : error ? (
        <div className="bg-[#0a0a0a] border border-[#2a2a2a] rounded-2xl p-8 text-center">
          <div className="text-[14px] text-[#aaa] mb-4">{error}</div>
          <button
            onClick={handleRetry}
            className="px-4 py-2 rounded-lg bg-white text-black text-[13px] font-semibold hover:bg-[#eee] transition-colors"
          >
            Retry
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-[#0a0a0a] border border-[#222] rounded-2xl p-12 text-center">
          <div className="text-[16px] text-white font-semibold mb-1.5">
            {sort === "newest"
              ? "No new additions in the last 24 hours"
              : "No spots from the last 15 days match this view"}
          </div>
          <div className="text-[13px] text-[#666] mb-6">
            {hasActiveFilters
              ? "Try clearing your search or filters, or add the first spot here."
              : sort === "newest"
                ? "Switch to Last 15 days or add a fresh spot to the community."
                : "Be the first to contribute a spot in the last 15 days."}
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            {sort === "newest" && (
              <button
                onClick={() => setSort("recent")}
                className="px-4 py-2 rounded-lg border border-[#333] text-[13px] text-white hover:border-[#555] transition-colors"
              >
                View last 15 days
              </button>
            )}
            {hasActiveFilters && (
              <button
                onClick={clearFilters}
                className="px-4 py-2 rounded-lg border border-[#333] text-[13px] text-[#aaa] hover:text-white hover:border-[#555] transition-colors"
              >
                Clear filters
              </button>
            )}
            <button
              onClick={onAddSpot}
              className="px-4 py-2 rounded-lg bg-white text-black text-[13px] font-semibold hover:bg-[#eee] transition-colors"
            >
              + Add a spot
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 md:grid-cols-6 lg:grid-cols-12 gap-4 items-stretch">
            {items.map((spot, idx) => {
              const { spanClass, isWide } = getBentoCardLayout(idx);
              const baseVotes = spot.votes ?? 0;
              const currentVotes = localVotes[spot.id] ?? baseVotes;
              const hasVoted = votedSpotIds.has(spot.id);
              const isVotePending = Boolean(voteLoading[spot.id]);
              const mergedReviews = mergeSpotReviews(localReviews[spot.id], spot.reviews);
              const isCommentsOpen = expandedComments.has(spot.id);
              const isVerified = Boolean(spot.verified) || currentVotes >= 10;
              const { label: dateLabel, isNew } = formatRelativeDate(spot.createdAt);
              const rawSpotCategories =
                Array.isArray(spot.categories) && spot.categories.length > 0
                  ? spot.categories
                  : spot.category
                    ? [spot.category]
                    : [];
              const spotCategories = filterVisibleCategories(rawSpotCategories);
              const descriptionText = spot.description || spot.desc;

              return (
                <article
                  key={spot.id}
                  className={`${spanClass} rounded-2xl border border-[#222] hover:border-[#3a3a3a] transition-colors p-5 flex flex-col justify-between bg-[#0a0a0a]`}
                >
                  {/* Card Body */}
                  <div className="flex-1 flex flex-col">
                    {/* Top Metadata Row */}
                    <div className="flex flex-wrap items-center gap-1.5 mb-3.5">
                      {spot.city && (
                        <button
                          onClick={() => setSelectedCityId(spot.cityId)}
                          title={`Filter by ${spot.city.name}`}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-[#141414] border border-[#282828] text-[#ccc] hover:border-[#444] hover:text-white transition-colors"
                        >
                          <span>{spot.city.icon || "❖"}</span>
                          <span>{spot.city.name}</span>
                        </button>
                      )}
                      {spotCategories.map((cat) => (
                        <button
                          key={cat.id}
                          onClick={() => setSelectedCategoryId(cat.id)}
                          title={`Filter by ${cat.name}`}
                          className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded-md bg-[#141414] border border-[#282828] text-[#999] hover:border-[#444] hover:text-white transition-colors"
                        >
                          <span className="grayscale">{cat.icon}</span>
                          <span>{cat.name}</span>
                        </button>
                      ))}
                      {isVerified && (
                        <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-md bg-white/10 border border-white/20 text-white font-medium">
                          ✓ Verified
                        </span>
                      )}

                      <div className="ml-auto flex items-center gap-1.5 text-[11px] text-[#666]">
                        {isNew && (
                          <span className="px-1.5 py-[1px] rounded text-[9px] uppercase tracking-wider font-bold bg-white text-black">
                            New
                          </span>
                        )}
                        {dateLabel && <span className="font-mono">{dateLabel}</span>}
                      </div>
                    </div>

                    {/* Title & Area */}
                    <div className="mb-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <h2
                          onClick={() => onOpenSpot(spot)}
                          className={`${isWide ? "text-[20px] md:text-[22px]" : "text-[18px]"
                            } font-bold text-white tracking-tight leading-snug cursor-pointer hover:underline underline-offset-4 decoration-[#555]`}
                        >
                          {spot.name}
                        </h2>
                        <button
                          onClick={() => onOpenSpot(spot)}
                          aria-label={`Open ${spot.name}`}
                          className="shrink-0 w-7 h-7 rounded-lg border border-[#242424] bg-black/50 flex items-center justify-center text-[12px] text-[#777] hover:text-white hover:border-[#444] transition-colors"
                        >
                          ↗
                        </button>
                      </div>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12px] text-[#888] mt-1">
                        <span>{spot.area}</span>
                        <span className="text-[#444]">·</span>
                        <span className="text-[#666]">
                          by{" "}
                          <span className="text-[#999]">
                            {formatHandle(spot.submitterHandle)}
                          </span>
                        </span>
                      </div>
                    </div>

                    {/* Description */}
                    {descriptionText && (
                      <p
                        className={`text-[13px] md:text-[14px] text-[#b8b8b8] leading-relaxed mb-4 ${isWide ? "line-clamp-4" : "line-clamp-3"
                          }`}
                      >
                        {descriptionText}
                      </p>
                    )}

                    {/* Quick Metadata Pills */}
                    {(spot.time || spot.price || spot.locationUrl) && (
                      <div className="mt-auto pb-3.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#777]">
                        {spot.time && (
                          <span className="px-2 py-0.5 rounded bg-[#111] border border-[#1f1f1f]">
                            {spot.time}
                          </span>
                        )}
                        {spot.price && (
                          <span className="px-2 py-0.5 rounded bg-[#111] border border-[#1f1f1f]">
                            {spot.price}
                          </span>
                        )}
                        {spot.locationUrl && (
                          <a
                            href={spot.locationUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2 py-0.5 rounded bg-[#111] border border-[#1f1f1f] text-[#aaa] hover:text-white hover:border-[#383838] transition-colors"
                          >
                            Map ↗
                          </a>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer: Upvote & Comment */}
                  <div className="pt-3 border-t border-[#1b1b1b]">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() =>
                            hasVoted
                              ? onDownvote(spot.id, baseVotes)
                              : onUpvote(spot.id, baseVotes)
                          }
                          disabled={isVotePending}
                          title={hasVoted ? "Remove upvote" : "Upvote this spot"}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors disabled:opacity-50 ${hasVoted
                            ? "bg-white text-black border-white"
                            : "bg-black text-white border-[#2a2a2a] hover:border-[#555]"
                            }`}
                        >
                          <svg width="10" height="10" viewBox="0 0 24 24" fill="currentColor">
                            <path d="M12 2L22 20H2L12 2Z" />
                          </svg>
                          <span className="font-mono">
                            {isVotePending ? "…" : currentVotes}
                          </span>
                        </button>

                        <button
                          onClick={() => toggleComments(spot.id)}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors ${isCommentsOpen
                            ? "bg-[#1a1a1a] text-white border-[#444]"
                            : "bg-black text-[#aaa] border-[#2a2a2a] hover:text-white hover:border-[#555]"
                            }`}
                        >
                          <svg
                            width="12"
                            height="12"
                            viewBox="0 0 24 24"
                            fill="none"
                            stroke="currentColor"
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                          </svg>
                          <span className="font-mono">{mergedReviews.length}</span>
                          <span className="hidden sm:inline">
                            {mergedReviews.length === 1 ? "comment" : "comments"}
                          </span>
                        </button>
                      </div>

                      <div className="flex items-center gap-3">
                        {confirmDeleteId === spot.id ? (
                          !authLoaded || !isSignedIn ? (
                            <div className="flex items-center gap-1.5">
                              <SignInButton mode="modal">
                                <button className="text-[11px] px-2 py-0.5 rounded bg-white text-black font-medium hover:bg-[#eaeaea] transition-colors">
                                  Sign in to delete
                                </button>
                              </SignInButton>
                              <SignUpButton mode="modal">
                                <button className="text-[11px] px-2 py-0.5 rounded border border-[#333] text-[#aaa] hover:text-white transition-colors">
                                  Sign up
                                </button>
                              </SignUpButton>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                className="text-[11px] text-[#777] hover:text-white transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div className="flex items-center gap-1.5">
                              <button
                                onClick={() => handleDeleteSpot(spot.id)}
                                disabled={deletingId === spot.id}
                                className="text-[11px] px-2 py-0.5 rounded bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 transition-colors disabled:opacity-50"
                              >
                                {deletingId === spot.id ? "Deleting…" : "Confirm"}
                              </button>
                              <button
                                onClick={() => setConfirmDeleteId(null)}
                                disabled={deletingId === spot.id}
                                className="text-[11px] text-[#777] hover:text-white transition-colors"
                              >
                                Cancel
                              </button>
                            </div>
                          )
                        ) : (
                          <button
                            onClick={() => setConfirmDeleteId(spot.id)}
                            title="Delete spot"
                            className="text-[11px] text-[#555] hover:text-red-400 transition-colors"
                          >
                            Delete
                          </button>
                        )}
                        <button
                          onClick={() => onOpenSpot(spot)}
                          className="text-[11px] text-[#666] hover:text-white transition-colors"
                        >
                          Details →
                        </button>
                      </div>
                    </div>

                    {deleteCardError[spot.id] && (
                      <div className="text-[11px] text-red-400 mt-2">
                        {deleteCardError[spot.id]}
                      </div>
                    )}
                    {deleteCardSuccess[spot.id] && (
                      <div className="text-[11px] text-emerald-400 mt-2">
                        {deleteCardSuccess[spot.id]}
                      </div>
                    )}

                    {/* Collapsed Latest Comment Preview */}
                    {!isCommentsOpen && mergedReviews.length > 0 && (
                      <div
                        onClick={() => toggleComments(spot.id)}
                        className="mt-2.5 px-2.5 py-1.5 rounded-lg bg-[#111] border border-[#1d1d1d] text-[12px] text-[#888] cursor-pointer hover:border-[#333] transition-colors line-clamp-1"
                      >
                        <span className="text-[#ccc] font-medium mr-1">
                          {formatHandle(mergedReviews[0].submitterHandle)}:
                        </span>
                        <span>{mergedReviews[0].text}</span>
                      </div>
                    )}

                    {/* Expanded Inline Comments & Composer */}
                    {isCommentsOpen && (
                      <div className="mt-3.5 pt-3.5 border-t border-[#1d1d1d] space-y-3">
                        {mergedReviews.length === 0 ? (
                          <div className="text-[12px] text-[#666] italic">
                            No comments yet. Share a tip or note about this spot.
                          </div>
                        ) : (
                          <div className="space-y-2.5 max-h-[220px] overflow-y-auto pr-1">
                            {mergedReviews.map((rev, i) => {
                              const revAuthor = formatHandle(rev.submitterHandle);
                              const { label: revTime } = formatRelativeDate(rev.createdAt);
                              return (
                                <div key={rev.id || i} className="flex gap-2.5">
                                  <div className="w-6 h-6 rounded-md bg-[#141414] border border-[#2a2a2a] flex items-center justify-center text-[10px] font-bold text-[#888] shrink-0">
                                    {revAuthor.replace(/^@/, "").charAt(0).toUpperCase() || "A"}
                                  </div>
                                  <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[12px] font-semibold text-white truncate">
                                        {revAuthor}
                                      </span>
                                      {revTime && (
                                        <span className="text-[10px] text-[#555] font-mono shrink-0">
                                          {revTime}
                                        </span>
                                      )}
                                    </div>
                                    <p className="text-[12px] text-[#aaa] leading-relaxed break-words">
                                      {rev.text}
                                    </p>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}

                        <div className="bg-black border border-[#282828] rounded-lg p-2.5">
                          <textarea
                            value={draftText[spot.id] || ""}
                            onChange={(e) =>
                              setDraftText((prev) => ({ ...prev, [spot.id]: e.target.value }))
                            }
                            placeholder="Add a comment or local tip..."
                            className="w-full bg-transparent text-[12px] text-white outline-none resize-none min-h-[52px] placeholder-[#555]"
                          />
                          <div className="border-t border-[#1c1c1c] pt-2 mt-1.5 flex items-center gap-2">
                            <input
                              value={draftHandle[spot.id] || ""}
                              onChange={(e) =>
                                setDraftHandle((prev) => ({ ...prev, [spot.id]: e.target.value }))
                              }
                              placeholder="@handle"
                              className="bg-transparent text-[11px] text-white outline-none placeholder-[#555] flex-1 min-w-0 border-b border-[#262626] pb-0.5 focus:border-[#555] transition-colors"
                            />
                            <button
                              onClick={() => handleSubmitComment(spot.id)}
                              disabled={Boolean(commentSubmitting[spot.id])}
                              className="shrink-0 px-3 py-1 bg-white text-black text-[11px] font-semibold rounded-md hover:bg-[#eaeaea] transition-colors disabled:opacity-50"
                            >
                              {commentSubmitting[spot.id] ? "Posting..." : "Post"}
                            </button>
                          </div>
                          {commentError[spot.id] && (
                            <div className="text-[11px] text-red-400 mt-1.5">
                              {commentError[spot.id]}
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {hasMore && (
            <div className="pt-2 flex justify-center">
              <button
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="px-5 py-2.5 rounded-xl border border-[#2a2a2a] bg-[#0a0a0a] text-[13px] text-[#ccc] hover:text-white hover:border-[#444] transition-colors disabled:opacity-50"
              >
                {loadingMore ? "Loading more..." : "Load more spots"}
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}
