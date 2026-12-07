"use client";

import { useState, useEffect } from "react";
import { PageLayout, PageHeader, Breadcrumb, Chip } from "@/components/ui/Shared";
import { API_URL } from "@/lib/api";

interface Props {
  onBack: () => void;
  onSpotAdded?: () => void;
}

export default function AddSpotScreen({ onBack, onSpotAdded }: Props) {
  const [step, setStep] = useState<1 | 2>(1);
  const [email, setEmail] = useState("anonymous@example.com");
  const [otpSent, setOtpSent] = useState(false);
  const [otp, setOtp] = useState("");
  const [handle, setHandle] = useState("");
  const [verified, setVerified] = useState(false);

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
  const [cities, setCities] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);

  useEffect(() => {
    // Fetch cities
    fetch(`${API_URL}/api/cities`)
      .then(res => res.json())
      .then(data => {
        setCities(data);
        if (data.length) setCityId(data[0].id);
      })
      .catch(console.error);

    // Fetch categories
    fetch(`${API_URL}/api/categories`)
      .then(res => res.json())
      .then(data => {
        const mapped = data.map((c: any) =>
          c.name.includes("Co-working") || c.name === "Co Working"
            ? { ...c, name: "Co Working Space" }
            : c
        );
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
    if (!name || !area || !desc || !link || !cityId || categoryIds.length === 0) {
      return alert("Please fill all required fields and pick at least one category.");
    }

    try {
      const res = await fetch(`${API_URL}/api/spots`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, area, locationUrl: link, cityId,
          categoryId: categoryIds[0],
          categoryIds,
          time, price, description: desc, submitterEmail: email,
          submitterHandle: handle.trim() ? (handle.startsWith('@') ? handle.trim() : `@${handle.trim()}`) : "anonymous"
        })
      });
      if (res.ok) {
        alert("Spot added successfully!");
        onSpotAdded?.();
        onBack();
      } else {
        alert("Failed to submit.");
      }
    } catch (err) {
      console.error(err);
      alert("Network error.");
    }
  };

  return (
    <PageLayout>
      <Breadcrumb items={[
        { label: "← back", onClick: step === 1 ? onBack : () => setStep(1) }
      ]} />
      {step === 1 && (
        <>
          <PageHeader icon="✏️" title="Add a spot" sub="Who's adding this?" />

          {/* Email input commented out
          <div className="p-4 rounded-[10px] border border-[#333] mb-3">
            <div className="flex items-center gap-2.5 mb-1">
              <span className="text-[16px] w-[20px] text-center">✉️</span>
              <span className="text-[14px] font-medium text-white">Email</span>
            </div>

            <div className="text-[13px] text-[#666] pl-[30px] leading-relaxed mb-3">
              We just hold on to this briefly to prevent spam. (Verification disabled).
            </div>

            <div className="pl-[30px]">
              <input
                placeholder="your@email.com"
                value={email}
                onChange={e => setEmail(e.target.value)}
                className="w-full border border-[#333] rounded-[6px] py-1.5 px-2.5 text-[13px] bg-black text-white outline-none focus:border-[#666] font-sans"
              />
            </div>
          </div>
          */}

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
                placeholder="@yourhandle"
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
            <span>Adding as {handle || "anonymous"}</span>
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

          <div className="mt-6 flex gap-2">
            <button onClick={onBack} className="text-[13px] px-3.5 py-1.5 rounded-[6px] border border-[#52525b] bg-black text-white hover:bg-[#111] font-sans">
              Cancel
            </button>
            <button onClick={submitSpot} className="text-[13px] px-3.5 py-1.5 rounded-[6px] bg-white text-black font-medium hover:opacity-85 font-sans">
              Submit spot
            </button>
          </div>
        </>
      )}
    </PageLayout>
  );
}