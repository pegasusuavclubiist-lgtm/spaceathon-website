import Link from "next/link";
import type { AnnouncementItem } from "@/app/content/site-content-types";
import { Reveal } from "../fx/Reveal";
import { Badge, type BadgeTone } from "../ui/Badge";
import { BeamBorder } from "../ui/BeamBorder";
import { SectionHeading } from "../ui/SectionHeading";

const CATEGORY_TONE: Record<AnnouncementItem["category"], BadgeTone> = {
  urgent: "danger",
  deadline: "warning",
  mission: "primary",
  update: "accent",
};

const CATEGORY_LABEL: Record<AnnouncementItem["category"], string> = {
  urgent: "Urgent",
  deadline: "Deadline",
  mission: "Mission Partner",
  update: "Update",
};

export function AnnouncementBoard({
  announcements,
}: {
  announcements: AnnouncementItem[];
}) {
  if (!announcements || announcements.length === 0) return null;

  const sorted = [...announcements].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  return (
    <section
      className="mx-auto w-full max-w-6xl px-4 pt-12 pb-4 sm:px-6 sm:pt-16 lg:px-8"
      aria-labelledby="announcements-heading"
      data-hud="ANNOUNCEMENT BOARD"
    >
      <BeamBorder className="rounded-2xl">
        <div className="rounded-2xl border border-border bg-surface/95 p-5 shadow-[var(--elev-2)] sm:p-8">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <SectionHeading
              id="announcements-heading"
              eyebrow="Mission Comms · Live"
              title="Announcement Board"
              description="Official Kosmodrome 2027 bulletins, partner announcements, and release updates from the Organising Committee."
            />
            <span className="inline-flex items-center gap-2 self-start rounded-full border border-primary/40 bg-primary-soft px-3 py-1 font-mono text-[0.65rem] uppercase tracking-[0.16em] text-primary sm:self-auto">
              <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
              {sorted.length} Active {sorted.length === 1 ? "Bulletin" : "Bulletins"}
            </span>
          </div>

          <ul className="mt-6 grid gap-4 md:grid-cols-3">
            {sorted.map((item, idx) => (
              <Reveal as="li" key={item.id || `${item.title}-${idx}`} delay={idx * 60} className="h-full">
                <article className="flex h-full flex-col justify-between rounded-xl border border-border bg-background/80 p-4 transition-colors hover:border-border-strong sm:p-5">
                  <div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge tone={CATEGORY_TONE[item.category] ?? "primary"}>
                          {CATEGORY_LABEL[item.category] ?? "Update"}
                        </Badge>
                        {item.pinned ? <Badge tone="neutral">Pinned</Badge> : null}
                      </div>
                      <span className="font-mono text-[0.65rem] uppercase tracking-[0.12em] text-muted">
                        {item.date}
                      </span>
                    </div>
                    <h3 className="mt-3 text-base font-semibold tracking-tight text-foreground">
                      {item.title}
                    </h3>
                    <p className="mt-2 text-xs leading-relaxed text-muted sm:text-sm">
                      {item.body}
                    </p>
                  </div>

                  {item.linkHref && item.linkLabel ? (
                    <div className="mt-4 pt-3 border-t border-border/60">
                      <Link
                        href={item.linkHref}
                        className="inline-flex items-center gap-1 font-mono text-xs uppercase tracking-[0.12em] text-primary hover:underline"
                      >
                        {item.linkLabel} →
                      </Link>
                    </div>
                  ) : null}
                </article>
              </Reveal>
            ))}
          </ul>
        </div>
      </BeamBorder>
    </section>
  );
}
