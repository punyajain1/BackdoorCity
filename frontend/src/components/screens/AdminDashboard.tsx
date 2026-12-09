"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { SignInButton, UserButton, useAuth, useUser } from "@clerk/nextjs";
import { API_URL } from "@/lib/api";
import {
  ChristmasToggle,
  ChristmasTreeIcon,
  FestiveDots,
  useChristmasTheme,
} from "@/components/ui/ChristmasTheme";

type RequestType = "EDIT" | "DELETE";
type RequestStatus = "PENDING" | "APPROVED" | "REJECTED";
type MessageStatus = "UNREAD" | "READ" | "RESOLVED";

interface CategoryOption {
  id: string;
  name: string;
  icon: string;
}

interface SpotRequestPayload {
  current?: Record<string, unknown>;
  changes?: Record<string, unknown>;
}

interface SpotRequestItem {
  id: string;
  type: RequestType;
  status: RequestStatus;
  spotId: string;
  spotName: string;
  spotArea: string;
  cityName: string;
  requesterEmail: string | null;
  requesterHandle: string | null;
  reason: string | null;
  payloadJson: SpotRequestPayload | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  createdAt: string;
}

interface UserMessageItem {
  id: string;
  senderName: string | null;
  senderHandle: string | null;
  senderEmail: string | null;
  topic: string;
  message: string;
  status: MessageStatus;
  createdAt: string;
}

interface AdminCheckState {
  checked: boolean;
  isAdmin: boolean;
  email: string | null;
  configured: boolean;
  error: string | null;
}

const EDIT_FIELD_LABELS: Record<string, string> = {
  name: "Name",
  area: "Location / Area",
  locationUrl: "Google Maps Link",
  time: "Timings",
  price: "Pricing",
  description: "Description",
  categoryIds: "Categories",
  categoryId: "Category",
};

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "";
  try {
    return new Date(iso).toLocaleString("en-IN", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  } catch {
    return iso;
  }
}

