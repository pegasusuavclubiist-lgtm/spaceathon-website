import type { Metadata } from "next";
import { Reveal } from "@/app/components/fx/Reveal";
import { SpotlightGroup } from "@/app/components/fx/SpotlightGroup";
import { SpotlightTile } from "@/app/components/fx/SpotlightTile";
import { TiltCard } from "@/app/components/fx/TiltCard";
import { Badge } from "@/app/components/ui/Badge";
import { BeamBorder } from "@/app/components/ui/BeamBorder";
import { Button3D } from "@/app/components/ui/Button3D";
import { Card } from "@/app/components/ui/Card";
import { SectionHeading } from "@/app/components/ui/SectionHeading";
import { ArrowRightIcon } from "@/app/components/ui/icons";

export const metadata: Metadata = {
  title: "About IIST",
  description:
    "Indian Institute of Space Science and Technology (IIST), Valiamala, Thiruvananthapuram — India's premier space incubator established in 2007 under the Department of Space with complete backing from ISRO.",
  alternates: { canonical: "/about-iist" },
};

const pageContainer =
  "mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8";

const iistPillars = [
  {
    index: "01",
    title: "Asia's First Space University",
    description:
      "Established in 2007 by the Department of Space, Government of India, IIST is dedicated exclusively to the study and research of outer space, aerospace engineering, avionics, and space sciences.",
  },
  {
    index: "02",
    title: "Backed by ISRO",
    description:
      "Built with complete backing from the Indian Space Research Organisation (ISRO), IIST bridges academic rigour with real flight hardware, launch vehicle design, and deep-space mission engineering.",
  },
  {
    index: "03",
    title: "Research & Think-Tank",
    description:
      "Fosters state-of-the-art R&D in propulsion, guidance & navigation, small satellites, Earth observation, and robotics — serving as a think-tank exploring new directions for the Indian Space Programme.",
  },
  {
    index: "04",
    title: "Student-Led Innovation",
    description:
      "Home to hands-on student satellite teams, aerospace & UAV clubs, and Dhanak — IIST's annual techno-cultural fest hosting Kosmodrome 2027.",
  },
];

const iistFacts = [
  { label: "Established", value: "2007" },
  { label: "Under", value: "ISRO / Dept. of Space" },
  { label: "Campus", value: "Valiamala, Thiruvananthapuram" },
  { label: "Annual Fest", value: "Dhanak 2K27 · Kosmodrome" },
];

