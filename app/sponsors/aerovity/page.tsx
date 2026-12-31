import type { Metadata } from "next";
import { Reveal } from "@/app/components/fx/Reveal";
import { TiltCard } from "@/app/components/fx/TiltCard";
import { Badge } from "@/app/components/ui/Badge";
import { BeamBorder } from "@/app/components/ui/BeamBorder";
import { Button3D } from "@/app/components/ui/Button3D";
import { Card } from "@/app/components/ui/Card";
import { PageHeader } from "@/app/components/ui/PageHeader";
import { getLiveSiteContent } from "@/lib/site-content";

export const metadata: Metadata = {
  title: "Aerovity Advanced Systems — Track Partner",
  description:
    "Aerovity Advanced Systems joins Kosmodrome 2027 as an official Track Partner, supporting precision manufacturing, UAV hardware, and aerospace engineering tracks.",
  alternates: { canonical: "/sponsors/aerovity" },
};

const pageContainer =
  "mx-auto w-full max-w-6xl px-4 py-14 sm:px-6 sm:py-20 lg:px-8";

const highlights = [
  {
    eyebrow: "01 · Rapid Manufacturing",
    title: "In-House Precision Additive Manufacturing",
    body: "Operates a dedicated FDM workshop in Surat, Gujarat (Creality K1C, Bambu Lab P1S, and Creality SPARX i7 fleet), printing functional engineering parts in PLA+, PETG, ABS+, ASA, TPU, PC, and PA-CF.",
  },
  {
    eyebrow: "02 · Aerospace & UAV Hardware",
    title: "Payload Mounts, Sensor Holders & Jigs",
    body: "Produces custom payload and accessory mounting brackets, robotics and UAV sensor holders, drill jig guides, structural brackets, and flexible TPU gaskets tailored for hardware iteration.",
  },
  {
    eyebrow: "03 · NDA-Protected Workflow",
    title: "Private CAD Uploads & Engineering Review",
    body: "Offers instant online quoting for STL and STEP CAD files backed by NDA-protected private job workspaces and pre-print workshop engineering review.",
  },
  {
    eyebrow: "04 · Kosmodrome 2027",
    title: "Official Track Partner",
    body: "Partners with Kosmodrome 2027 to bring industry-grade aerospace and manufacturing challenges, mentorship, and technical evaluation directly to student teams across India.",
  },
];

const facts = [
  { label: "Partnership Tier", value: "Track Partner" },
  { label: "Headquarters", value: "Surat, Gujarat, India" },
  { label: "Founder & CEO", value: "Akshat Sharma" },
  { label: "Core Focus", value: "Advanced Manufacturing · UAV & Aerospace R&D" },
];

export default async function AerovityPartnerPage() {
  const { general } = await getLiveSiteContent();

  return (
    <div className={pageContainer}>
      <PageHeader
        eyebrow="Track Partner"
        title="Aerovity Advanced Systems"
        description={`Official Track Partner of Kosmodrome ${general.year} (${general.eventDatesLabel}) — bridging aerospace R&D and precision hardware prototyping.`}
      >
        <div className="flex flex-wrap gap-3">
          <Button3D href="/register" data-cursor="LAUNCH">
            Register your team
          </Button3D>
          <Button3D href="/sponsors" variant="secondary">
            ← All Sponsors
          </Button3D>
        </div>
      </PageHeader>

      <section className="mt-12" aria-labelledby="aerovity-profile" data-hud="AEROVITY ADVANCED SYSTEMS">
        <BeamBorder className="rounded-2xl">
          <div className="rounded-2xl border border-border bg-surface p-6 shadow-[var(--elev-2)] sm:p-10">
            <div className="grid gap-8 lg:grid-cols-[280px_1fr] lg:items-center">
              <div className="flex flex-col items-center justify-center rounded-xl border border-border bg-white p-6 text-center shadow-sm">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src="/logos/aerovity-logo.png"
                  alt="Aerovity Advanced Systems logo"
                  className="h-28 w-auto max-w-full object-contain"
                />
                <span className="mt-3 font-mono text-[0.625rem] uppercase tracking-[0.18em] text-neutral-600">
                  Track Partner
                </span>
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="primary">Track Partner</Badge>
                  <Badge tone="accent">Surat, Gujarat · India</Badge>
                </div>
                <h2
                  id="aerovity-profile"
                  className="mt-3 text-2xl font-bold tracking-tight text-foreground sm:text-3xl"
                >
                  Aerovity Advanced Systems LLP
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                  Aerovity Advanced Systems LLP is an Indian advanced manufacturing and aerospace
                  R&amp;D startup headquartered in Surat, Gujarat. Founded by aeronautical engineer
                  and 3× gold medalist Akshat Sharma, Aerovity empowers engineering teams,
                  robotics builders, and UAV developers with rapid, workshop-verified custom parts
                  from CAD to finished hardware.
                </p>
                <p className="mt-3 text-sm leading-relaxed text-muted sm:text-base">
                  As an official <strong className="text-foreground">Track Partner</strong> for
                  Kosmodrome {general.year}, Aerovity Advanced Systems brings real-world engineering
                  perspective to our national space hackathon, inspiring teams to design solutions
                  that are not just theoretically sound, but buildable and flight-ready.
                </p>

                <div className="mt-5 flex flex-wrap gap-3">
                  <a
                    href="https://aerovity.in"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center rounded-md border border-primary bg-primary-soft px-4 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary hover:text-primary-foreground"
                  >
                    Visit aerovity.in ↗
                  </a>
                </div>
              </div>
            </div>

            <dl className="mt-8 grid gap-3 border-t border-border/70 pt-6 sm:grid-cols-2 lg:grid-cols-4">
              {facts.map((fact) => (
                <div
                  key={fact.label}
                  className="rounded-lg border border-border bg-background/70 p-3.5"
                >
                  <dt className="font-mono text-[0.625rem] uppercase tracking-[0.14em] text-muted">
                    {fact.label}
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-foreground">
                    {fact.value}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </BeamBorder>

        <div className="mt-8 grid gap-4 md:grid-cols-2">
          {highlights.map((item, idx) => (
            <Reveal key={item.title} delay={idx * 70} className="h-full">
              <TiltCard spotlight className="h-full rounded-xl">
                <Card className="h-full hover:border-border-strong">
                  <p className="font-mono text-[0.625rem] uppercase tracking-[0.16em] text-primary">
                    {item.eyebrow}
                  </p>
                  <h3 className="mt-2 text-lg font-semibold tracking-tight text-foreground">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-muted">
                    {item.body}
                  </p>
                </Card>
              </TiltCard>
            </Reveal>
          ))}
        </div>
      </section>
    </div>
  );
}
