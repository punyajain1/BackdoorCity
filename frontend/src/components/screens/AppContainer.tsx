"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { SignInButton, SignUpButton, UserButton, useAuth, useUser } from "@clerk/nextjs";
import AddSpotScreen from "@/components/screens/AddSpotScreen";
import CommunityFeedScreen, { FeedSpot, FeedReview } from "@/components/screens/CommunityFeedScreen";
import MysteryGiftBuilder from "@/components/gift/MysteryGiftBuilder";
import AiSantaWidget from "@/components/santa/AiSantaWidget";
import MessageModal from "@/components/screens/MessageModal";
import { ChristmasToggle, ChristmasTreeIcon, FestiveDots, useChristmasTheme } from "@/components/ui/ChristmasTheme";
import { API_URL } from "@/lib/api";
import { filterVisibleCategories } from "@/lib/categories";
import { SantaRecommendedSpot } from "@/lib/santa";

const toSlug = (str: string) => str.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, '');

export default function AppContainer({ slug, initialView }: { slug?: string[]; initialView?: "gift" }) {
  const { isLoaded: authLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();
  const { enabled: christmasEnabled } = useChristmasTheme();
  const isInitialFeed = slug?.[0] === 'feed';
  const isInitialGift = initialView === "gift" || slug?.[0] === 'gift';

  const [cities, setCities] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [spots, setSpots] = useState<any[]>([]);

  const [activeCity, setActiveCity] = useState<any>(null);
  const [activeCategory, setActiveCategory] = useState<any>(null);
  const [activeSpot, setActiveSpot] = useState<any>(null);

  const [screen, setScreen] = useState<"wiki" | "add">("wiki");
  const [loadingSpots, setLoadingSpots] = useState(false);
  const [loadingSidebar, setLoadingSidebar] = useState(true);
  const [citySearch, setCitySearch] = useState("");
  const [showWelcome, setShowWelcome] = useState(!isInitialFeed && !isInitialGift && !(slug && slug[0]));
  const [showFeed, setShowFeed] = useState(isInitialFeed);
  const [showGift, setShowGift] = useState(isInitialGift);
  const [santaOpen, setSantaOpen] = useState(false);
  const [messageModalOpen, setMessageModalOpen] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const [initialSpotLoaded, setInitialSpotLoaded] = useState(false);

  // Local interaction state
  const [localVotes, setLocalVotes] = useState<Record<string, number>>({});
  const [votedSpotIds, setVotedSpotIds] = useState<Set<string>>(new Set());
  const [voteLoading, setVoteLoading] = useState<Record<string, boolean>>({});
  const [localReviews, setLocalReviews] = useState<Record<string, any[]>>({});

  const [newReview, setNewReview] = useState("");
  const [reviewEmail, setReviewEmail] = useState("anonymous@example.com");
  const [handle, setHandle] = useState("");
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState("");

  // Edit spot state
  const [editOpen, setEditOpen] = useState(false);
  const [editFields, setEditFields] = useState<Record<string, string>>({});
  const [editCategoryIds, setEditCategoryIds] = useState<string[]>([]);
  const [editReason, setEditReason] = useState("");
  const [editEmail, setEditEmail] = useState("anonymous@example.com");
  const [editLoading, setEditLoading] = useState(false);
  const [editError, setEditError] = useState("");
  const [editSuccess, setEditSuccess] = useState("");

  // Delete spot state
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteReason, setDeleteReason] = useState("");
  const [deleteLoading, setDeleteLoading] = useState(false);
  const [deleteError, setDeleteError] = useState("");
  const [deleteSuccess, setDeleteSuccess] = useState("");
  const [authPromptAction, setAuthPromptAction] = useState<'edit' | 'delete' | null>(null);

  useEffect(() => {
    if (!authLoaded || !isSignedIn) {
      return;
    }
    let active = true;
    getToken()
      .then((token) => {
        if (!token) return null;
        return fetch(`${API_URL}/api/admin/me`, {
          headers: { Authorization: `Bearer ${token}` },
        }).then((r) => (r.ok ? r.json() : null));
      })
      .then((data) => {
        if (active && data) setIsAdmin(Boolean(data.isAdmin));
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [authLoaded, isSignedIn, getToken]);

  useEffect(() => {
    setLoadingSidebar(true);
    Promise.all([
      fetch(`${API_URL}/api/cities`).then(res => {
        if (!res.ok) throw new Error("Failed to fetch cities");
        return res.json();
      }),
      fetch(`${API_URL}/api/categories`).then(res => {
        if (!res.ok) throw new Error("Failed to fetch categories");
        return res.json();
      })
    ])
      .then(([citiesData, categoriesData]) => {
        setCities(citiesData);

        const mappedCategories = filterVisibleCategories(categoriesData);
        setCategories(mappedCategories);

        let initialCity = null;
        let initialCategory = null;

        if (slug && slug[0] && slug[0] !== 'feed') {
          initialCity = citiesData.find((c: any) => toSlug(c.name) === slug[0]);
        }
        if (slug && slug[1] && slug[0] !== 'feed') {
          initialCategory = mappedCategories.find((c: any) => toSlug(c.name) === slug[1]);
        }

        if (slug && slug[0] === 'feed') {
          setShowFeed(true);
          setShowWelcome(false);
        } else if (initialCity) {
          setActiveCity(initialCity);
          setShowWelcome(false);
          setShowFeed(false);
        }
        if (initialCategory) {
          setActiveCategory(initialCategory);
        } else if (mappedCategories.length > 0 && (!slug || !slug[1])) {
          setActiveCategory(mappedCategories[0]);
        }
      })
      .catch(err => {
        console.error("Failed to fetch initial sidebar data:", err);
      })
      .finally(() => {
        setLoadingSidebar(false);
      });
  }, []);

  useEffect(() => {
    if (refreshTrigger === 0) return;
    fetch(`${API_URL}/api/cities`)
      .then(res => res.ok ? res.json() : null)
      .then(data => {
        if (data) setCities(data);
      })
      .catch(console.error);
  }, [refreshTrigger]);

  useEffect(() => {
    if (activeCity && activeCategory && !showFeed) {
      setLoadingSpots(true);
      fetch(`${API_URL}/api/spots?cityId=${activeCity.id}&categoryId=${activeCategory.id}`)
        .then(res => res.json())
        .then(data => {
          setSpots(data);
          let initialSpot = null;
          if (slug && slug[2] && !initialSpotLoaded) {
            initialSpot = data.find((s: any) => toSlug(s.name) === slug[2]);
            setInitialSpotLoaded(true);
          }
          if (initialSpot) {
            setActiveSpot(initialSpot);
          } else if (activeSpot) {
            const found = data.find((s: any) => s.id === activeSpot.id);
            setActiveSpot(found || null);
          } else {
            setActiveSpot(null);
          }
          setLoadingSpots(false);
        })
        .catch(err => {
          console.error("Failed to fetch spots:", err);
          setLoadingSpots(false);
        });
    }
  }, [activeCity, activeCategory, slug, initialSpotLoaded, showFeed, refreshTrigger]);

  useEffect(() => {
    const handlePopState = () => {
      const parts = window.location.pathname.split('/').filter(Boolean);
      if (parts.length === 0) {
        setShowWelcome(true);
        setShowFeed(false);
        setShowGift(false);
        setActiveCity(null);
        setActiveSpot(null);
      } else if (parts[0] === 'feed') {
        setShowFeed(true);
        setShowGift(false);
        setShowWelcome(false);
        setActiveSpot(null);
      } else if (parts[0] === 'gift' && !parts[1]) {
        setShowGift(true);
        setShowFeed(false);
        setShowWelcome(false);
        setActiveSpot(null);
      } else {
        const matchedCity = cities.find((c: any) => toSlug(c.name) === parts[0]);
        if (matchedCity) {
          setShowFeed(false);
          setShowGift(false);
          setShowWelcome(false);
          setActiveCity(matchedCity);
          if (parts[1]) {
            const matchedCat = categories.find((cat: any) => toSlug(cat.name) === parts[1]);
            if (matchedCat) setActiveCategory(matchedCat);
          }
          if (!parts[2]) {
            setActiveSpot(null);
          }
        }
      }
    };

    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [cities, categories]);

  useEffect(() => {
    if (loadingSidebar) return;
    let path = '/';
    if (showGift) {
      path = '/gift';
    } else if (showFeed) {
      path = '/feed';
    } else if (showWelcome) {
      path = '/';
    } else if (activeCity) {
      path = `/${toSlug(activeCity.name)}`;
      if (activeCategory) {
        path += `/${toSlug(activeCategory.name)}`;
        if (activeSpot) {
          path += `/${toSlug(activeSpot.name)}`;
        }
      }
    }
    if (window.location.pathname !== path) {
      window.history.pushState(null, '', path);
    }
  }, [activeCity, activeCategory, activeSpot, showWelcome, showFeed, showGift, loadingSidebar]);

  const handleUpvote = async (spotId: string, currentVotes: number) => {
    if (voteLoading[spotId] || votedSpotIds.has(spotId)) return;
    setVoteLoading(prev => ({ ...prev, [spotId]: true }));
    try {
      const res = await fetch(`${API_URL}/api/spots/${spotId}/upvote`, { method: 'POST' });
      if (res.ok) {
        setLocalVotes(prev => ({ ...prev, [spotId]: (prev[spotId] ?? currentVotes) + 1 }));
        setVotedSpotIds(prev => { const n = new Set(prev); n.add(spotId); return n; });
      }
    } catch (err) {
      console.error('Upvote failed:', err);
    } finally {
      setVoteLoading(prev => ({ ...prev, [spotId]: false }));
    }
  };

  const handleDownvote = async (spotId: string, currentVotes: number) => {
    if (voteLoading[spotId] || !votedSpotIds.has(spotId)) return;
    setVoteLoading(prev => ({ ...prev, [spotId]: true }));
    try {
      const res = await fetch(`${API_URL}/api/spots/${spotId}/downvote`, { method: 'POST' });
      if (res.ok) {
        setLocalVotes(prev => ({ ...prev, [spotId]: Math.max(0, (prev[spotId] ?? currentVotes) - 1) }));
        setVotedSpotIds(prev => { const n = new Set(prev); n.delete(spotId); return n; });
      }
    } catch (err) {
      console.error('Downvote failed:', err);
    } finally {
      setVoteLoading(prev => ({ ...prev, [spotId]: false }));
    }
  };

  const handlePostReview = async (spotId: string) => {
    if (!newReview.trim()) { setReviewError('Review text is required.'); return; }
    // Email is commented out
    // if (!reviewEmail.trim()) { setReviewError('Email is required.'); return; }
    setReviewError('');
    setReviewLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/reviews`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: newReview.trim(),
          spotId,
          submitterEmail: reviewEmail.trim(),
          submitterHandle: handle.trim()
            ? (handle.startsWith('@') ? handle.trim() : `@${handle.trim()}`)
            : "anonymous",
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setReviewError(err?.message || 'Failed to submit review.');
        return;
      }

      const saved = await res.json();
      setLocalReviews(prev => ({
        ...prev,
        [spotId]: [saved, ...(prev[spotId] || [])],
      }));
      setNewReview('');
      setReviewEmail('');
      setHandle('');
    } catch (err) {
      console.error('Review failed:', err);
      setReviewError('Network error. Please try again.');
    } finally {
      setReviewLoading(false);
    }
  };

  const handleEditSubmit = async () => {
    if (!isSignedIn) {
      setEditError('Please sign in to edit this spot.');
      return;
    }
    if (editCategoryIds.length === 0) {
      setEditError('Please keep at least one experience/category selected.');
      return;
    }
    setEditError('');
    setEditLoading(true);
    setEditSuccess('');
    try {
      const token = await getToken();
      if (!token) {
        setEditError('Authentication session expired. Please sign in again.');
        return;
      }

      const payload: Record<string, any> = {
        submitterEmail: user?.primaryEmailAddress?.emailAddress || editEmail.trim(),
        categoryIds: editCategoryIds,
        ...(editReason.trim() ? { reason: editReason.trim() } : {}),
      };
      Object.entries(editFields).forEach(([k, v]) => {
        if (v.trim()) payload[k] = v.trim();
      });
      const res = await fetch(`${API_URL}/api/spots/${activeSpot.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setEditError(err?.error || err?.message || 'Update request failed. Please try again.');
        return;
      }
      const data = await res.json();
      if (data?.queued) {
        setEditSuccess(data.message || 'Edit request submitted for admin approval.');
        setEditOpen(false);
        setEditFields({});
        setEditReason('');
        setEditEmail('');
        return;
      }

      setActiveSpot(data);
      const stillInActiveCategory =
        !activeCategory ||
        data.categoryId === activeCategory.id ||
        (Array.isArray(data.categories) && data.categories.some((c: any) => c.id === activeCategory.id));

      if (stillInActiveCategory) {
        setSpots(prev => prev.map(s => s.id === data.id ? data : s));
      } else {
        const fallbackCat = categories.find(c => c.id === data.categoryId) || data.category;
        if (fallbackCat) setActiveCategory(fallbackCat);
      }
      setEditSuccess('Spot updated successfully.');
      setEditOpen(false);
      setEditFields({});
      setEditReason('');
      setEditEmail('');
    } catch (err) {
      console.error('Edit failed:', err);
      setEditError('Network error. Please try again.');
    } finally {
      setEditLoading(false);
    }
  };

  const handleDeleteSpot = async (spotId: string) => {
    if (!isSignedIn) {
      setDeleteError('Please sign in to submit a delete request.');
      return;
    }
    setDeleteError('');
    setDeleteSuccess('');
    setDeleteLoading(true);
    try {
      const token = await getToken();
      if (!token) {
        setDeleteError('Authentication session expired. Please sign in again.');
        return;
      }

      const res = await fetch(`${API_URL}/api/spots/${spotId}`, {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          ...(deleteReason.trim() ? { reason: deleteReason.trim() } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setDeleteError(err?.error || err?.message || 'Failed to submit delete request.');
        return;
      }
      const data = await res.json().catch(() => ({}));
      if (data?.queued) {
        setDeleteSuccess(data.message || 'Delete request submitted for admin approval.');
        setConfirmDelete(false);
        setDeleteReason('');
        return;
      }
      setSpots(prev => prev.filter(s => s.id !== spotId));
      setActiveSpot(null);
      setEditOpen(false);
      setConfirmDelete(false);
      setRefreshTrigger(t => t + 1);
    } catch (err) {
      console.error('Delete failed:', err);
      setDeleteError('Network error. Please try again.');
    } finally {
      setDeleteLoading(false);
    }
  };

  const handleSpotDeletedFromFeed = (spotId: string) => {
    setSpots(prev => prev.filter(s => s.id !== spotId));
    if (activeSpot?.id === spotId) {
      setActiveSpot(null);
    }
    setRefreshTrigger(t => t + 1);
  };

  const handleReviewAddedFromFeed = (spotId: string, savedReview: FeedReview) => {
    setLocalReviews(prev => ({
      ...prev,
      [spotId]: [savedReview, ...(prev[spotId] || [])],
    }));
  };

  const handleOpenSpotFromFeed = (spot: FeedSpot) => {
    const targetCity = cities.find(c => c.id === spot.cityId) || spot.city;
    const targetCategory = categories.find(c => c.id === spot.categoryId) || spot.category;
    if (targetCity) setActiveCity(targetCity);
    if (targetCategory) setActiveCategory(targetCategory);
    setActiveSpot(spot);
    setShowFeed(false);
    setShowGift(false);
    setShowWelcome(false);
    setMobileMenuOpen(false);
  };

  const goHome = () => {
    setShowWelcome(true);
    setShowFeed(false);
    setShowGift(false);
    setActiveCity(null);
    setActiveSpot(null);
    setMobileMenuOpen(false);
  };

  const goFeed = () => {
    setShowFeed(true);
    setShowGift(false);
    setShowWelcome(false);
    setActiveSpot(null);
    setMobileMenuOpen(false);
  };

  const goGift = () => {
    setShowGift(true);
    setShowFeed(false);
    setShowWelcome(false);
    setActiveSpot(null);
    setMobileMenuOpen(false);
  };

  const handleOpenSpotFromSanta = (recSpot: SantaRecommendedSpot) => {
    const targetCity = cities.find((c) => c.id === recSpot.cityId);
    const targetCategory =
      categories.find((c) => c.id === recSpot.categoryId) ||
      categories.find((c) => c.name.toLowerCase() === recSpot.categoryName.toLowerCase());
    if (targetCity) setActiveCity(targetCity);
    if (targetCategory) setActiveCategory(targetCategory);
    setActiveSpot({
      id: recSpot.id,
      name: recSpot.name,
      area: recSpot.area,
      cityId: recSpot.cityId,
      categoryId: targetCategory?.id || recSpot.categoryId,
      locationUrl: recSpot.locationUrl,
      time: recSpot.time,
      price: recSpot.price,
      description: recSpot.description,
      submitterHandle: recSpot.submitterHandle,
      votes: recSpot.votes,
      reviews: recSpot.topReview
        ? [{ text: recSpot.topReview, submitterHandle: "local" }]
        : [],
    });
    setShowFeed(false);
    setShowGift(false);
    setShowWelcome(false);
    setMobileMenuOpen(false);
    setSantaOpen(false);
  };

  if (screen === "add") {
    return (
      <AddSpotScreen
        onBack={() => setScreen("wiki")}
        onSpotAdded={() => setRefreshTrigger(t => t + 1)}
      />
    );
  }

  return (
    <div className="w-full h-dvh flex bg-black text-white font-sans overflow-hidden">

      {/* Mobile Overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/60 backdrop-blur-sm z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Pane 1: Cities (Folders) */}
      <div className={`fixed inset-y-0 left-0 w-[280px] z-50 transform transition-transform duration-300 md:relative md:translate-x-0 md:flex md:w-[240px] shrink-0 bg-[#111] border-r border-[#333] flex-col ${mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        <div className="p-4 pl-5 pb-2 flex items-center justify-between mt-2">
          <button
            onClick={goHome}
            className="flex items-center gap-1.5 text-[11px] font-semibold tracking-widest text-[#888] hover:text-white uppercase transition-colors"
          >
            {christmasEnabled && <ChristmasTreeIcon className="w-3.5 h-3.5 shrink-0" />}
            <span>BackdoorCity</span>
            {christmasEnabled && <FestiveDots className="ml-0.5" />}
          </button>
          <button className="md:hidden text-[#888] text-[18px]" onClick={() => setMobileMenuOpen(false)}>✕</button>
        </div>

        {/* Primary Nav: Home, Community Feed, Mystery Gift, AI Santa, Add Spot */}
        <div className="px-3 pt-1 pb-3 space-y-0.5 border-b border-[#222] mb-2">
          <button
            onClick={goHome}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors ${showWelcome && !showFeed && !showGift ? `bg-[#222] text-white ${christmasEnabled ? 'border-l-2 border-l-green-500' : ''}` : 'hover:bg-[#1a1a1a] text-[#888]'}`}
          >
            <span className={`text-[13px] opacity-90 ${christmasEnabled && showWelcome && !showFeed && !showGift ? 'text-green-400' : ''}`}>❖</span>
            <span className="text-[13px] font-medium">home</span>
          </button>
          <button
            onClick={goFeed}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors ${showFeed ? `bg-[#222] text-white ${christmasEnabled ? 'border-l-2 border-l-green-500' : ''}` : 'hover:bg-[#1a1a1a] text-[#888]'}`}
          >
            <span className={`text-[13px] opacity-90 ${christmasEnabled && showFeed ? 'text-red-400' : ''}`}>✦</span>
            <span className="text-[13px] font-medium flex-1">community feed</span>
            <span className={`text-[10px] px-1.5 py-[1px] rounded bg-[#1f1f1f] border ${christmasEnabled ? 'text-green-400 border-green-500/30' : 'text-[#aaa] border-[#333]'}`}>live</span>
          </button>
          <button
            onClick={goGift}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors ${showGift ? `bg-[#222] text-white ${christmasEnabled ? 'border-l-2 border-l-red-500' : ''}` : 'hover:bg-[#1a1a1a] text-[#888] hover:text-white'}`}
          >
            <span className="text-[13px] opacity-90">🎁</span>
            <span className="text-[13px] font-medium flex-1">mystery gift</span>
            <span className={`text-[10px] px-1.5 py-[1px] rounded bg-[#1f1f1f] border ${christmasEnabled ? 'text-red-400 border-red-500/30' : 'text-[#aaa] border-[#333]'}`}>xmas</span>
          </button>
          <button
            onClick={() => { setMobileMenuOpen(false); setSantaOpen(true); }}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors ${santaOpen ? `bg-[#222] text-white ${christmasEnabled ? 'border-l-2 border-l-green-500' : ''}` : 'hover:bg-[#1a1a1a] text-[#888] hover:text-white'}`}
          >
            <span className="text-[13px] opacity-90">🎅</span>
            <span className="text-[13px] font-medium flex-1">ai santa</span>
            <span className="text-[10px] px-1.5 py-[1px] rounded bg-[#1f1f1f] text-green-400 border border-green-500/30">ai</span>
          </button>
          <button
            onClick={() => { setMobileMenuOpen(false); setScreen("add"); }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-left hover:bg-[#1a1a1a] text-[#888] hover:text-white transition-colors"
          >
            <span className="text-[14px] opacity-90">+</span>
            <span className="text-[13px] font-medium flex-1">add a spot</span>
            {authLoaded && !isSignedIn && (
              <span className="text-[10px] px-1.5 py-[1px] rounded bg-[#1a1a1a] text-[#777] border border-[#2a2a2a]">sign in</span>
            )}
          </button>
          <button
            onClick={() => { setMobileMenuOpen(false); setMessageModalOpen(true); }}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-left hover:bg-[#1a1a1a] text-[#888] hover:text-white transition-colors"
          >
            <span className="text-[13px] opacity-90">✉</span>
            <span className="text-[13px] font-medium flex-1">send message</span>
          </button>
          {isSignedIn && isAdmin && (
            <Link
              href="/admin"
              onClick={() => setMobileMenuOpen(false)}
              className="w-full flex items-center gap-3 px-3 py-2 rounded-md text-left hover:bg-[#1a1a1a] text-[#888] hover:text-white transition-colors"
            >
              <span className="text-[13px] opacity-90">🛡️</span>
              <span className="text-[13px] font-medium flex-1">admin dashboard</span>
            </Link>
          )}
        </div>

        <div className="px-5 pb-1.5 text-[10px] font-semibold tracking-widest text-[#555] uppercase">
          Cities
        </div>
        {/* City search */}
        <div className="px-3 pb-2">
          <div className="relative">
            <svg className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#555]" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
            <input
              id="city-search"
              value={citySearch}
              onChange={e => setCitySearch(e.target.value)}
              placeholder="search city..."
              className="w-full bg-black border border-[#2a2a2a] rounded py-1 pl-7 pr-3 text-[12px] text-white outline-none focus:border-[#555] transition-colors placeholder-[#555]"
            />
          </div>
        </div>
        <div className="flex-1 overflow-y-auto px-3 space-y-0.5 mt-1">
          {loadingSidebar ? (
            <div className="space-y-3 px-3 py-2">
              {/* Premium Waking Up Disclaimer */}
              <div className="text-[11px] text-[#888] leading-relaxed bg-[#1a1a1a] rounded-md p-3 border border-[#2a2a2a] mb-4 animate-pulse">
                <div className="flex items-center gap-2 text-amber-500/90 mb-1 font-semibold">
                  <svg className="w-3 h-3 animate-spin shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
                    <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4"></circle>
                    <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"></path>
                  </svg>
                  <span>Waking up database...</span>
                </div>
                The backend on Render is waking up from its free-tier sleep. It will load in just a second!
              </div>
              {/* Pulse skeletons */}
              {Array.from({ length: 12 }).map((_, idx) => {
                const widths = ["w-1/2", "w-2/3", "w-3/4", "w-3/5", "w-5/6", "w-4/5"];
                const widthClass = widths[idx % widths.length];
                return (
                  <div key={idx} className="flex items-center gap-3 py-1.5 animate-pulse">
                    <div className="w-4 h-4 rounded bg-neutral-800" />
                    <div className={`h-3.5 bg-neutral-800 rounded ${widthClass}`} />
                    <div className="ml-auto w-5 h-3 bg-neutral-800/40 rounded-sm" />
                  </div>
                );
              })}
            </div>
          ) : (
            <>
              {cities
                .filter(city => (city._count?.spots ?? 0) > 0)
                .filter(city => city.name.toLowerCase().includes(citySearch.toLowerCase()))
                .sort((a, b) => (b._count?.spots ?? 0) - (a._count?.spots ?? 0))
                .map(city => {
                  const isActive = !showFeed && !showGift && !showWelcome && activeCity?.id === city.id;
                  return (
                    <div
                      key={city.id}
                      onClick={() => { setActiveCity(city); setShowWelcome(false); setShowFeed(false); setShowGift(false); setActiveSpot(null); setMobileMenuOpen(false); }}
                      className={`flex items-center gap-3 px-3 py-2 rounded-md cursor-pointer transition-colors ${isActive ? 'bg-[#222] text-white' : 'hover:bg-[#1a1a1a] text-[#888]'
                        }`}
                    >
                      <div className="text-[14px] opacity-90">{city.icon || '❖'}</div>
                      <div className="text-[14px] font-medium flex-1">{city.name.toLowerCase()}</div>
                      {city._count?.spots > 0 && (
                        <div className="text-[10px] text-[#555]">{city._count.spots}</div>
                      )}
                    </div>
                  )
                })
              }
              {citySearch && cities.filter(c => (c._count?.spots ?? 0) > 0 && c.name.toLowerCase().includes(citySearch.toLowerCase())).length === 0 && (
                <div className="px-3 py-2 text-[12px] text-[#555] italic">no cities found</div>
              )}
            </>
          )}
        </div>

        {/* Christmas Theme Toggle */}
        <div className="px-3 pt-2 pb-2 border-t border-[#1d1d1d] bg-[#0e0e0e]">
          <ChristmasToggle variant="sidebar" />
        </div>

        {/* Account / Auth Footer */}
        <div className="p-3 border-t border-[#222] bg-[#0d0d0d]">
          {!authLoaded ? (
            <div className="h-8 rounded bg-[#1a1a1a] animate-pulse" />
          ) : isSignedIn ? (
            <div className="flex items-center gap-2.5 px-1 py-0.5">
              <UserButton />
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-medium text-white truncate">
                  {user?.fullName || user?.username || "Signed in"}
                </div>
                <div className="text-[10px] text-[#666] truncate">
                  {user?.primaryEmailAddress?.emailAddress || ""}
                </div>
              </div>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <SignInButton mode="modal">
                <button className="flex-1 px-3 py-1.5 rounded-md bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors">
                  Sign in
                </button>
              </SignInButton>
              <SignUpButton mode="modal">
                <button className="flex-1 px-3 py-1.5 rounded-md border border-[#333] bg-black text-[#ccc] text-[12px] font-medium hover:text-white hover:border-[#555] transition-colors">
                  Sign up
                </button>
              </SignUpButton>
            </div>
          )}
        </div>
      </div>

      {/* Pane 2: Categories (Notes List) — hidden during welcome, community feed, and gift builder */}
      {!showWelcome && !showFeed && !showGift && (
        <div className="hidden md:flex w-[300px] shrink-0 bg-[#0a0a0a] border-r border-[#333] flex-col z-20">
          <div className="p-4 pl-5 border-b border-[#333] sticky top-0">
            <div className="text-[16px] font-medium text-white tracking-tight mb-4 flex items-center justify-between">
              {activeCity?.name ?? ''}
              <button onClick={() => setScreen("add")} className="text-[#888] hover:text-white transition-colors">
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M12 5v14M5 12h14" /></svg>
              </button>
            </div>
            <div className="relative">
              <svg className="absolute left-3 top-2 text-[#666]" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
              <input placeholder="Search pages..." className="w-full bg-black border border-[#333] rounded py-1 pl-9 pr-3 text-[13px] text-white outline-none focus:border-[#555] transition-colors" />
            </div>
          </div>
          <div className="flex-1 overflow-y-auto">
            {categories.map(cat => {
              const isActive = activeCategory?.id === cat.id;
              return (
                <div
                  key={cat.id}
                  onClick={() => setActiveCategory(cat)}
                  className={`flex items-start gap-3 p-4 border-b border-[#222] cursor-pointer transition-colors ${isActive ? 'bg-[#1a1a1a]' : 'hover:bg-[#111]'
                    }`}
                >
                  <div className="text-[16px] mt-0.5 grayscale">{cat.icon}</div>
                  <div className="flex-1">
                    <div className={`text-[14px] font-medium mb-0.5 ${isActive ? 'text-white' : 'text-[#aaa]'}`}>{cat.name}</div>
                    <div className="text-[12px] text-[#666] line-clamp-1">{cat.name} spots in {activeCity?.name}</div>
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* Pane 3: Content Area (Welcome / Spot List / Detail) */}
      <div className="flex flex-1 relative bg-black flex-col z-10 overflow-hidden w-full">

        {/* Mobile Header (Always visible on small screens) */}
        <div className="md:hidden flex flex-col border-b border-[#333] bg-[#0a0a0a] sticky top-0 z-20">
          <div className="flex items-center justify-between gap-2 px-3 pt-3 pb-2.5">
            {/* Left: Menu / Back + Title */}
            <div className="flex items-center gap-2.5 flex-1 min-w-0">
              {activeSpot ? (
                <button
                  onClick={() => setActiveSpot(null)}
                  className="shrink-0 text-[#aaa] hover:text-white flex items-center gap-1 text-[13px] font-medium py-1 pr-1"
                >
                  ← Back
                </button>
              ) : (
                <button
                  onClick={() => setMobileMenuOpen(true)}
                  aria-label="Open navigation menu"
                  className="shrink-0 text-[#aaa] hover:text-white p-1 -ml-1 rounded-md hover:bg-[#161616] transition-colors"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M3 12h18M3 6h18M3 18h18" />
                  </svg>
                </button>
              )}

              <div className="text-[15px] font-semibold text-white truncate min-w-0">
                {activeSpot
                  ? activeSpot.name
                  : showGift
                    ? "Mystery Gift"
                    : showFeed
                      ? "Community Feed"
                      : activeCity
                        ? activeCity.name
                        : "BackdoorCity"}
              </div>
            </div>

            {/* Right: Compact Action Cluster (never wraps or overlaps title) */}
            <div className="flex items-center gap-1.5 shrink-0">
              <ChristmasToggle variant="compact" />
              {!activeSpot && !showGift && (
                <button
                  onClick={goGift}
                  className="text-[12px] w-7 h-7 flex items-center justify-center rounded-md border border-[#333] bg-[#111] text-[#ccc] hover:text-white hover:border-[#555] transition-colors"
                  title="Gift a Mystery Day"
                  aria-label="Mystery Gift"
                >
                  🎁
                </button>
              )}
              {!activeSpot && !showFeed && (
                <button
                  onClick={goFeed}
                  className="text-[11px] font-medium px-2 py-1 rounded-md border border-[#333] bg-[#111] text-[#ccc] hover:text-white hover:border-[#555] transition-colors"
                >
                  Feed
                </button>
              )}
              {!activeSpot && (
                <button
                  onClick={() => setScreen("add")}
                  aria-label="Add a spot"
                  className="w-7 h-7 flex items-center justify-center rounded-md border border-[#333] bg-[#111] text-[#aaa] hover:text-white hover:border-[#555] transition-colors"
                >
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <path d="M12 5v14M5 12h14" />
                  </svg>
                </button>
              )}
              {authLoaded && (
                isSignedIn ? (
                  <div className="flex items-center pl-0.5">
                    <UserButton />
                  </div>
                ) : (
                  <SignInButton mode="modal">
                    <button className="text-[11px] px-2.5 py-1 rounded-md bg-white text-black font-semibold">
                      Sign in
                    </button>
                  </SignInButton>
                )
              )}
            </div>
          </div>
        </div>
        <div className={`relative z-10 flex-1 overflow-y-auto ${showFeed || showGift ? 'px-4 sm:px-6 md:px-10 py-6 md:py-12' : 'px-6 md:px-16 py-8 md:py-20'}`}>
          <div className={`${showFeed || showGift ? 'max-w-[1120px]' : 'max-w-[720px]'} mx-auto`}>
            {showGift ? (
              <MysteryGiftBuilder
                cities={cities}
                initialCityId={activeCity?.id}
              />
            ) : showFeed ? (
              <CommunityFeedScreen
                cities={cities}
                categories={categories}
                localVotes={localVotes}
                votedSpotIds={votedSpotIds}
                voteLoading={voteLoading}
                localReviews={localReviews}
                refreshTrigger={refreshTrigger}
                onUpvote={handleUpvote}
                onDownvote={handleDownvote}
                onReviewAdded={handleReviewAddedFromFeed}
                onOpenSpot={handleOpenSpotFromFeed}
                onSpotDeleted={handleSpotDeletedFromFeed}
                onAddSpot={() => setScreen("add")}
              />
            ) : showWelcome && !activeCity ? (
              <div className="animate-in fade-in duration-500">
                {/* Hero */}
                <div className="mb-14">
                  <div className="flex flex-wrap items-center gap-2.5 mb-4">
                    <div className="text-[11px] font-semibold tracking-[0.25em] text-[#555] uppercase">backdoorcity</div>
                    {christmasEnabled && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[#0a0a0a] border border-[#2a2a2a] text-[10px] font-medium tracking-wider uppercase text-[#ccc]">
                        <FestiveDots />
                        <span>holiday look</span>
                      </span>
                    )}
                  </div>
                  <h1 className="text-[48px] font-bold text-white tracking-tight leading-[1.1] mb-5">
                    India's underground<br />city guide.
                  </h1>
                  <p className="text-[16px] text-[#666] leading-relaxed max-w-[480px]">
                    A community-built wiki of the best spots across Indian cities — cafés, street food, hidden gems, viewpoints, and more. No ads. No sponsored posts. Just real recommendations.
                  </p>

                  <div className="mt-8 flex flex-wrap gap-3">
                    <button
                      onClick={goFeed}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-black text-[14px] font-semibold hover:bg-[#eaeaea] transition-colors w-fit"
                    >
                      <span>✦</span>
                      <span>Community Feed</span>
                      <span>→</span>
                    </button>

                    <button
                      onClick={goGift}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] bg-[#0a0a0a] text-[14px] font-semibold text-white hover:border-red-500/50 hover:bg-[#141414] transition-colors w-fit"
                    >
                      <span>🎁</span>
                      <span>Gift a Mystery Day</span>
                      <FestiveDots />
                    </button>

                    <button
                      onClick={() => setSantaOpen(true)}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] bg-[#0a0a0a] text-[14px] font-semibold text-white hover:border-green-500/50 hover:bg-[#141414] transition-colors w-fit"
                    >
                      <span>🎅</span>
                      <span>Ask AI Santa</span>
                    </button>

                    {authLoaded && !isSignedIn && (
                      <>
                        <SignInButton mode="modal">
                          <button className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] bg-[#0a0a0a] text-[14px] font-medium text-white hover:border-white/50 hover:bg-white/10 transition-colors w-fit">
                            Sign in
                          </button>
                        </SignInButton>
                        <SignUpButton mode="modal">
                          <button className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] text-[14px] font-medium text-[#aaa] hover:text-white hover:border-[#666] transition-colors w-fit">
                            Sign up
                          </button>
                        </SignUpButton>
                      </>
                    )}

                    {/* Twitter/X Share */}
                    <button
                      onClick={() => {
                        const text = "Discover India's underground city guide. Skip the tourist traps and find real recommendations curated by locals. 🇮🇳✨";
                        const url = window.location.origin;
                        window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, '_blank');
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] text-[14px] font-medium text-white hover:border-white/50 hover:bg-white/10 transition-colors w-fit"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" /></svg>
                      X
                    </button>

                    {/* WhatsApp Share */}
                    <button
                      onClick={() => {
                        const text = "Check out BackdoorCity - India's underground city guide:";
                        const url = window.location.origin;
                        window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`, '_blank');
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] text-[14px] font-medium text-green-400 hover:border-green-400/50 hover:bg-green-400/10 transition-colors w-fit"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.888-.788-1.489-1.761-1.663-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
                      WhatsApp
                    </button>

                    {/* Generic / IG Share */}
                    <button
                      onClick={() => {
                        if (navigator.share) {
                          navigator.share({
                            title: "BackdoorCity",
                            text: "Check out BackdoorCity - India's underground city guide.",
                            url: window.location.origin,
                          }).catch(console.error);
                        } else {
                          navigator.clipboard.writeText(window.location.origin);
                          alert("Link copied to clipboard!");
                        }
                      }}
                      className="flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#333] text-[14px] font-medium text-pink-400 hover:border-pink-400/50 hover:bg-pink-400/10 transition-colors w-fit"
                    >
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                      Share / Story
                    </button>
                  </div>
                </div>

                {/* How to navigate */}
                <div className="mb-12 border-t border-[#222] pt-10">
                  <div className="text-[11px] font-semibold tracking-[0.2em] text-[#555] uppercase mb-6">How it works</div>
                  <div className="space-y-5">
                    {[
                      { step: '01', label: 'Pick a city', desc: 'Choose a city from the left sidebar. Cities with the most spots are at the top.', xmasColor: 'text-green-400/90' },
                      { step: '02', label: 'Browse categories', desc: 'Select a category — Food, Cafés, Hidden Gems, Nightlife, and more.', xmasColor: 'text-red-400/90' },
                      { step: '03', label: 'Open a spot', desc: 'Click any spot to read the full description, location, price range, and community reviews.', xmasColor: 'text-white/90' },
                    ].map(({ step, label, desc, xmasColor }) => (
                      <div key={step} className="flex gap-5 items-start">
                        <div className={`text-[12px] font-mono w-6 shrink-0 mt-0.5 ${christmasEnabled ? xmasColor : 'text-[#444]'}`}>{step}</div>
                        <div>
                          <div className="text-[15px] font-semibold text-white mb-1">{label}</div>
                          <div className="text-[13px] text-[#666] leading-relaxed">{desc}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* What you can do */}
                <div className="mb-12 border-t border-[#222] pt-10">
                  <div className="text-[11px] font-semibold tracking-[0.2em] text-[#555] uppercase mb-6">What you can do</div>
                  <div className="grid grid-cols-2 gap-4">
                    {[
                      { icon: '＋', label: 'Add a spot', desc: 'Know a great place? Hit the + button on any city and submit it. Your email stays private.', xmasColor: 'text-red-400' },
                      { icon: '▲', label: 'Upvote', desc: 'Vouch for a spot you love. High-vote spots rise to the top of their category.', xmasColor: 'text-green-400' },
                      { icon: '▼', label: 'Remove vote', desc: 'Changed your mind? You can undo your upvote anytime.', xmasColor: 'text-white' },
                      { icon: '✎', label: 'Leave a review', desc: 'Add a personal note or tip to any spot. Use your @handle or stay anonymous.', xmasColor: 'text-red-400' },
                    ].map(({ icon, label, desc, xmasColor }) => (
                      <div key={label} className="bg-[#0a0a0a] border border-[#222] rounded-md p-5 hover:border-[#333] transition-colors">
                        <div className={`text-[18px] mb-3 ${christmasEnabled ? xmasColor : 'text-[#555]'}`}>{icon}</div>
                        <div className="text-[14px] font-semibold text-white mb-1.5">{label}</div>
                        <div className="text-[12px] text-[#666] leading-relaxed">{desc}</div>
                      </div>
                    ))}
                  </div>
                </div>

                {/* CTA */}
                <div className="border-t border-[#222] pt-8 flex flex-wrap items-center justify-between gap-4">
                  <div className="text-[13px] text-[#555]">← Pick a city from the sidebar to get started</div>
                  <div className="flex flex-wrap items-center gap-4">
                    <button
                      onClick={() => setMessageModalOpen(true)}
                      className="text-[13px] text-[#888] hover:text-white transition-colors"
                    >
                      ✉ Send us a message
                    </button>
                    <button
                      onClick={goFeed}
                      className="text-[13px] text-white hover:underline underline-offset-4 decoration-[#555]"
                    >
                      Browse Community Feed →
                    </button>
                  </div>
                </div>
              </div>
            ) : !activeSpot ? (
              <div className="animate-in fade-in duration-300">
                {/* Mobile Categories (Scrollable with content) */}
                <div className="md:hidden flex flex-wrap gap-2 mb-8">
                  {categories.map(cat => {
                    const isActive = activeCategory?.id === cat.id;
                    return (
                      <button
                        key={cat.id}
                        onClick={() => setActiveCategory(cat)}
                        className={`whitespace-nowrap px-3 py-1.5 rounded-full text-[13px] transition-colors border flex items-center gap-1.5 ${isActive ? 'bg-white text-black border-white font-medium' : 'bg-[#111] text-[#888] border-[#333]'
                          }`}
                      >
                        <span className={isActive ? '' : 'grayscale'}>{cat.icon}</span> {cat.name}
                      </button>
                    )
                  })}
                </div>

                <div className="mb-12 border-b border-[#333] pb-8">
                  <div className="text-[40px] font-bold text-white tracking-tight mb-2 flex items-center gap-3">
                    <span className="grayscale">{activeCategory?.icon}</span>
                    {activeCategory?.name}
                  </div>
                  <div className="text-[15px] text-[#888] font-medium">A curated guide for {activeCity?.name}</div>
                </div>

                {loadingSpots ? (
                  <div className="text-[#666] text-[14px]">Loading pages...</div>
                ) : (
                  <div className="space-y-2">
                    {spots.map((spot, i) => (
                      <div
                        key={spot.id}
                        onClick={() => setActiveSpot(spot)}
                        className="group flex items-center justify-between py-4 px-3 -mx-3 rounded-md hover:bg-[#111] cursor-pointer transition-colors border border-transparent hover:border-[#333]"
                      >
                        <div className="flex items-center gap-4">
                          <div className="text-[14px] text-[#555] font-mono">{i + 1}</div>
                          <div className="flex flex-col">
                            <span className="text-[15px] font-medium text-white group-hover:underline underline-offset-4 decoration-[#555]">{spot.name}</span>
                            <div className="flex items-center gap-2 mt-0.5">
                              <span className="text-[13px] text-[#888]">{spot.area}</span>
                              {spot.submitterHandle && (
                                <span className="text-[11px] text-[#555]">· {spot.submitterHandle.startsWith('@') ? spot.submitterHandle : `@${spot.submitterHandle}`}</span>
                              )}
                            </div>
                          </div>
                        </div>
                        <div className="text-[13px] text-[#555] opacity-100 md:opacity-0 md:group-hover:opacity-100 transition-opacity">
                          Open ↗
                        </div>
                      </div>
                    ))}
                    {spots.length === 0 && (
                      <div className="text-[#666] text-[14px]">No pages found for this category.</div>
                    )}
                  </div>
                )}
              </div>
            ) : (
              // Spot Detail View Inline
              <div className="animate-in fade-in duration-300">
                {/* Breadcrumb + Edit/Delete toggles */}
                <div className="mb-8 text-[13px] font-medium text-[#666] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="cursor-pointer hover:text-white transition-colors" onClick={() => { setActiveSpot(null); setEditOpen(false); setEditSuccess(''); setDeleteSuccess(''); setConfirmDelete(false); setDeleteError(''); setAuthPromptAction(null); }}>
                      {activeCategory?.name}
                    </span>
                    <span>/</span>
                    <span className="text-white">{activeSpot.name}</span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        if (!authLoaded || !isSignedIn) {
                          setEditOpen(false);
                          setConfirmDelete(false);
                          setAuthPromptAction(prev => prev === 'edit' ? null : 'edit');
                          return;
                        }
                        if (!editOpen) {
                          setEditFields({
                            name: activeSpot.name || '',
                            area: activeSpot.area || '',
                            description: activeSpot.description || activeSpot.desc || '',
                            time: activeSpot.time || '',
                            price: activeSpot.price || '',
                            locationUrl: activeSpot.locationUrl || '',
                          });
                          const currentCats: string[] = Array.isArray(activeSpot.categories) && activeSpot.categories.length > 0
                            ? activeSpot.categories.map((c: any) => c.id)
                            : activeSpot.categoryId
                              ? [activeSpot.categoryId]
                              : [];
                          setEditCategoryIds(currentCats);
                          setEditEmail('');
                          setEditReason('');
                          setEditError('');
                          setEditSuccess('');
                        }
                        setAuthPromptAction(null);
                        setConfirmDelete(false);
                        setDeleteError('');
                        setDeleteSuccess('');
                        setEditOpen(o => !o);
                      }}
                      className={`text-[13px] font-medium px-3 py-1 rounded border transition-colors ${editOpen
                        ? 'bg-white text-black border-white'
                        : 'bg-transparent text-[#888] border-[#333] hover:text-white hover:border-[#666]'
                        }`}
                    >
                      {editOpen ? 'Cancel' : 'Edit'}
                    </button>

                    {!confirmDelete ? (
                      <button
                        onClick={() => {
                          if (!authLoaded || !isSignedIn) {
                            setEditOpen(false);
                            setConfirmDelete(false);
                            setAuthPromptAction(prev => prev === 'delete' ? null : 'delete');
                            return;
                          }
                          setAuthPromptAction(null);
                          setEditOpen(false);
                          setDeleteError('');
                          setDeleteSuccess('');
                          setConfirmDelete(true);
                        }}
                        className="text-[13px] font-medium px-3 py-1 rounded border border-[#333] text-[#888] hover:text-red-400 hover:border-red-400/50 transition-colors"
                      >
                        Request Delete
                      </button>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <input
                          value={deleteReason}
                          onChange={(e) => setDeleteReason(e.target.value)}
                          placeholder="Reason (optional)"
                          className="bg-black border border-[#333] rounded px-2.5 py-1 text-[12px] text-white outline-none focus:border-[#555] w-[150px]"
                        />
                        <button
                          onClick={() => handleDeleteSpot(activeSpot.id)}
                          disabled={deleteLoading}
                          className="text-[12px] font-semibold px-3 py-1 rounded bg-red-500/20 text-red-300 border border-red-500/40 hover:bg-red-500/30 transition-colors disabled:opacity-50"
                        >
                          {deleteLoading ? 'Sending…' : 'Send delete request'}
                        </button>
                        <button
                          onClick={() => { setConfirmDelete(false); setDeleteReason(''); setDeleteError(''); }}
                          disabled={deleteLoading}
                          className="text-[12px] px-2.5 py-1 rounded border border-[#333] text-[#888] hover:text-white transition-colors"
                        >
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {authPromptAction && !isSignedIn && (
                  <div className="mb-6 bg-[#0a0a0a] border border-[#333] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-[13px] text-[#ccc]">
                      Sign in or create an account to {authPromptAction === 'delete' ? 'delete' : 'edit'} this spot.
                    </div>
                    <div className="flex items-center gap-2">
                      <SignInButton mode="modal">
                        <button className="px-3.5 py-1.5 rounded bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors">
                          Sign in
                        </button>
                      </SignInButton>
                      <SignUpButton mode="modal">
                        <button className="px-3.5 py-1.5 rounded border border-[#333] text-[#ccc] text-[12px] font-medium hover:text-white hover:border-[#666] transition-colors">
                          Sign up
                        </button>
                      </SignUpButton>
                      <button
                        onClick={() => setAuthPromptAction(null)}
                        className="px-2 py-1 text-[12px] text-[#666] hover:text-white transition-colors"
                      >
                        ✕
                      </button>
                    </div>
                  </div>
                )}

                {deleteError && (
                  <div className="mb-6 text-[13px] text-red-400 border border-red-400/30 bg-red-400/5 rounded px-4 py-2">
                    {deleteError}
                  </div>
                )}

                {deleteSuccess && (
                  <div className="mb-6 text-[13px] text-green-400 border border-green-400/30 bg-green-400/5 rounded px-4 py-2">
                    ✓ {deleteSuccess}
                  </div>
                )}

                {/* Inline Edit Form */}
                {editOpen && (
                  <div className="mb-10 bg-[#0a0a0a] border border-[#333] rounded-md p-6">
                    <div className="text-[12px] font-semibold text-[#666] uppercase tracking-[0.2em] mb-5">Edit Spot</div>
                    <div className="space-y-4">
                      {([
                        { key: 'name', label: 'Name', placeholder: 'Spot name' },
                        { key: 'area', label: 'Area', placeholder: 'Neighbourhood / area' },
                        { key: 'description', label: 'Description', placeholder: 'What makes it worth going?', multi: true },
                        { key: 'time', label: 'Best time', placeholder: 'e.g. 11am – 8pm' },
                        { key: 'price', label: 'Spend', placeholder: 'e.g. ₹ under 200' },
                        { key: 'locationUrl', label: 'Map link', placeholder: 'Google Maps URL' },
                      ] as { key: string; label: string; placeholder: string; multi?: boolean }[]).map(({ key, label, placeholder, multi }) => (
                        <div key={key} className="flex gap-4 items-start">
                          <label className="text-[13px] text-[#666] w-[110px] pt-1.5 shrink-0">{label}</label>
                          {multi ? (
                            <textarea
                              value={editFields[key] || ''}
                              onChange={e => setEditFields(prev => ({ ...prev, [key]: e.target.value }))}
                              placeholder={placeholder}
                              className="flex-1 bg-black border border-[#333] rounded px-3 py-2 text-[13px] text-white outline-none focus:border-[#666] resize-none min-h-[72px] transition-colors"
                            />
                          ) : (
                            <input
                              value={editFields[key] || ''}
                              onChange={e => setEditFields(prev => ({ ...prev, [key]: e.target.value }))}
                              placeholder={placeholder}
                              className="flex-1 bg-black border border-[#333] rounded px-3 py-2 text-[13px] text-white outline-none focus:border-[#666] transition-colors"
                            />
                          )}
                        </div>
                      ))}

                      <div className="flex gap-4 items-start">
                        <label className="text-[13px] text-[#666] w-[110px] pt-1.5 shrink-0">Experiences</label>
                        <div className="flex-1 flex flex-wrap gap-2">
                          {categories.map(cat => {
                            const selected = editCategoryIds.includes(cat.id);
                            return (
                              <button
                                type="button"
                                key={cat.id}
                                onClick={() =>
                                  setEditCategoryIds(prev =>
                                    prev.includes(cat.id) ? prev.filter(id => id !== cat.id) : [...prev, cat.id]
                                  )
                                }
                                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded border text-[12px] transition-colors ${
                                  selected
                                    ? 'bg-white text-black border-white font-medium'
                                    : 'bg-black text-[#aaa] border-[#333] hover:border-[#666] hover:text-white'
                                }`}
                              >
                                <span className={selected ? '' : 'grayscale'}>{cat.icon}</span>
                                <span>{cat.name}</span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {/* Email field commented out
                      <div className="border-t border-[#333] pt-4 flex gap-4 items-start">
                        <label className="text-[13px] text-[#666] w-[110px] pt-1.5 shrink-0">Your email</label>
                        <input
                          value={editEmail}
                          onChange={e => setEditEmail(e.target.value)}
                          type="email"
                          placeholder="your@email.com (required)"
                          className="flex-1 bg-black border border-[#333] rounded px-3 py-2 text-[13px] text-white outline-none focus:border-[#666] transition-colors"
                        />
                      </div>
                      */}

                      <div className="flex gap-4 items-start">
                        <label className="text-[13px] text-[#666] w-[110px] pt-1.5 shrink-0">Note for admin</label>
                        <input
                          value={editReason}
                          onChange={e => setEditReason(e.target.value)}
                          placeholder="Why should this be updated? (optional)"
                          className="flex-1 bg-black border border-[#333] rounded px-3 py-2 text-[13px] text-white outline-none focus:border-[#666] transition-colors"
                        />
                      </div>

                      {editError && <div className="text-[12px] text-red-400">{editError}</div>}

                      <div className="flex justify-end">
                        <button
                          onClick={handleEditSubmit}
                          disabled={editLoading}
                          className="px-5 py-2 bg-white text-black text-[13px] font-bold rounded hover:bg-[#eee] transition-colors disabled:opacity-50"
                        >
                          {editLoading ? 'Submitting…' : 'Submit edit request'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {editSuccess && (
                  <div className="mb-6 text-[13px] text-green-400 border border-green-400/30 bg-green-400/5 rounded px-4 py-2">
                    ✓ {editSuccess}
                  </div>
                )}

                <div className="mb-8 rounded-md overflow-hidden border border-[#333] h-[200px] md:h-[280px] w-full relative bg-[#0a0a0a]">
                  <iframe
                    width="100%"
                    height="100%"
                    frameBorder="0"
                    style={{ border: 0, filter: 'invert(90%) hue-rotate(180deg)' }}
                    src={`https://maps.google.com/maps?q=${encodeURIComponent((activeSpot.name + " " + (activeSpot.area || "") + " " + (activeCity?.name || "")).trim())}&t=&z=15&ie=UTF8&iwloc=&output=embed`}
                    allowFullScreen
                    loading="lazy"
                  ></iframe>
                </div>

                <div className="mb-10">
                  <h1 className="text-[40px] font-bold text-white tracking-tight leading-[1.2] mb-4">{activeSpot.name}</h1>

                  {(() => {
                    const rawSpotCategories: any[] =
                      Array.isArray(activeSpot.categories) && activeSpot.categories.length > 0
                        ? activeSpot.categories
                        : activeSpot.category
                          ? [activeSpot.category]
                          : activeCategory
                            ? [activeCategory]
                            : [];
                    const spotCategories = filterVisibleCategories(rawSpotCategories);
                    if (spotCategories.length === 0) return null;
                    return (
                      <div className="flex flex-wrap items-center gap-2 mb-6">
                        {spotCategories.map((cat: any) => {
                          const mappedCat = categories.find(c => c.id === cat.id) || cat;
                          const isCurrent = activeCategory?.id === cat.id;
                          return (
                            <button
                              key={cat.id}
                              onClick={() => {
                                setActiveCategory(mappedCat);
                                setActiveSpot(activeSpot);
                              }}
                              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[12px] border transition-colors ${
                                isCurrent
                                  ? 'bg-[#1a1a1a] text-white border-[#555]'
                                  : 'bg-[#0a0a0a] text-[#888] border-[#2a2a2a] hover:text-white hover:border-[#444]'
                              }`}
                            >
                              <span className="grayscale">{mappedCat.icon}</span>
                              <span>{mappedCat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center gap-4 py-4 border-y border-[#333]">
                    <div className="flex flex-col">
                      <span className="text-[12px] text-[#666] uppercase tracking-wider mb-1">Area</span>
                      <span className="text-[14px] font-medium text-white">{activeSpot.area}</span>
                    </div>
                    <div className="w-[1px] h-8 bg-[#333]"></div>
                    <div className="flex flex-col">
                      <span className="text-[12px] text-[#666] uppercase tracking-wider mb-1">Time</span>
                      <span className="text-[14px] font-medium text-white">{activeSpot.time || "Anytime"}</span>
                    </div>
                    <div className="w-[1px] h-8 bg-[#333]"></div>
                    <div className="flex flex-col">
                      <span className="text-[12px] text-[#666] uppercase tracking-wider mb-1">Spend</span>
                      <span className="text-[14px] font-medium text-white">{activeSpot.price || "Variable"}</span>
                    </div>
                    {activeSpot.locationUrl && (
                      <>
                        <div className="w-[1px] h-8 bg-[#333]"></div>
                        <div className="flex flex-col">
                          <span className="text-[12px] text-[#666] uppercase tracking-wider mb-1">Map</span>
                          <a href={activeSpot.locationUrl} target="_blank" className="text-[14px] font-medium text-white underline underline-offset-2 decoration-[#666] hover:decoration-white transition-colors">
                            View Location ↗
                          </a>
                        </div>
                      </>
                    )}
                    {activeSpot.submitterHandle && (
                      <>
                        <div className="w-[1px] h-8 bg-[#333]"></div>
                        <div className="flex flex-col">
                          <span className="text-[12px] text-[#666] uppercase tracking-wider mb-1">Added by</span>
                          <span className="text-[14px] font-medium text-white">
                            {activeSpot.submitterHandle.startsWith('@') ? activeSpot.submitterHandle : `@${activeSpot.submitterHandle}`}
                          </span>
                        </div>
                      </>
                    )}
                  </div>
                </div>

                <div className="text-[16px] text-[#ddd] leading-relaxed mb-12">
                  {activeSpot.description || activeSpot.desc}
                </div>

                <div className="flex flex-wrap items-center gap-2 mb-12">
                  {/* Upvote */}
                  <button
                    onClick={() => handleUpvote(activeSpot.id, activeSpot.votes || 0)}
                    disabled={voteLoading[activeSpot.id] || votedSpotIds.has(activeSpot.id)}
                    title="Upvote"
                    className={`flex items-center gap-2 px-4 py-2 rounded-md border text-[14px] font-medium transition-colors disabled:opacity-40 ${votedSpotIds.has(activeSpot.id)
                      ? 'bg-white text-black border-white cursor-default'
                      : 'bg-transparent text-white border-[#333] hover:border-[#666]'
                      }`}
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 2L22 20H2L12 2Z" /></svg>
                    {voteLoading[activeSpot.id] ? '…' : (localVotes[activeSpot.id] ?? (activeSpot.votes || 0))}
                  </button>

                  {/* Downvote — only active when user has already upvoted */}
                  <button
                    onClick={() => handleDownvote(activeSpot.id, activeSpot.votes || 0)}
                    disabled={voteLoading[activeSpot.id] || !votedSpotIds.has(activeSpot.id)}
                    title="Remove upvote"
                    className="flex items-center gap-2 px-4 py-2 rounded-md border text-[14px] font-medium transition-colors border-[#333] text-[#666] hover:border-[#666] hover:text-white disabled:opacity-30 disabled:cursor-not-allowed"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M12 22L2 4H22L12 22Z" /></svg>
                  </button>

                  <div className="w-[1px] h-6 bg-[#333] mx-2 hidden sm:block"></div>

                  {/* Share buttons */}
                  <button
                    onClick={() => {
                      const url = window.location.href;
                      const text = `Check out ${activeSpot.name} on BackdoorCity:`;
                      window.open(`https://wa.me/?text=${encodeURIComponent(text + ' ' + url)}`, '_blank');
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-md border border-[#333] text-[14px] font-medium text-green-400 hover:border-green-400/50 hover:bg-green-400/10 transition-colors"
                  >
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="currentColor"><path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.888-.788-1.489-1.761-1.663-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" /></svg>
                    <span className="hidden sm:inline">WhatsApp</span>
                  </button>
                  <button
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: activeSpot.name,
                          text: `Check out ${activeSpot.name} on BackdoorCity`,
                          url: window.location.href,
                        }).catch(console.error);
                      } else {
                        navigator.clipboard.writeText(window.location.href);
                        alert("Link copied to clipboard!");
                      }
                    }}
                    className="flex items-center gap-2 px-4 py-2 rounded-md border border-[#333] text-[14px] font-medium transition-colors sm:text-pink-400 text-white sm:hover:border-pink-400/50 hover:border-[#666] sm:hover:bg-pink-400/10 hover:bg-[#111]"
                  >
                    <svg className="hidden sm:block" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="2" y="2" width="20" height="20" rx="5" ry="5" /><path d="M16 11.37A4 4 0 1112.63 8 4 4 0 0116 11.37z" /><line x1="17.5" y1="6.5" x2="17.51" y2="6.5" /></svg>
                    <svg className="sm:hidden" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" /><polyline points="16 6 12 2 8 6" /><line x1="12" y1="2" x2="12" y2="15" /></svg>
                    <span className="hidden sm:inline">IG Story / Share</span>
                    <span className="sm:hidden">Share</span>
                  </button>
                </div>

                <div className="border-t border-[#333] pt-12">
                  <h3 className="text-[18px] font-bold text-white mb-6">Reviews & Notes</h3>

                  <div className="space-y-6 mb-10">
                    {(() => {
                      const rawRevs = [...(localReviews[activeSpot.id] || []), ...(activeSpot.reviews || [])];
                      const seen = new Set<string>();
                      const spotRevs = rawRevs.filter((r: any) => {
                        const key = r.id || `${r.submitterHandle}-${r.text || r.t}-${r.createdAt}`;
                        if (seen.has(key)) return false;
                        seen.add(key);
                        return true;
                      });
                      if (spotRevs.length === 0) {
                        return <div className="text-[#666] text-[14px] italic">No reviews yet. Be the first to add a note.</div>;
                      }
                      return spotRevs.map((r: any, i: number) => (
                        <div key={i} className="flex gap-4">
                          <div className="w-8 h-8 rounded bg-[#111] border border-[#333] flex items-center justify-center text-[12px] font-bold text-[#888]">
                            {(r.submitterHandle || r.h || "@").charAt(0).toUpperCase()}
                          </div>
                          <div className="flex-1">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-[14px] font-bold text-white">{r.submitterHandle || r.h}</span>
                              <span className="text-[12px] text-[#666]">{r.createdAt ? new Date(r.createdAt).toLocaleDateString() : ''}</span>
                            </div>
                            <p className="text-[14px] text-[#aaa] leading-relaxed">{r.text || r.t}</p>
                          </div>
                        </div>
                      ));
                    })()}
                  </div>

                  <div className="bg-[#0a0a0a] border border-[#333] rounded-md p-4">
                    <textarea
                      value={newReview}
                      onChange={(e) => setNewReview(e.target.value)}
                      placeholder="Add a note or review..."
                      className="w-full bg-transparent text-[14px] text-white outline-none resize-none min-h-[80px] placeholder-[#666]"
                    />
                    <div className="border-t border-[#333] pt-3 mt-2 flex flex-col gap-2">
                      <div className="flex items-center gap-2">
                        {/* Email input commented out
                        <input
                          value={reviewEmail}
                          onChange={(e) => setReviewEmail(e.target.value)}
                          placeholder="your@email.com (required)"
                          type="email"
                          className="bg-transparent text-[13px] text-white outline-none placeholder-[#666] flex-1 border-b border-[#333] pb-1 focus:border-[#666] transition-colors"
                        />
                        */}
                        <input
                          value={handle}
                          onChange={(e) => setHandle(e.target.value)}
                          placeholder="@handle (optional)"
                          className="bg-transparent text-[13px] text-white outline-none placeholder-[#666] flex-1 border-b border-[#333] pb-1 focus:border-[#666] transition-colors"
                        />
                      </div>
                      {reviewError && (
                        <div className="text-[12px] text-red-400">{reviewError}</div>
                      )}
                      <div className="flex justify-end">
                        <button
                          onClick={() => handlePostReview(activeSpot.id)}
                          disabled={reviewLoading}
                          className="px-4 py-1.5 bg-white text-black text-[13px] font-bold rounded hover:bg-[#eee] transition-colors disabled:opacity-50"
                        >
                          {reviewLoading ? 'Submitting...' : 'Submit'}
                        </button>
                      </div>
                    </div>
                  </div>
                </div>

              </div>
            )}
          </div>
        </div>
      </div>

      <AiSantaWidget
        open={santaOpen}
        onOpenChange={setSantaOpen}
        cities={cities}
        activeCityId={activeCity?.id}
        onSelectSpot={handleOpenSpotFromSanta}
      />

      <MessageModal
        open={messageModalOpen}
        onClose={() => setMessageModalOpen(false)}
      />
    </div>
  );
}