export default function AboutIistPage() {
  return (
    <div className={pageContainer}>
      {/* Hero section matching Dhanak's "India's Space Incubator" layout */}
      <section aria-labelledby="iist-hero-heading" data-hud="ABOUT THE INSTITUTION">
        <div className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr] lg:gap-12">
          <div>
            <div className="flex items-center gap-3">
              <span className="inline-flex size-12 items-center justify-center overflow-hidden rounded-full border border-primary/50 bg-white p-0.5 shadow-[0_0_24px_rgba(56,189,248,0.28)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logos/iist-logo.jpg"
                  alt="Indian Institute of Space Science and Technology (IIST) Emblem"
                  className="size-full rounded-full object-contain"
                />
              </span>
              <span className="font-mono text-xs font-semibold uppercase tracking-[0.22em] text-accent">
                About the Institution
              </span>
            </div>

            <h1
              id="iist-hero-heading"
              className="display-title mt-6 text-[clamp(2.2rem,5.2vw,3.8rem)] font-extrabold uppercase leading-[1.02] tracking-tight text-foreground"
            >
              India&apos;s Space{" "}
              <span className="block text-accent">Incubator</span>
            </h1>

            <p className="mt-6 text-base leading-relaxed text-muted sm:text-lg">
              The Indian Institute of Space Science and Technology (IIST) is
              India&apos;s premier incubator for future leaders in space science,
              technology, and engineering.
            </p>

            <p className="mt-4 text-base leading-relaxed text-muted">
              The institute is committed to excellence in teaching, learning, and
              research. IIST fosters state-of-the-art research and development in
              space studies and provides a think-tank to explore new directions
              for the Indian Space Programme.
            </p>

            <blockquote className="mt-6 border-l-2 border-accent pl-4 text-sm italic leading-relaxed text-foreground/90">
              Established in 2007 by the Dept. of Space with complete backing
              from ISRO.
            </blockquote>

            <dl className="mt-7 grid gap-3 sm:grid-cols-2">
              {iistFacts.map((fact) => (
                <div
                  key={fact.label}
                  className="rounded-xl border border-border bg-surface/80 p-4"
                >
                  <dt className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-accent">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 text-base font-semibold text-foreground">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>

            <div className="mt-8 flex flex-wrap gap-3">
              <Button3D href="/register" data-cursor="LAUNCH">
                Register for Kosmodrome
                <ArrowRightIcon className="size-4" />
              </Button3D>
              <a
                href="https://www.iist.ac.in"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-md border border-border bg-surface px-4 py-2.5 font-mono text-xs uppercase tracking-[0.14em] text-foreground transition-colors hover:border-primary hover:text-primary"
              >
                Visit iist.ac.in ↗
              </a>
            </div>
          </div>

          <Reveal delay={100}>
            <BeamBorder className="rounded-2xl">
              <div className="relative overflow-hidden rounded-2xl border border-border bg-surface shadow-[var(--elev-2)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/iist-campus.jpg"
                  alt="IIST Campus at Valiamala, Thiruvananthapuram"
                  className="h-[26rem] w-full object-cover sm:h-[31rem]"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/55 to-transparent p-5">
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <p className="font-mono text-[0.625rem] uppercase tracking-[0.18em] text-accent">
                        Valiamala · Thiruvananthapuram
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-white">
                        IIST Campus, Kerala
                      </p>
                    </div>
                    <a
                      href="https://www.iist.ac.in"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="rounded-full border border-white/25 bg-black/60 px-3.5 py-1.5 font-mono text-[0.625rem] uppercase tracking-[0.16em] text-white backdrop-blur transition-colors hover:border-accent hover:text-accent"
                    >
                      IIST.AC.IN ›
                    </a>
                  </div>
                </div>
              </div>
            </BeamBorder>
          </Reveal>
        </div>
      </section>

      {/* Four pillars */}
      <section className="mt-20" aria-labelledby="iist-pillars-heading" data-hud="MISSION PILLARS">
        <SectionHeading
          id="iist-pillars-heading"
          eyebrow="Space Education & Research"
          title="Built for the Indian Space Programme"
          description="From undergraduate aerospace and avionics programmes to CubeSats, sounding rockets, and national space hackathons."
        />
        <SpotlightGroup className="mt-8 grid gap-4 md:grid-cols-2">
          {iistPillars.map((pillar, index) => (
            <Reveal key={pillar.title} delay={index * 70} className="h-full">
              <TiltCard spotlight className="h-full rounded-xl">
                <Card className="h-full hover:border-border-strong">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-medium text-primary">
                      {pillar.index}
                    </span>
                    <Badge tone="primary">IIST</Badge>
                  </div>
                  <h2 className="mt-3 text-lg font-semibold tracking-tight text-foreground">
                    {pillar.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {pillar.description}
                  </p>
                </Card>
              </TiltCard>
            </Reveal>
          ))}
        </SpotlightGroup>
      </section>

      {/* Dhanak & Kosmodrome connection */}
      <section className="mt-16">
        <SpotlightTile className="rounded-2xl border border-border bg-surface p-6 sm:p-10">
          <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
            <div className="flex items-center gap-4">
              <span className="inline-flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-accent/50 bg-white p-1 shadow-[0_0_24px_rgba(249,115,22,0.28)]">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logos/kosmodrome-logo.jpg"
                  alt="Dhanak 2K27 / Kosmodrome Logo"
                  className="size-full rounded-full object-contain"
                />
              </span>
              <div>
                <p className="font-mono text-[0.65rem] uppercase tracking-[0.18em] text-accent">
                  Dhanak 2K27 · IIST Thiruvananthapuram
                </p>
                <h2 className="mt-1 text-xl font-semibold text-foreground sm:text-2xl">
                  Kosmodrome 2027 — Hosted at IIST
                </h2>
                <p className="mt-1 max-w-2xl text-sm leading-relaxed text-muted">
                  Kosmodrome brings student innovators from across India into
                  IIST&apos;s space-engineering ecosystem for 48 hours of sealed,
                  auditable mission challenges on 16–17 January 2027.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-3">
              <Button3D href="/about" variant="secondary">
                About Kosmodrome
              </Button3D>
              <Button3D href="/sponsors" variant="secondary">
                Our Sponsors
              </Button3D>
            </div>
          </div>
        </SpotlightTile>
      </section>
    </div>
  );
}
