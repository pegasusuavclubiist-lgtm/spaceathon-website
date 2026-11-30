"use client";

import Link from "next/link";
import { siteConfig } from "@/app/content/site-config";
import { useSiteContent } from "../content/SiteContentProvider";
import { ExtrudedTitle } from "../fx/ExtrudedTitle";
import { TypeLine } from "../fx/TypeLine";
import { PowerOn } from "../fx/PowerOn";
import { Magnetic } from "../fx/Magnetic";
import { ScrambleText } from "../fx/ScrambleText";
import { Badge } from "../ui/Badge";
import { Button3D } from "../ui/Button3D";
import { DepthStack } from "../ui/DepthStack";
import { ArrowRightIcon } from "../ui/icons";
import { Countdown } from "./Countdown";
import { SatelliteChips } from "../space/SatelliteChips";
import { TelemetryTicker } from "../fx/TelemetryTicker";

export function Hero() {
  const { general } = useSiteContent();

  return (
    <section
      className="hero-space relative overflow-hidden border-b border-border"
      id="spaceport"
      data-hud="SPACEPORT GATE"
    >
      <div
        className="bg-mission-grid pointer-events-none absolute inset-0 opacity-25"
        aria-hidden="true"
      />
      <div className="relative mx-auto flex w-full max-w-7xl flex-col px-4 pb-12 pt-8 sm:px-6 sm:pb-16 sm:pt-12 lg:min-h-[calc(100svh-4.5rem)] lg:justify-center lg:px-8 lg:pb-14 lg:pt-12">
        {/* Prominent Partner & Organiser Crest Bar */}
        <div
          className="mb-8 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border/80 bg-surface/80 px-4 py-3.5 shadow-[0_8px_32px_rgba(0,0,0,0.35)] backdrop-blur sm:px-6"
          aria-label="Organised by IIST, Part of Dhanak 2K27, Powered by Kepler Aerospace"
        >
          <Link
            href="/about-iist"
            className="group flex items-center gap-3 transition-opacity hover:opacity-95"
          >
            <span className="inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-primary/50 bg-white p-0.5 shadow-[0_0_20px_rgba(56,189,248,0.28)] transition-transform group-hover:scale-105 sm:size-14">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/iist-logo.jpg"
                alt="IIST — Indian Institute of Space Science and Technology"
                className="size-full rounded-full object-contain"
              />
            </span>
            <span className="leading-tight">
              <span className="block font-mono text-[0.58rem] uppercase tracking-[0.18em] text-primary">
                Organised by
              </span>
              <span className="block text-sm font-bold tracking-tight text-foreground sm:text-base">
                IIST Thiruvananthapuram
              </span>
            </span>
          </Link>

          <span className="hidden h-9 w-px bg-border/80 md:block" aria-hidden="true" />

          <Link
            href="/about"
            className="group flex items-center gap-3 transition-opacity hover:opacity-95"
          >
            <span className="inline-flex size-12 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-accent/55 bg-white p-0.5 shadow-[0_0_20px_rgba(249,115,22,0.30)] transition-transform group-hover:scale-105 sm:size-14">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/kosmodrome-logo.jpg"
                alt="Dhanak 2K27 — Kosmodrome"
                className="size-full rounded-full object-contain"
              />
            </span>
            <span className="leading-tight">
              <span className="block font-mono text-[0.58rem] uppercase tracking-[0.18em] text-accent">
                Part of
              </span>
              <span className="block text-sm font-bold tracking-tight text-foreground sm:text-base">
                Dhanak 2K27
              </span>
            </span>
          </Link>

          <span className="hidden h-9 w-px bg-border/80 md:block" aria-hidden="true" />

          <Link
            href="/sponsors"
            className="group flex items-center gap-3 transition-opacity hover:opacity-95"
          >
            <span className="inline-flex h-12 shrink-0 items-center justify-center rounded-xl border border-border/80 bg-white px-3 py-1.5 shadow-[0_0_20px_rgba(255,255,255,0.12)] transition-transform group-hover:scale-105 sm:h-14 sm:px-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logos/kepler-aerospace.png"
                alt="Kepler Aerospace — Official Space Partner"
                className="h-8 w-auto object-contain sm:h-10"
              />
            </span>
            <span className="leading-tight">
              <span className="block font-mono text-[0.58rem] uppercase tracking-[0.18em] text-primary">
                Official Space Partner
              </span>
              <span className="block text-sm font-bold tracking-tight text-foreground sm:text-base">
                Kepler Aerospace
              </span>
            </span>
          </Link>
        </div>

        <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-10">
          <div className="max-w-2xl pt-2 sm:pt-4">
            <div className="flex flex-wrap items-center gap-2">
              <PowerOn delay={40}>
                <Badge tone="primary">{general.subtitle}</Badge>
              </PowerOn>
              <PowerOn delay={110}>
                <Badge tone={general.registrationOpen ? "success" : "warning"}>
                  {general.registrationOpen
                    ? "Registration open"
                    : "Registration not open yet"}
                </Badge>
              </PowerOn>
              <PowerOn delay={180}>
                <span className="telemetry index-numeral">{general.year}</span>
              </PowerOn>
            </div>

            <p className="telemetry mt-6 flex items-center gap-2 text-primary">
              <span className="status-dot" aria-hidden="true" />
              <span className="bracket-label">
                <ScrambleText text="SPACEPORT GATE" />
              </span>
            </p>

            <ExtrudedTitle
              text={general.displayName}
              className="display-title text-hero scanline-text mt-3 uppercase leading-[1.02] tracking-[-0.02em] text-foreground"
            />

            <p className="display-oxanium mt-2 text-[clamp(1.15rem,3.4vw,1.9rem)] uppercase leading-none text-accent">
              {general.tagline}
            </p>

            <div className="mt-5 min-h-[6.4rem] max-w-xl text-lead text-muted sm:min-h-[5.4rem] lg:min-h-[3.4rem]">
              <TypeLine
                as="p"
                text={general.conceptLine}
                duration={1000}
              />
            </div>

            <p className="mt-6 border-l border-primary/40 pl-4 font-mono text-[0.6875rem] uppercase leading-relaxed tracking-[0.16em] text-muted">
              {general.factsLine}
            </p>

            <div className="mt-8 flex flex-wrap gap-3">
              <Magnetic>
                <Button3D
                  href={siteConfig.registerCta.href}
                  size="lg"
                  data-cursor="LAUNCH"
                >
                  {siteConfig.registerCta.label}
                  <ArrowRightIcon className="size-4" />
                </Button3D>
              </Magnetic>
              <Magnetic>
                <Button3D href="/about-iist" size="lg" variant="secondary">
                  About IIST
                </Button3D>
              </Magnetic>
              <Magnetic>
                <Button3D href="/rules" size="lg" variant="secondary">
                  Read the rules
                </Button3D>
              </Magnetic>
            </div>

            <div className="mt-4">
              <SatelliteChips />
            </div>

            <p className="mt-4 text-xs leading-relaxed text-muted">
              {general.heroFootnote}
            </p>
          </div>

          <div
            className="relative w-full max-w-md justify-self-end self-end lg:justify-self-end"
            data-cursor="DRAG"
            data-no-orbit
          >
            <div
              className="absolute -inset-6 -z-10 rounded-[2rem] bg-primary/5 blur-2xl"
              aria-hidden="true"
            />
            <DepthStack layers={2} className="rounded-2xl">
              <Countdown />
            </DepthStack>
          </div>
        </div>

        <TelemetryTicker className="-mx-4 mt-8 sm:-mx-6 lg:-mx-8 lg:mt-10" />

        <div className="mt-5 flex flex-wrap items-end justify-between gap-6 border-t border-border/60 pt-5">
          <span className="scroll-cue" aria-hidden="true">
            <span className="scroll-cue-track" />
            Begin ascent
          </span>
          <div
            className="hidden items-center gap-4 font-mono text-[0.5625rem] uppercase tracking-[0.18em] text-muted sm:flex"
            aria-hidden="true"
          >
            <span>{general.eventDatesLabel}</span>
            <span className="h-px w-8 bg-border" />
            <span>SPACEPORT {general.year}</span>
          </div>
        </div>
      </div>
    </section>
  );
}