export default function AdminDashboard() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  const { user } = useUser();
  const { enabled: christmasEnabled } = useChristmasTheme();

  const [activeTab, setActiveTab] = useState<"pending" | "history" | "messages">("pending");
  const [adminCheck, setAdminCheck] = useState<AdminCheckState>({
    checked: false,
    isAdmin: false,
    email: null,
    configured: true,
    error: null,
  });

  const [requests, setRequests] = useState<SpotRequestItem[]>([]);
  const [messages, setMessages] = useState<UserMessageItem[]>([]);
  const [categories, setCategories] = useState<CategoryOption[]>([]);
  const [loadingData, setLoadingData] = useState<boolean>(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const fetchAdminData = useCallback(async () => {
    const token = await getToken();
    if (!token) return;

    const headers = { Authorization: `Bearer ${token}` };
    const [reqRes, msgRes] = await Promise.all([
      fetch(`${API_URL}/api/admin/requests`, { headers }),
      fetch(`${API_URL}/api/admin/messages`, { headers }),
    ]);

    if (reqRes.ok) {
      const reqData = await reqRes.json();
      setRequests(Array.isArray(reqData.requests) ? reqData.requests : []);
      setCategories(Array.isArray(reqData.categories) ? reqData.categories : []);
    } else {
      const errData = await reqRes.json().catch(() => ({}));
      setBanner({
        type: "error",
        text: errData?.error || "Failed to load moderation requests.",
      });
    }

    if (msgRes.ok) {
      const msgData = await msgRes.json();
      setMessages(Array.isArray(msgData.messages) ? msgData.messages : []);
    }
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded || !isSignedIn) return;

    let active = true;
    const init = async () => {
      try {
        const token = await getToken();
        if (!token || !active) return;

        const res = await fetch(`${API_URL}/api/admin/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await res.json().catch(() => ({}));
        if (!active) return;

        const allowed = Boolean(res.ok && data?.isAdmin);
        setAdminCheck({
          checked: true,
          isAdmin: allowed,
          email: data?.email ?? user?.primaryEmailAddress?.emailAddress ?? null,
          configured: data?.configured ?? true,
          error: !res.ok ? data?.error || "Unable to verify admin access." : null,
        });

        if (allowed) {
          setLoadingData(true);
          await fetchAdminData();
          if (active) setLoadingData(false);
        }
      } catch {
        if (!active) return;
        setAdminCheck({
          checked: true,
          isAdmin: false,
          email: user?.primaryEmailAddress?.emailAddress ?? null,
          configured: true,
          error: "Could not reach backend admin service.",
        });
      }
    };

    void init();
    return () => {
      active = false;
    };
  }, [isLoaded, isSignedIn, getToken, fetchAdminData, user]);

  const handleRefresh = async () => {
    setLoadingData(true);
    setBanner(null);
    try {
      await fetchAdminData();
    } finally {
      setLoadingData(false);
    }
  };

  const handleAllowRequest = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await fetch(`${API_URL}/api/admin/requests/${id}/allow`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Failed to allow request." });
        return;
      }

      setBanner({
        type: "success",
        text:
          data?.action === "DELETED"
            ? "Delete request approved — spot removed from the database."
            : "Edit request approved — spot details updated in the database.",
      });
      await fetchAdminData();
    } catch {
      setBanner({ type: "error", text: "Network error while approving request." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDiscardRequest = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await fetch(`${API_URL}/api/admin/requests/${id}/discard`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setBanner({ type: "error", text: data?.error || "Failed to discard request." });
        return;
      }

      setBanner({
        type: "success",
        text: "Request discarded. The spot remains unchanged.",
      });
      await fetchAdminData();
    } catch {
      setBanner({ type: "error", text: "Network error while discarding request." });
    } finally {
      setBusyId(null);
    }
  };

  const handleUpdateMessageStatus = async (id: string, status: MessageStatus) => {
    setBusyId(id);
    setBanner(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await fetch(`${API_URL}/api/admin/messages/${id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBanner({ type: "error", text: data?.error || "Failed to update message." });
        return;
      }
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, status } : m))
      );
    } catch {
      setBanner({ type: "error", text: "Network error while updating message." });
    } finally {
      setBusyId(null);
    }
  };

  const handleDeleteMessage = async (id: string) => {
    setBusyId(id);
    setBanner(null);
    try {
      const token = await getToken();
      if (!token) return;

      const res = await fetch(`${API_URL}/api/admin/messages/${id}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        setBanner({ type: "error", text: data?.error || "Failed to delete message." });
        return;
      }
      setMessages((prev) => prev.filter((m) => m.id !== id));
      setBanner({ type: "success", text: "Message deleted." });
    } catch {
      setBanner({ type: "error", text: "Network error while deleting message." });
    } finally {
      setBusyId(null);
    }
  };

  const categoryNameById = (id: unknown): string => {
    if (typeof id !== "string" || !id) return "—";
    const found = categories.find((c) => c.id === id);
    return found ? `${found.icon} ${found.name}` : id;
  };

  const formatFieldValue = (key: string, val: unknown): string => {
    if (key === "categoryIds" && Array.isArray(val)) {
      if (val.length === 0) return "—";
      return val.map((cid) => categoryNameById(cid)).join(", ");
    }
    if (key === "categoryId") return categoryNameById(val);
    if (val === null || val === undefined || val === "") return "—";
    return String(val);
  };

  const pendingRequests = requests.filter((r) => r.status === "PENDING");
  const historyRequests = requests.filter((r) => r.status !== "PENDING");
  const unreadMessages = messages.filter((m) => m.status === "UNREAD");

  return (
    <div className="min-h-screen bg-black text-white font-sans flex flex-col">
      {/* Header */}
      <header className="border-b border-[#222] bg-[#0a0a0a]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1040px] mx-auto px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-[12px] font-semibold tracking-widest text-[#aaa] hover:text-white uppercase transition-colors"
            >
              {christmasEnabled && <ChristmasTreeIcon className="w-3.5 h-3.5" />}
              <span>BackdoorCity</span>
            </Link>
            <span className="text-[#333]">/</span>
            <span className="text-[12px] font-semibold text-white inline-flex items-center gap-2 truncate">
              <span>🛡️ Admin Dashboard</span>
              {christmasEnabled && <FestiveDots />}
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <ChristmasToggle variant="compact" />
            <Link
              href="/feed"
              className="hidden sm:inline-flex text-[12px] px-3 py-1.5 rounded-full border border-[#2a2a2a] text-[#bbb] hover:text-white hover:border-[#444] transition-colors"
            >
              Community Feed
            </Link>
            <Link
              href="/"
              className="text-[12px] px-3 py-1.5 rounded-full bg-white text-black font-semibold hover:bg-[#eaeaea] transition-colors"
            >
              Explore App
            </Link>
            {isSignedIn && <UserButton />}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-[1040px] w-full mx-auto px-4 sm:px-6 py-8 space-y-6">
        {!isLoaded ? (
          <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center text-[13px] text-[#777]">
            Checking session...
          </div>
        ) : !isSignedIn ? (
          <div className="rounded-xl border border-[#262626] bg-[#0a0a0a] p-10 text-center space-y-4 max-w-[500px] mx-auto mt-8">
            <div className="text-[32px]">🛡️</div>
            <h1 className="text-[22px] font-bold text-white">Admin Sign In Required</h1>
            <p className="text-[13px] text-[#888] leading-relaxed">
              Sign in with your authorized BackdoorCity admin email to review spot edit/delete
              requests and user messages.
            </p>
            <SignInButton mode="modal">
              <button
                type="button"
                className="px-5 py-2.5 rounded-full bg-white text-black text-[13px] font-semibold hover:bg-[#eaeaea] transition-colors"
              >
                Sign in as Admin
              </button>
            </SignInButton>
          </div>
        ) : !adminCheck.checked ? (
          <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center text-[13px] text-[#777]">
            Verifying admin permissions...
          </div>
        ) : !adminCheck.isAdmin ? (
          <div className="rounded-xl border border-red-900/50 bg-[#0a0a0a] p-8 space-y-4 max-w-[580px] mx-auto mt-8">
            <div className="flex items-center gap-2 text-red-400 text-[12px] font-mono uppercase tracking-wider">
              <span>{adminCheck.error ? "⚠️ Verification Error" : "⛔ Access Denied"}</span>
            </div>
            <h1 className="text-[20px] font-bold text-white">
              {adminCheck.error
                ? "Could not verify your session with the backend"
                : "Your account is not in the admin allowlist"}
            </h1>
            <p className="text-[13px] text-[#999] leading-relaxed">
              Signed in as{" "}
              <span className="text-white font-mono">
                {adminCheck.email || user?.primaryEmailAddress?.emailAddress || "unknown email"}
              </span>
              .
            </p>
            {adminCheck.error ? (
              <div className="rounded-lg border border-red-900/40 bg-[#111] p-4 text-[12px] text-[#bbb] space-y-2">
                <div className="text-red-400 font-medium">{adminCheck.error}</div>
                <p>
                  Make sure your hosted backend&apos;s{" "}
                  <code className="text-emerald-400">CLERK_SECRET_KEY</code> matches this site&apos;s
                  Clerk instance (<code className="text-[#ccc]">sk_live_...</code> for production,{" "}
                  <code className="text-[#ccc]">sk_test_...</code> for local dev).
                </p>
              </div>
            ) : (
              <div className="rounded-lg border border-[#222] bg-[#111] p-4 text-[12px] text-[#aaa] space-y-1.5">
                <div className="font-semibold text-white">How to grant access:</div>
                <p>
                  Add this email to <code className="text-emerald-400">ADMIN_EMAILS</code> in your
                  backend environment (comma-separated for multiple admins), then restart/redeploy
                  the backend server.
                </p>
              </div>
            )}
          </div>
        ) : (
          <>
            {/* Overview Header & Stats */}
            <section className="rounded-xl border border-[#222] bg-[#0a0a0a] p-6 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="text-[11px] font-mono uppercase tracking-wider text-[#666] flex items-center gap-2">
                    <span>Moderation &amp; Inbox</span>
                    {christmasEnabled && <FestiveDots />}
                  </div>
                  <h1 className="text-[24px] font-bold text-white mt-1">
                    BackdoorCity Admin Dashboard
                  </h1>
                  <p className="text-[13px] text-[#888] mt-1">
                    Approve or discard community spot edit/delete requests and manage user messages.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={loadingData}
                  className="self-start px-4 py-2 rounded-lg border border-[#333] bg-[#111] text-[12px] font-medium text-white hover:bg-[#1a1a1a] disabled:opacity-50 transition-colors"
                >
                  {loadingData ? "Refreshing..." : "↻ Refresh"}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#222] bg-[#111] p-3.5">
                  <div className="text-[11px] text-[#777] font-mono uppercase">Pending Queue</div>
                  <div className="text-[22px] font-bold text-white mt-1">
                    {pendingRequests.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#222] bg-[#111] p-3.5">
                  <div className="text-[11px] text-[#777] font-mono uppercase">Reviewed</div>
                  <div className="text-[22px] font-bold text-[#ccc] mt-1">
                    {historyRequests.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#222] bg-[#111] p-3.5">
                  <div className="text-[11px] text-[#777] font-mono uppercase">Unread Messages</div>
                  <div className="text-[22px] font-bold text-emerald-400 mt-1">
                    {unreadMessages.length}
                  </div>
                </div>
                <div className="rounded-lg border border-[#222] bg-[#111] p-3.5">
                  <div className="text-[11px] text-[#777] font-mono uppercase">Total Messages</div>
                  <div className="text-[22px] font-bold text-[#ccc] mt-1">{messages.length}</div>
                </div>
              </div>
            </section>

            {/* Feedback Banner */}
            {banner && (
              <div
                className={`rounded-lg border px-4 py-3 text-[13px] flex items-center justify-between gap-3 ${
                  banner.type === "error"
                    ? "border-red-900/60 bg-red-950/30 text-red-300"
                    : "border-emerald-900/60 bg-emerald-950/30 text-emerald-300"
                }`}
              >
                <span>{banner.text}</span>
                <button
                  type="button"
                  onClick={() => setBanner(null)}
                  className="text-xs opacity-70 hover:opacity-100"
                >
                  ✕
                </button>
              </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-[#222] pb-3">
              <button
                type="button"
                onClick={() => setActiveTab("pending")}
                className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  activeTab === "pending"
                    ? "bg-white text-black"
                    : "bg-[#0a0a0a] border border-[#222] text-[#999] hover:text-white"
                }`}
              >
                Pending Requests ({pendingRequests.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("messages")}
                className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  activeTab === "messages"
                    ? "bg-white text-black"
                    : "bg-[#0a0a0a] border border-[#222] text-[#999] hover:text-white"
                }`}
              >
                User Messages ({unreadMessages.length} unread)
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("history")}
                className={`px-4 py-2 rounded-lg text-[13px] font-medium transition-colors ${
                  activeTab === "history"
                    ? "bg-white text-black"
                    : "bg-[#0a0a0a] border border-[#222] text-[#999] hover:text-white"
                }`}
              >
                Reviewed History ({historyRequests.length})
              </button>
            </div>

            {/* Tab Content */}
            {loadingData && requests.length === 0 && messages.length === 0 ? (
              <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center text-[13px] text-[#777]">
                Loading admin dashboard data...
              </div>
            ) : activeTab === "pending" ? (
              pendingRequests.length === 0 ? (
                <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center space-y-2">
                  <div className="text-[24px]">✅</div>
                  <div className="text-[14px] font-medium text-white">All caught up!</div>
                  <div className="text-[12px] text-[#777]">
                    No pending edit or delete requests right now.
                  </div>
                </div>
              ) : (
                <div className="space-y-4">
                  {pendingRequests.map((req) => {
                    const isBusy = busyId === req.id;
                    const changes = req.payloadJson?.changes || {};
                    const current = req.payloadJson?.current || {};
                    const changeKeys = Object.keys(changes);

                    return (
                      <article
                        key={req.id}
                        className="rounded-xl border border-[#262626] bg-[#0a0a0a] p-5 space-y-4"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`px-2 py-0.5 rounded text-[11px] font-mono font-semibold uppercase ${
                                  req.type === "DELETE"
                                    ? "bg-red-950/60 border border-red-800/60 text-red-300"
                                    : "bg-amber-950/50 border border-amber-800/50 text-amber-300"
                                }`}
                              >
                                {req.type === "DELETE" ? "🗑 Delete Request" : "✎ Edit Request"}
                              </span>
                              <span className="text-[11px] font-mono text-[#666]">
                                {req.cityName}
                              </span>
                              <span className="text-[11px] text-[#555]">•</span>
                              <span className="text-[11px] text-[#777]">
                                {formatDateTime(req.createdAt)}
                              </span>
                            </div>
                            <h2 className="text-[17px] font-bold text-white">{req.spotName}</h2>
                            <div className="text-[12px] text-[#888]">
                              {req.spotArea} · Requested by{" "}
                              <span className="text-[#ccc]">
                                {req.requesterHandle || req.requesterEmail || "Signed-in user"}
                              </span>
                              {req.requesterEmail && req.requesterHandle && (
                                <span className="text-[#666]"> ({req.requesterEmail})</span>
                              )}
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDiscardRequest(req.id)}
                              className="px-4 py-2 rounded-lg border border-[#333] bg-[#111] text-[12px] font-medium text-[#ccc] hover:text-white hover:border-[#555] disabled:opacity-50 transition-colors"
                            >
                              {isBusy ? "..." : "Discard"}
                            </button>
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleAllowRequest(req.id)}
                              className={`px-4 py-2 rounded-lg text-[12px] font-semibold disabled:opacity-50 transition-colors ${
                                req.type === "DELETE"
                                  ? "bg-red-600 hover:bg-red-500 text-white"
                                  : "bg-emerald-500 hover:bg-emerald-400 text-black"
                              }`}
                            >
                              {isBusy
                                ? "Applying..."
                                : req.type === "DELETE"
                                ? "Allow Delete"
                                : "Allow Edit"}
                            </button>
                          </div>
                        </div>

                        {req.reason && (
                          <div className="rounded-lg border border-[#222] bg-[#111] px-3.5 py-2.5 text-[12px] text-[#bbb]">
                            <span className="text-[#666] font-mono uppercase text-[10px] mr-2">
                              Reason:
                            </span>
                            {req.reason}
                          </div>
                        )}

                        {req.type === "EDIT" && changeKeys.length > 0 && (
                          <div className="rounded-lg border border-[#222] bg-[#050505] divide-y divide-[#1a1a1a]">
                            {changeKeys.map((key) => {
                              const prevVal = formatFieldValue(key, current[key]);
                              const nextVal = formatFieldValue(key, changes[key]);
                              return (
                                <div
                                  key={key}
                                  className="p-3 grid grid-cols-1 sm:grid-cols-12 gap-2 text-[12px]"
                                >
                                  <div className="sm:col-span-3 font-mono text-[#777]">
                                    {EDIT_FIELD_LABELS[key] || key}
                                  </div>
                                  <div className="sm:col-span-4 text-red-400/90 line-through break-words">
                                    {prevVal}
                                  </div>
                                  <div className="sm:col-span-5 text-emerald-400 break-words">
                                    {nextVal}
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </article>
                    );
                  })}
                </div>
              )
            ) : activeTab === "messages" ? (
              messages.length === 0 ? (
                <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center space-y-2">
                  <div className="text-[24px]">✉</div>
                  <div className="text-[14px] font-medium text-white">No user messages yet</div>
                  <div className="text-[12px] text-[#777]">
                    Messages submitted via the “send message” dialog appear here.
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  {messages.map((msg) => {
                    const isBusy = busyId === msg.id;
                    return (
                      <article
                        key={msg.id}
                        className={`rounded-xl border p-5 space-y-3 ${
                          msg.status === "UNREAD"
                            ? "border-emerald-800/50 bg-[#0b100d]"
                            : "border-[#222] bg-[#0a0a0a]"
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="px-2 py-0.5 rounded border border-[#333] bg-[#141414] text-[11px] font-mono text-[#ddd]">
                              {msg.topic}
                            </span>
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                                msg.status === "UNREAD"
                                  ? "bg-emerald-950/70 text-emerald-300 border border-emerald-800/50"
                                  : msg.status === "RESOLVED"
                                  ? "bg-[#1a1a1a] text-[#888]"
                                  : "bg-[#141414] text-[#bbb]"
                              }`}
                            >
                              {msg.status}
                            </span>
                            <span className="text-[11px] text-[#666]">
                              {formatDateTime(msg.createdAt)}
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {msg.status !== "READ" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateMessageStatus(msg.id, "READ")}
                                className="px-2.5 py-1 rounded border border-[#333] text-[11px] text-[#ccc] hover:text-white hover:border-[#555] disabled:opacity-50"
                              >
                                Mark Read
                              </button>
                            )}
                            {msg.status !== "RESOLVED" && (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUpdateMessageStatus(msg.id, "RESOLVED")}
                                className="px-2.5 py-1 rounded border border-emerald-800/60 bg-emerald-950/30 text-[11px] text-emerald-300 hover:bg-emerald-950/60 disabled:opacity-50"
                              >
                                Resolve
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleDeleteMessage(msg.id)}
                              className="px-2.5 py-1 rounded border border-red-900/50 text-[11px] text-red-400 hover:bg-red-950/40 disabled:opacity-50"
                            >
                              Delete
                            </button>
                          </div>
                        </div>

                        <p className="text-[13.5px] text-[#e5e5e5] whitespace-pre-wrap leading-relaxed">
                          {msg.message}
                        </p>

                        <div className="text-[12px] text-[#777] flex flex-wrap items-center gap-x-3 gap-y-1">
                          <span>
                            From:{" "}
                            <span className="text-[#ccc]">
                              {msg.senderName || msg.senderHandle || "Anonymous"}
                            </span>
                          </span>
                          {msg.senderHandle && (
                            <span className="font-mono text-[#888]">@{msg.senderHandle.replace(/^@/, "")}</span>
                          )}
                          {msg.senderEmail && (
                            <span className="font-mono text-[#888]">{msg.senderEmail}</span>
                          )}
                        </div>
                      </article>
                    );
                  })}
                </div>
              )
            ) : historyRequests.length === 0 ? (
              <div className="rounded-xl border border-[#222] bg-[#0a0a0a] p-10 text-center text-[13px] text-[#777]">
                No reviewed requests yet.
              </div>
            ) : (
              <div className="space-y-3">
                {historyRequests.map((req) => (
                  <article
                    key={req.id}
                    className="rounded-xl border border-[#222] bg-[#0a0a0a] p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`px-2 py-0.5 rounded text-[10px] font-mono uppercase ${
                            req.status === "APPROVED"
                              ? "bg-emerald-950/60 text-emerald-300 border border-emerald-800/50"
                              : "bg-[#1a1a1a] text-[#888] border border-[#333]"
                          }`}
                        >
                          {req.status}
                        </span>
                        <span className="text-[11px] font-mono text-[#777]">{req.type}</span>
                        <span className="text-[14px] font-semibold text-white">{req.spotName}</span>
                        <span className="text-[12px] text-[#666]">({req.cityName})</span>
                      </div>
                      {req.reason && (
                        <div className="text-[12px] text-[#888]">Reason: {req.reason}</div>
                      )}
                    </div>
                    <div className="text-[11px] text-[#666] sm:text-right shrink-0">
                      <div>Reviewed by {req.reviewedBy || "admin"}</div>
                      <div>{formatDateTime(req.reviewedAt || req.createdAt)}</div>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
