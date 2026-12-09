"use client";

import { useState, useEffect } from "react";
import { SignInButton, SignUpButton, UserButton, useAuth, useUser } from "@clerk/nextjs";
import { PageLayout, PageHeader, Breadcrumb } from "@/components/ui/Shared";
import { ChristmasToggle } from "@/components/ui/ChristmasTheme";
import { API_URL } from "@/lib/api";
import { filterVisibleCategories } from "@/lib/categories";

interface CityOption {
  id: string;
  name: string;
}

interface CategoryOption {
  id: string;
  name: string;
  icon: string;
}

interface Props {
  onBack: () => void;
  onSpotAdded?: () => void;
}

export default function AddSpotScreen({ onBack, onSpotAdded }: Props) {
  const { isLoaded, isSignedIn, user } = useUser();
  const { getToken } = useAuth();

  const [step, setStep] = useState<1 | 2>(1);
  const [handle, setHandle] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");

  // Spot form state
  const [name, setName] = useState("");
  const [area, setArea] = useState("");
  const [cityId, setCityId] = useState("");
  const [categoryIds, setCategoryIds] = useState<string[]>([]);
  const [link, setLink] = useState("");
  const [desc, setDesc] = useState("");
  const [time, setTime] = useState("");
  const [price, setPrice] = useState("₹ under 200");

  // Data for selects
  const [cities, setCities] = useState<CityOption[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);

  useEffect(() => {
    // Fetch cities
    fetch(`${API_URL}/api/cities`)
      .then(res => res.json())
      .then((data: CityOption[]) => {
        setCities(data);
        if (data.length) setCityId(data[0].id);
      })
      .catch(console.error);

    // Fetch categories
    fetch(`${API_URL}/api/categories`)
      .then(res => res.json())
      .then((data: CategoryOption[]) => {
        const mapped = filterVisibleCategories(data);
        setCategories(mapped);
        if (mapped.length) setCategoryIds([mapped[0].id]);
      })
      .catch(console.error);
  }, []);

  const toggleCategory = (id: string) => {
    setCategoryIds(prev =>
      prev.includes(id) ? prev.filter(c => c !== id) : [...prev, id]
    );
  };

  const submitSpot = async () => {
    if (!isSignedIn) {
      return setSubmitError("Please sign in before adding a spot.");
    }
    if (!name || !area || !desc || !link || !cityId || categoryIds.length === 0) {
      return setSubmitError("Please fill all required fields and pick at least one experience.");
    }

    setSubmitError("");
    setSubmitting(true);

    try {
      const token = await getToken();
      if (!token) {
        setSubmitError("Authentication session expired. Please sign in again.");
        return;
      }

      const clerkEmail = user?.primaryEmailAddress?.emailAddress || "";
      const fallbackHandle = user?.username || "";
      const rawHandle = handle.trim() || fallbackHandle;

      const res = await fetch(`${API_URL}/api/spots`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`,
        },
        body: JSON.stringify({
          name, area, locationUrl: link, cityId,
          categoryId: categoryIds[0],
          categoryIds,
          time, price, description: desc,
          submitterEmail: clerkEmail,
          submitterHandle: rawHandle ? (rawHandle.startsWith('@') ? rawHandle : `@${rawHandle}`) : "anonymous"
        })
      });
      if (res.ok) {
        alert("Spot added successfully!");
        onSpotAdded?.();
        onBack();
      } else {
        const err = await res.json().catch(() => ({}));
        setSubmitError(err?.error || "Failed to submit spot.");
      }
    } catch (err) {
      console.error(err);
      setSubmitError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (!isLoaded) {
    return (
      <PageLayout>
        <div className="flex items-start justify-between gap-4">
          <Breadcrumb items={[{ label: "← back", onClick: onBack }]} />
          <ChristmasToggle variant="compact" />
        </div>
        <div className="py-12 text-[14px] text-[#888]">Checking sign-in status...</div>
      </PageLayout>
    );
  }

  if (!isSignedIn) {
    return (
      <PageLayout>
        <div className="flex items-start justify-between gap-4">
          <Breadcrumb items={[{ label: "← back", onClick: onBack }]} />
          <ChristmasToggle variant="compact" />
        </div>
        <PageHeader
          icon="🔒"
          title="Sign in to add a spot"
          sub="You need an account to submit new places to BackdoorCity."
        />

        <div className="p-6 rounded-[12px] border border-[#333] bg-[#0a0a0a] space-y-5">
          <p className="text-[14px] text-[#aaa] leading-relaxed">
            Browsing, upvoting, and reading notes is open to everyone. Sign in or create an account to contribute new spots.
          </p>

          <div className="flex flex-wrap items-center gap-3">
            <SignInButton mode="modal">
              <button className="px-5 py-2.5 rounded-[8px] bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors">
                Sign in
              </button>
            </SignInButton>
            <SignUpButton mode="modal">
              <button className="px-5 py-2.5 rounded-[8px] border border-[#333] bg-black text-white text-[13px] font-medium hover:border-[#666] transition-colors">
                Create account
              </button>
            </SignUpButton>
          </div>
        </div>
      </PageLayout>
    );
  }

  return (
    <PageLayout>
      <div className="flex items-start justify-between gap-4">
        <Breadcrumb items={[
          { label: "← back", onClick: step === 1 ? onBack : () => setStep(1) }
        ]} />
        <ChristmasToggle variant="compact" />
      </div>
      {step === 1 && (
        <>
          <PageHeader icon="✏️" title="Add a spot" sub="Who's adding this?" />

          <div className="flex items-center justify-between gap-2 p-3 rounded-[8px] border border-[#333] bg-[#0a0a0a] text-[13px] text-[#aaa] mb-4">
            <div className="flex items-center gap-2.5 min-w-0">
              <UserButton />
              <div className="truncate">
                <div className="text-white font-medium truncate">
                  {user?.fullName || user?.username || user?.primaryEmailAddress?.emailAddress}
                </div>
                <div className="text-[11px] text-[#666] truncate">
                  {user?.primaryEmailAddress?.emailAddress}
                </div>
              </div>
            </div>
            <span className="text-[11px] px-2 py-0.5 rounded bg-[#161616] border border-[#2a2a2a] text-[#888] shrink-0">
              Verified
            </span>
          </div>

          <div className="p-4 rounded-[10px] border border-[#333] mb-3">
            <div className="flex items-center gap-2.5 mb-1">
              <span className="text-[16px] w-[20px] text-center font-bold">@</span>
              <span className="text-[14px] font-medium text-white">Social handle (Optional)</span>
            </div>
            <div className="text-[13px] text-[#666] pl-[30px] leading-relaxed mb-3">
              Get credit. Add your IG or X handle.
            </div>
            <div className="pl-[30px]">
              <input
                placeholder={user?.username ? `@${user.username}` : "@yourhandle"}
                value={handle}
                onChange={e => setHandle(e.target.value)}
                className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black text-white outline-none focus:border-[#666] font-sans"
              />
            </div>
          </div>

          <button
            onClick={() => setStep(2)}
            className="w-full mt-4 text-[13px] px-3.5 py-2 rounded-[6px] bg-white text-black font-medium font-sans transition-opacity"
          >
            Continue Form →
          </button>
        </>
      )}

      {step === 2 && (
        <>
          <PageHeader icon="📍" title="Tell us about it" />

          <div className="flex items-center gap-2 p-2.5 rounded-[6px] border border-[#333] bg-[#111] text-[13px] text-[#888] mb-4">
            <div className="w-2 h-2 rounded-full bg-white" />
            <span>
              Adding as {handle.trim() || (user?.username ? `@${user.username}` : user?.primaryEmailAddress?.emailAddress || "signed-in user")}
            </span>
          </div>

          <div className="w-full flex flex-col gap-4 mb-4">
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Spot name</label>
              <div className="flex-1">
                <input value={name} onChange={e => setName(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans" placeholder="e.g. Natraj Dahi Bhalle" />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Area</label>
              <div className="flex-1">
                <input value={area} onChange={e => setArea(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans" placeholder="e.g. Chandni Chowk, Old Delhi" />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Location Link</label>
              <div className="flex-1">
                <input value={link} onChange={e => setLink(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans" placeholder="Google Maps link" />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">City</label>
              <div className="flex-1">
                <select value={cityId} onChange={e => setCityId(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans">
                  {cities.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-start gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Experiences</label>
              <div className="flex-1">
                <div className="flex flex-wrap gap-2">
                  {categories.map(c => {
                    const selected = categoryIds.includes(c.id);
                    return (
                      <button
                        type="button"
                        key={c.id}
                        onClick={() => toggleCategory(c.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-[6px] border text-[12px] transition-colors ${
                          selected
                            ? 'bg-white text-black border-white font-medium'
                            : 'bg-black text-[#aaa] border-[#333] hover:border-[#666] hover:text-white'
                        }`}
                      >
                        <span className={selected ? '' : 'grayscale'}>{c.icon}</span>
                        <span>{c.name}</span>
                      </button>
                    );
                  })}
                </div>
                <div className="text-[11px] text-[#555] mt-1.5">
                  Select one or more experiences where this place belongs ({categoryIds.length} selected)
                </div>
              </div>
            </div>
            <div className="flex flex-col sm:flex-row gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2 sm:pt-3.5">Why you love it</label>
              <div className="flex-1 sm:pt-2.5">
                <textarea value={desc} onChange={e => setDesc(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-2 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans min-h-[72px] resize-none" placeholder="One honest line..." />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Best time</label>
              <div className="flex-1">
                <input value={time} onChange={e => setTime(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans" placeholder="e.g. 11am – 8pm" />
              </div>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-0">
              <label className="text-[13px] text-[#666] w-full sm:w-[130px] shrink-0 sm:pr-3 sm:py-2">Spend</label>
              <div className="flex-1">
                <select value={price} onChange={e => setPrice(e.target.value)} className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black outline-none focus:border-[#666] font-sans">
                  <option>₹ under 200</option><option>₹₹ 200–700</option>
                  <option>₹₹₹ 700–2000</option><option>₹₹₹₹ 2000+</option><option>Free</option>
                </select>
              </div>
            </div>
          </div>

          {submitError && (
            <div className="text-[13px] text-red-400 border border-red-400/30 bg-red-400/5 rounded-[6px] px-3 py-2 mb-4">
              {submitError}
            </div>
          )}

          <div className="mt-6 flex gap-2">
            <button onClick={onBack} disabled={submitting} className="text-[13px] px-3.5 py-1.5 rounded-[6px] border border-[#52525b] bg-black text-white hover:bg-[#111] font-sans disabled:opacity-50">
              Cancel
            </button>
            <button onClick={submitSpot} disabled={submitting} className="text-[13px] px-3.5 py-1.5 rounded-[6px] bg-white text-black font-medium hover:opacity-85 font-sans disabled:opacity-50">
              {submitting ? "Submitting..." : "Submit spot"}
            </button>
          </div>
        </>
      )}
    </PageLayout>
  );
}