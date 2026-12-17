"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useSiteContent } from "../content/SiteContentProvider";
import { cn } from "../ui/cn";

interface ChatEntry {
  id: string;
  role: "user" | "assistant";
  content: string;
  links?: Array<{ label: string; href: string }>;
}

const QUICK_PROMPTS = [
  "Registration fee & UPI QR?",
  "Event dates & schedule?",
  "Beginner vs Advanced track?",
  "Are AI tools allowed?",
  "About Kepler Aerospace",
  "About IIST",
];

function makeWelcome(datesLabel: string, eventName: string): ChatEntry {
  return {
    id: "welcome",
    role: "assistant",
    content: `Hi! I'm Myra, your ${eventName} AI Assistant. Ask me anything about registration & UPI fees, dates (${datesLabel}), tracks, rules, scoring, Kepler Aerospace, or IIST.`,
    links: [
      { label: "Register", href: "/register" },
      { label: "Tracks", href: "/tracks" },
    ],
  };
}

export function MissionChatbot() {
  const { general } = useSiteContent();
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const welcomeMsg = makeWelcome(general.eventDatesLabel || "16–17 January 2027", general.name || "Kosmodrome 2027");
  const [messages, setMessages] = useState<ChatEntry[]>([welcomeMsg]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      scrollRef.current?.scrollTo({
        top: scrollRef.current.scrollHeight,
        behavior: "smooth",
      });
      inputRef.current?.focus();
    }
  }, [open, messages, loading]);

  // Keep admin & judge workspaces clutter-free
  if (pathname?.startsWith("/admin") || pathname?.startsWith("/judge")) {
    return null;
  }

  async function sendQuery(text: string) {
    const trimmed = text.trim();
    if (!trimmed || loading) return;

    const userMsg: ChatEntry = {
      id: `u-${Date.now()}`,
      role: "user",
      content: trimmed,
    };
    const history = messages
      .filter((m) => m.id !== "welcome")
      .map((m) => ({ role: m.role, content: m.content }));

    setMessages((prev) => [...prev, userMsg]);
    setInput("");
    setLoading(true);

    try {
      const response = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ message: trimmed, history }),
      });

      const body = (await response.json().catch(() => null)) as {
        data?: { reply?: string; links?: Array<{ label: string; href: string }> };
        error?: { message?: string };
      } | null;

      if (response.ok && body?.data?.reply) {
        setMessages((prev) => [
          ...prev,
          {
            id: `a-${Date.now()}`,
            role: "assistant",
            content: body.data!.reply!,
            links: body.data?.links,
          },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          {
            id: `e-${Date.now()}`,
            role: "assistant",
            content:
              body?.error?.message ||
              "I hit a brief comms snag. Please try asking again or reach the OC on /contact.",
            links: [{ label: "Contact OC", href: "/contact" }],
          },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: "assistant",
          content:
            "Could not reach the mission server right now. Check your connection and try again.",
        },
      ]);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="fixed bottom-20 right-4 z-[60] sm:bottom-6 sm:right-6">
      {open ? (
        <section
          aria-label="Myra — Kosmodrome AI Assistant"
          data-lenis-prevent
          className="mb-3 flex h-[32rem] max-h-[calc(100svh-8rem)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-2xl border border-primary/40 bg-surface/95 shadow-[0_20px_60px_rgba(0,0,0,0.65)] backdrop-blur-xl"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 border-b border-border bg-background/80 px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="relative flex size-2.5">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-75" />
                <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
              </span>
              <div>
                <p className="font-mono text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-primary">
                  Myra
                </p>
                <p className="text-xs text-muted">Kosmodrome 2027 AI Assistant</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setMessages([welcomeMsg])}
                title="Reset conversation"
                className="rounded-md px-2 py-1 font-mono text-[0.65rem] uppercase tracking-[0.1em] text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                Clear
              </button>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Close Myra"
                className="rounded-md px-2 py-1 text-sm font-semibold text-muted transition-colors hover:bg-surface hover:text-foreground"
              >
                ✕
              </button>
            </div>
          </div>

          {/* Messages */}
          <div
            ref={scrollRef}
            className="flex-1 space-y-3 overflow-y-auto px-4 py-3 text-sm"
          >
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={cn(
                  "flex flex-col",
                  msg.role === "user" ? "items-end" : "items-start",
                )}
              >
                <div
                  className={cn(
                    "max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-[0.8125rem] leading-relaxed",
                    msg.role === "user"
                      ? "rounded-br-sm bg-primary text-primary-foreground"
                      : "rounded-bl-sm border border-border bg-background text-foreground",
                  )}
                >
                  {msg.content}
                </div>
                {msg.links && msg.links.length > 0 ? (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {msg.links.map((lnk) => (
                      <Link
                        key={lnk.href}
                        href={lnk.href}
                        onClick={() => setOpen(false)}
                        className="rounded-full border border-primary/40 bg-primary-soft/60 px-2.5 py-0.5 font-mono text-[0.65rem] uppercase tracking-[0.1em] text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                      >
                        {lnk.label} →
                      </Link>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}

            {loading ? (
              <div className="flex items-start">
                <div className="rounded-2xl rounded-bl-sm border border-border bg-background px-3.5 py-2 text-xs text-muted">
                  Thinking…
                </div>
              </div>
            ) : null}

            {/* Quick Suggestions */}
            {messages.length <= 2 && !loading ? (
              <div className="pt-1">
                <p className="mb-1.5 font-mono text-[0.6rem] uppercase tracking-[0.14em] text-muted">
                  Quick questions
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_PROMPTS.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => void sendQuery(q)}
                      className="rounded-full border border-border bg-background/80 px-2.5 py-1 text-left text-[0.72rem] text-muted transition-colors hover:border-primary/60 hover:text-foreground"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendQuery(input);
            }}
            className="flex items-center gap-2 border-t border-border bg-background/80 p-3"
          >
            <input
              ref={inputRef}
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Myra about fees, tracks, rules, dates…"
              maxLength={500}
              className="min-w-0 flex-1 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-foreground placeholder:text-muted focus:border-primary focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading || !input.trim()}
              className="shrink-0 rounded-lg bg-primary px-3.5 py-2 font-mono text-xs font-semibold uppercase tracking-[0.1em] text-primary-foreground transition-opacity hover:opacity-90 disabled:opacity-40"
            >
              Send
            </button>
          </form>
        </section>
      ) : null}

      {/* Floating Toggle Button */}
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={open ? "Close Myra" : "Ask Myra"}
        className="ml-auto flex items-center gap-2.5 rounded-full border border-primary/60 bg-surface/95 px-4 py-3 text-xs font-semibold text-foreground shadow-[0_8px_30px_rgba(56,189,248,0.28)] backdrop-blur transition-transform hover:scale-105 hover:border-primary"
      >
        <span className="inline-flex size-6 items-center justify-center rounded-full bg-primary text-[0.7rem] font-bold text-primary-foreground">
          M
        </span>
        <span className="font-mono uppercase tracking-[0.12em]">
          {open ? "Close Myra" : "Ask Myra"}
        </span>
      </button>
    </div>
  );
}
