"use client";

import React, { useState } from "react";
import { useUser } from "@clerk/nextjs";
import { API_URL } from "@/lib/api";

interface MessageModalProps {
  open: boolean;
  onClose: () => void;
}

const TOPICS = ["General", "Spot Request", "Feedback", "Bug Report"] as const;

export default function MessageModal({ open, onClose }: MessageModalProps) {
  const { isSignedIn, user } = useUser();

  const [topic, setTopic] = useState<string>("General");
  const [senderName, setSenderName] = useState<string>("");
  const [senderHandle, setSenderHandle] = useState<string>("");
  const [senderEmail, setSenderEmail] = useState<string>("");
  const [message, setMessage] = useState<string>("");
  const [sending, setSending] = useState<boolean>(false);
  const [error, setError] = useState<string>("");
  const [sent, setSent] = useState<boolean>(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      setError("Please write a message first.");
      return;
    }

    setError("");
    setSending(true);
    setSent(false);

    try {
      const resolvedName =
        senderName.trim() ||
        (isSignedIn ? user?.fullName || user?.firstName || "" : "");
      const resolvedHandle =
        senderHandle.trim() || (isSignedIn ? user?.username || "" : "");
      const resolvedEmail =
        senderEmail.trim() ||
        (isSignedIn ? user?.primaryEmailAddress?.emailAddress || "" : "");

      const res = await fetch(`${API_URL}/api/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          message: message.trim(),
          senderName: resolvedName || undefined,
          senderHandle: resolvedHandle || undefined,
          senderEmail: resolvedEmail || undefined,
        }),
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err?.error || "Failed to send message.");
        return;
      }

      setSent(true);
      setMessage("");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSending(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-2xl border border-[#2c2c2c] bg-[#0a0a0a] overflow-hidden shadow-[0_24px_70px_rgba(0,0,0,0.95)] animate-in fade-in duration-200"
      >
        <div
          className="h-[3px] w-full"
          style={{
            background:
              "repeating-linear-gradient(90deg, #dc2626 0px, #dc2626 14px, #ffffff 14px, #ffffff 28px, #16a34a 28px, #16a34a 42px)",
          }}
        />

        <div className="p-5 sm:p-6 border-b border-[#1f1f1f] flex items-center justify-between gap-3">
          <div>
            <h2 className="text-[18px] font-bold text-white tracking-tight">
              Send a message to BackdoorCity
            </h2>
            <p className="text-[12px] text-[#777] mt-0.5">
              Suggest a city, report an issue, or drop feedback directly to the admin inbox.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close message box"
            className="w-7 h-7 flex items-center justify-center rounded-md text-[#888] hover:text-white hover:bg-[#1a1a1a] transition-colors shrink-0"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-widest text-[#666] mb-2">
              Topic
            </label>
            <div className="flex flex-wrap gap-1.5">
              {TOPICS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTopic(t)}
                  className={`px-3 py-1.5 rounded-lg border text-[12px] font-medium transition-colors cursor-pointer ${
                    topic === t
                      ? "bg-white text-black border-white"
                      : "bg-black text-[#999] border-[#262626] hover:text-white hover:border-[#444]"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <input
              value={senderName}
              onChange={(e) => setSenderName(e.target.value)}
              placeholder={
                isSignedIn && user?.firstName
                  ? user.firstName
                  : "Name (optional)"
              }
              className="bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
            />
            <input
              value={senderHandle}
              onChange={(e) => setSenderHandle(e.target.value)}
              placeholder={
                isSignedIn && user?.username
                  ? `@${user.username}`
                  : "@handle (optional)"
              }
              className="bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
            />
          </div>

          <input
            value={senderEmail}
            onChange={(e) => setSenderEmail(e.target.value)}
            type="email"
            placeholder={
              isSignedIn && user?.primaryEmailAddress?.emailAddress
                ? user.primaryEmailAddress.emailAddress
                : "Email (optional, if you'd like a reply)"
            }
            className="w-full bg-black border border-[#2a2a2a] rounded-lg px-3 py-2 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555]"
          />

          <textarea
            value={message}
            onChange={(e) => {
              setMessage(e.target.value);
              if (sent) setSent(false);
            }}
            placeholder="Write your message, city request, or feedback..."
            className="w-full bg-black border border-[#2a2a2a] rounded-lg px-3 py-2.5 text-[13px] text-white outline-none focus:border-[#555] placeholder-[#555] min-h-[110px] resize-none"
          />

          {error && (
            <div className="text-[12px] text-red-400 border border-red-400/30 bg-red-400/5 rounded-lg px-3 py-2">
              {error}
            </div>
          )}

          {sent && (
            <div className="text-[12px] text-green-400 border border-green-400/30 bg-green-400/5 rounded-lg px-3 py-2">
              ✓ Message sent! Thank you for writing in.
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-[#333] text-[12px] text-[#aaa] hover:text-white transition-colors"
            >
              Close
            </button>
            <button
              type="submit"
              disabled={sending || !message.trim()}
              className="px-5 py-2 rounded-lg bg-white text-black text-[12px] font-semibold hover:bg-[#eaeaea] transition-colors disabled:opacity-40 cursor-pointer"
            >
              {sending ? "Sending..." : "Send message"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
