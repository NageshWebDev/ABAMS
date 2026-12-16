"use client";

import { Figtree, Syne } from "next/font/google";

const display = Syne({
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  variable: "--font-home-display",
});

const body = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-home-body",
});

/**
 * Visual product home — brand + story on the builder canvas (no photos / CTAs).
 */
export default function HomePage() {
  return (
    <div
      className={`${display.variable} ${body.variable} home-page relative min-h-screen overflow-x-hidden text-[var(--home-paper)]`}
    >
      {/* ── Hero: canvas stage with artboard ── */}
      <section className="home-stage relative flex min-h-screen flex-col overflow-hidden lg:flex-row lg:items-stretch">
        {/* Brand copy */}
        <div className="relative z-10 flex w-full flex-col justify-end px-8 pb-14 pt-8 sm:px-12 lg:w-[44%] lg:max-w-xl lg:justify-center lg:pb-0 lg:pl-20">
          <h1 className="home-fade-2 max-w-[12ch] font-[family-name:var(--font-home-display)] text-[clamp(2.75rem,6vw,4.75rem)] font-bold leading-[0.95] tracking-[-0.04em] text-[var(--home-ink)]">
            Asset Builder
          </h1>
          <p className="home-fade-3 mt-5 max-w-md font-[family-name:var(--font-home-body)] text-[15px] leading-relaxed text-[var(--home-copy)] sm:text-base">
            A visual workspace for marketing creatives — emails, banners,
            flyers, and infographics — built as layered documents you can
            preview and ship.
          </p>
        </div>

        {/* Artboard — fills the empty stage */}
        <div className="relative flex min-h-[52vh] flex-1 items-center justify-center px-6 pt-16 lg:min-h-0 lg:px-10 lg:pt-0">
          <div
            aria-hidden
            className="home-fade-art relative aspect-[3/4] w-full max-w-[420px] rounded-sm border border-[var(--home-board-line)] bg-[var(--home-board)] shadow-[var(--home-shadow)]"
          >
            {/* type color strip — matches Email card */}
            <div
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            {/* chrome bar */}
            <div className="flex h-8 items-center gap-1.5 border-b border-[var(--home-line)] px-3 pt-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="ml-2 font-[family-name:var(--font-home-body)] text-[10px] tracking-wide text-[var(--home-mist)]">
                email · untitled
              </span>
            </div>
            {/* mock layers */}
            <div className="absolute inset-x-5 top-12 bottom-5 flex flex-col gap-3">
              <div
                className="h-14 rounded-sm"
                style={{
                  background:
                    "linear-gradient(135deg, color-mix(in srgb, var(--app-accent) 33%, transparent), color-mix(in srgb, var(--app-accent) 9%, transparent))",
                }}
              />
              <div className="space-y-2 px-1">
                <div className="h-2.5 w-[72%] rounded-sm bg-[var(--home-ghost)]" />
                <div className="h-2 w-full rounded-sm bg-[var(--home-ghost-soft)]" />
                <div className="h-2 w-[88%] rounded-sm bg-[var(--home-ghost-soft)]" />
                <div className="h-2 w-[64%] rounded-sm bg-[var(--home-ghost-soft)]" />
              </div>
              <div className="mt-1 h-24 rounded-sm border border-dashed border-[var(--home-board-line)] bg-[var(--home-ghost-soft)]" />
              <div className="mt-auto flex justify-center pb-1">
                <div
                  className="h-8 w-28 rounded-sm"
                  style={{ backgroundColor: "var(--app-accent)" }}
                />
              </div>
            </div>
            {/* selection */}
            <span
              className="absolute -left-1 -top-1 h-2.5 w-2.5"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -right-1 -top-1 h-2.5 w-2.5"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -bottom-1 -left-1 h-2.5 w-2.5"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -bottom-1 -right-1 h-2.5 w-2.5"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            {/* secondary ghost frame */}
            <div className="absolute -right-10 top-10 -z-10 hidden h-[70%] w-[55%] rounded-sm border border-dashed border-[var(--home-line)] bg-[var(--home-ghost-soft)] sm:block" />
          </div>
        </div>
      </section>

      {/* ── Craft ── */}
      <section className="grid min-h-[70vh] border-t border-[var(--home-line)] lg:grid-cols-2">
        <div className="home-stage relative flex min-h-[42vh] items-center justify-center lg:min-h-0">
          <div
            aria-hidden
            className="relative h-[58%] w-[62%] max-w-sm rounded-sm border border-[var(--home-board-line)] bg-[var(--home-board)] shadow-[var(--home-shadow)]"
          >
            <div
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <div className="absolute left-4 top-4 h-2.5 w-[42%] rounded-sm bg-[var(--home-ghost)]" />
            <div className="absolute left-4 top-10 h-2 w-[28%] rounded-sm bg-[var(--home-ghost-soft)]" />
            <div className="absolute bottom-4 left-4 right-4 h-[46%] rounded-sm border border-dashed border-[var(--home-board-line)] bg-[var(--home-ghost-soft)]" />
            <div
              className="absolute bottom-7 right-7 h-7 w-20 rounded-sm"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -left-1 -top-1 h-2 w-2"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -right-1 -top-1 h-2 w-2"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -bottom-1 -left-1 h-2 w-2"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <span
              className="absolute -bottom-1 -right-1 h-2 w-2"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
          </div>
        </div>
        <div className="home-stage-deep flex flex-col justify-center px-8 py-16 sm:px-12 lg:px-16">
          <p className="font-[family-name:var(--font-home-body)] text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--home-mist)]">
            The craft
          </p>
          <h2 className="mt-4 max-w-[18ch] font-[family-name:var(--font-home-display)] text-[clamp(1.75rem,3.5vw,2.75rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--home-ink)]">
            Build on a live canvas
          </h2>
          <p className="mt-5 max-w-md font-[family-name:var(--font-home-body)] text-[15px] leading-relaxed text-[var(--home-copy)]">
            Arrange text, images, buttons, and backgrounds as independent
            layers. Shape each asset the way a designer thinks — not as a
            form, as a composition.
          </p>
        </div>
      </section>

      {/* ── Projects ── */}
      <section className="grid min-h-[70vh] border-t border-[var(--home-line)] lg:grid-cols-2">
        <div className="home-stage-deep order-2 flex flex-col justify-center px-8 py-16 sm:px-12 lg:order-1 lg:px-16">
          <p className="font-[family-name:var(--font-home-body)] text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--home-mist)]">
            The system
          </p>
          <h2 className="mt-4 max-w-[18ch] font-[family-name:var(--font-home-display)] text-[clamp(1.75rem,3.5vw,2.75rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--home-ink)]">
            Keep work in projects
          </h2>
          <p className="mt-5 max-w-md font-[family-name:var(--font-home-body)] text-[15px] leading-relaxed text-[var(--home-copy)]">
            Campaigns live as folders and packages. Open a package, edit in
            the Builder, return to the same place — a lightweight alternative
            to heavy enterprise asset systems.
          </p>
        </div>
        <div className="home-stage relative order-1 flex min-h-[42vh] items-center justify-center lg:order-2 lg:min-h-0">
          <div aria-hidden className="relative h-[52%] w-[58%] max-w-sm">
            <div className="absolute inset-0 translate-x-5 translate-y-5 rounded-sm border border-[var(--home-line)] bg-[var(--home-ghost-soft)]" />
            <div className="absolute inset-0 translate-x-2.5 translate-y-2.5 rounded-sm border border-[var(--home-dash)] bg-[var(--home-ghost-soft)]" />
            <div className="absolute inset-0 rounded-sm border border-[var(--home-board-line)] bg-[var(--home-board-alt)] shadow-[var(--home-shadow)]">
              <div
                className="absolute inset-x-0 top-0 h-1"
                style={{ backgroundColor: "var(--app-accent)" }}
              />
              <div className="absolute left-5 top-5 space-y-2.5">
                <div className="h-2 w-24 rounded-sm bg-[var(--home-ghost)]" />
                <div className="h-2 w-16 rounded-sm bg-[var(--home-ghost-soft)]" />
                <div className="h-2 w-20 rounded-sm bg-[var(--home-ghost-soft)]" />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Types ── */}
      <section className="home-stage relative overflow-hidden border-y border-[var(--home-line)] py-20">
        <div className="relative px-8 sm:px-12 lg:px-16">
          <p className="font-[family-name:var(--font-home-body)] text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--home-mist)]">
            What we make
          </p>
          <ul className="home-type-marquee mt-10 flex flex-wrap items-baseline gap-x-8 gap-y-4 font-[family-name:var(--font-home-display)] text-[clamp(2rem,5vw,3.75rem)] font-bold tracking-[-0.03em]">
            <li>Email</li>
            <li className="text-[var(--home-sep)]" aria-hidden>
              ·
            </li>
            <li>Banner</li>
            <li className="text-[var(--home-sep)]" aria-hidden>
              ·
            </li>
            <li>Infographic</li>
            <li className="text-[var(--home-sep)]" aria-hidden>
              ·
            </li>
            <li>Flyer</li>
            <li className="text-[var(--home-sep)]" aria-hidden>
              ·
            </li>
            <li>Social Card</li>
            <li className="text-[var(--home-sep)]" aria-hidden>
              ·
            </li>
            <li>HTML</li>
          </ul>
        </div>
      </section>

      {/* ── Export ── */}
      <section className="home-stage relative flex min-h-[65vh] flex-col justify-end overflow-hidden lg:flex-row lg:items-center">
        <div className="relative flex min-h-[36vh] flex-1 items-center justify-center px-8 pt-12 lg:min-h-0 lg:pt-0">
          <div
            aria-hidden
            className="relative h-[220px] w-full max-w-md rounded-sm border border-[var(--home-board-line)] bg-[var(--home-board)] shadow-[var(--home-shadow)] sm:h-[260px]"
          >
            <div
              className="absolute inset-x-0 top-0 h-1"
              style={{ backgroundColor: "var(--app-accent)" }}
            />
            <div className="flex h-8 items-center gap-1.5 border-b border-[var(--home-line)] px-3 pt-1">
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="h-1.5 w-1.5 rounded-full bg-[var(--home-chrome)]" />
              <span className="ml-2 font-[family-name:var(--font-home-body)] text-[10px] text-[var(--home-mist)]">
                preview
              </span>
            </div>
            <div
              className="absolute inset-x-5 bottom-5 top-12 rounded-sm"
              style={{
                background:
                  "linear-gradient(180deg, color-mix(in srgb, var(--app-accent) 13%, transparent), transparent)",
              }}
            />
          </div>
        </div>
        <div className="relative z-10 w-full max-w-lg px-8 py-14 sm:px-12 lg:w-[44%] lg:px-16 lg:py-20">
          <p className="font-[family-name:var(--font-home-body)] text-[11px] font-semibold uppercase tracking-[0.2em] text-[var(--home-mist)]">
            The outcome
          </p>
          <h2 className="mt-4 font-[family-name:var(--font-home-display)] text-[clamp(1.75rem,3.5vw,2.75rem)] font-bold leading-[1.1] tracking-[-0.03em] text-[var(--home-ink)]">
            Preview, then export
          </h2>
          <p className="mt-5 font-[family-name:var(--font-home-body)] text-[15px] leading-relaxed text-[var(--home-copy)]">
            See the finished creative as HTML in context, then take it out as
            the format your campaign needs — without the ceremony of a legacy
            DAM.
          </p>
        </div>
      </section>
    </div>
  );
}
