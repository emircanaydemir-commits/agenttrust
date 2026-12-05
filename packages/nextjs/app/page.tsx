import type { CSSProperties } from "react";
import Link from "next/link";
import type { NextPage } from "next";
import { ArrowRightIcon, CheckCircleIcon, NoSymbolIcon, ShieldCheckIcon } from "@heroicons/react/24/solid";
import { LandingShell } from "~~/components/agenttrust/landing/LandingShell";
import { StoryScene } from "~~/components/agenttrust/landing/StoryScene";
import {
  APP_HREF,
  LIMITATIONS_HREF,
  POLICY_HREF,
  agents,
  decisionRules,
  facts,
  guardrails,
  hero,
  modes,
  story,
} from "~~/components/agenttrust/landing/content";
import styles from "~~/components/agenttrust/landing/landing.module.css";

const agentPaths = {
  market: "M4 20V12h4v8m2 0V8h4v12m2 0V4h4v16",
  risk: "M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11Zm-3-11 2 2 4-4",
  cost: "M4 6c0-5 16-5 16 0S4 11 4 6Zm0 0v12c0 5 16 5 16 0V6M4 12c0 5 16 5 16 0",
} as const;

const AgentGlyph = ({ agent, className }: { agent: keyof typeof agentPaths; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
    className={className}
  >
    <path d={agentPaths[agent]} />
  </svg>
);

const delay = (ms: number) => ({ "--reveal-delay": `${ms}ms` }) as CSSProperties;
const angle = (deg: number) => ({ "--angle": `${deg}deg` }) as CSSProperties;

const Landing: NextPage = () => {
  const [titleStart, titleEnd] = [hero.title.replace(/ every trade\.$/, ""), "every trade."];

  return (
    <LandingShell>
      {/* ── Hero ── */}
      <section
        data-section="hero"
        className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 lg:grid-cols-2 lg:py-24"
      >
        <div className={styles.heroText}>
          <p className="m-0 inline-flex items-center gap-2 rounded-full border border-base-300 bg-base-100/70 px-3 py-1 text-sm font-medium">
            <span className="h-2 w-2 rounded-full bg-success" /> {hero.eyebrow}
          </p>
          <h1 className="m-0 mt-5 text-4xl font-extrabold leading-tight tracking-tight sm:text-6xl">
            {titleStart} <span className={styles.gradientText}>{titleEnd}</span>
          </h1>
          <p className="m-0 mt-5 max-w-xl text-lg text-base-content/80">{hero.body}</p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href={APP_HREF} className={`${styles.glow} btn btn-primary btn-lg`}>
              {hero.primaryCta} <ArrowRightIcon className="h-5 w-5" />
            </Link>
            <Link href={POLICY_HREF} className="btn btn-outline btn-lg">
              {hero.secondaryCta}
            </Link>
          </div>
          <ul className="m-0 mt-8 flex list-none flex-wrap gap-x-5 gap-y-2 p-0 text-sm text-base-content/70">
            {facts.map(fact => (
              <li key={fact} className="flex items-center gap-1.5">
                <CheckCircleIcon className="h-4 w-4 text-success" /> {fact}
              </li>
            ))}
          </ul>
        </div>

        <div className={styles.orbit} aria-hidden="true">
          <span className={styles.ring} />
          <span className={`${styles.ring} ${styles.ringInner}`} />
          <span className={styles.pulse} />
          <span className={styles.pulse} />
          <span className={styles.pulse} />
          <div className={styles.core}>
            <ShieldCheckIcon className="h-1/2 w-1/2" />
          </div>
          <div className={styles.track}>
            {agents.map((a, i) => (
              <div key={a.agent} className={styles.satellite} style={angle(i * 120)}>
                <div className={styles.satelliteBody}>
                  <AgentGlyph agent={a.agent} className="h-6 w-6 text-primary" />
                  {a.name.replace(" agent", "")}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ── Scroll story ── */}
      <section data-section="story" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div data-reveal className="max-w-2xl">
          <p className="m-0 text-sm font-semibold uppercase tracking-widest text-primary">How it works</p>
          <h2 className="m-0 mt-2 text-3xl font-bold sm:text-4xl">From your conditions to a signed trade</h2>
        </div>

        <div className="mt-10 grid gap-10 lg:grid-cols-2">
          <ol className="relative m-0 list-none p-0">
            <span className={styles.rail} aria-hidden="true" />
            {story.map(step => (
              <li
                key={step.id}
                data-story-step={step.id}
                className={`${styles.step} relative flex gap-5 pb-10 lg:min-h-[62vh] lg:items-center lg:pb-0`}
              >
                <span className={`${styles.stepDot} relative z-10 shrink-0`}>{step.id}</span>
                <div className="min-w-0 flex-1">
                  <h3 className="m-0 text-2xl font-bold">{step.title}</h3>
                  <p className="m-0 mt-2 text-base-content/80">{step.body}</p>
                  {/* Small screens get the illustration inline, under its step. */}
                  <div className={`${styles.glass} mt-5 p-4 lg:hidden`} aria-hidden="true">
                    <div className="relative min-h-56">
                      <StoryScene id={step.id} />
                    </div>
                  </div>
                </div>
              </li>
            ))}
          </ol>

          <div className="hidden lg:block" aria-hidden="true">
            <div className={`${styles.glass} sticky top-24 p-6 shadow-xl`}>
              <div className="flex items-center justify-between text-sm">
                <span className="font-semibold">AgentTrust flow</span>
                <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-semibold text-secondary-content">
                  Illustration
                </span>
              </div>
              <div className={`${styles.progress} mt-4`}>
                <span className={styles.progressFill} />
              </div>
              <div className={`${styles.stage} mt-6`}>
                {story.map(step => (
                  <div key={step.id} className={styles.scene} data-scene-id={step.id}>
                    <StoryScene id={step.id} />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Agents ── */}
      <section data-section="agents" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div data-reveal className="max-w-2xl">
          <p className="m-0 text-sm font-semibold uppercase tracking-widest text-primary">The agents</p>
          <h2 className="m-0 mt-2 text-3xl font-bold sm:text-4xl">Three agents, three clear rules</h2>
          <p className="m-0 mt-3 text-base-content/80">
            No black box. Each agent applies one published rule and shows the numbers it used.
          </p>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-3">
          {agents.map((a, i) => (
            <article key={a.agent} data-reveal style={delay(i * 120)} className={`${styles.glass} ${styles.lift} p-6`}>
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary text-secondary-content">
                <AgentGlyph agent={a.agent} className="h-6 w-6" />
              </span>
              <h3 className="m-0 mt-4 text-xl font-bold">{a.name}</h3>
              <p className="m-0 mt-1 font-medium text-primary">{a.question}</p>
              <p className="m-0 mt-3 text-base-content/80">{a.rule}</p>
              <p className="m-0 mt-4 border-t border-base-300 pt-3 text-sm text-base-content/70">{a.source}</p>
            </article>
          ))}
        </div>
      </section>

      {/* ── Decision rule ── */}
      <section data-section="rule" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div className={`${styles.glass} grid gap-8 p-6 sm:p-10 lg:grid-cols-5`} data-reveal>
          <div className="lg:col-span-2">
            <p className="m-0 text-sm font-semibold uppercase tracking-widest text-primary">The decision</p>
            <h2 className="m-0 mt-2 text-3xl font-bold sm:text-4xl">A rule, not a vote count</h2>
            <p className="m-0 mt-3 text-base-content/80">
              The same inputs always give the same answer, and every no comes with its reason.
            </p>
          </div>
          <ol className="m-0 grid list-none gap-3 p-0 lg:col-span-3">
            {decisionRules.map((rule, i) => (
              <li
                key={rule}
                data-reveal
                style={delay(150 + i * 110)}
                className="flex gap-3 rounded-2xl border border-base-300 bg-base-100 p-4"
              >
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-primary text-sm font-bold text-primary-content">
                  {i + 1}
                </span>
                <span>{rule}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* ── Guardrails ── */}
      <section data-section="guardrails" className="py-16">
        <div data-reveal className="mx-auto max-w-7xl px-4 sm:px-6">
          <p className="m-0 text-sm font-semibold uppercase tracking-widest text-primary">On-chain guardrails</p>
          <h2 className="m-0 mt-2 text-3xl font-bold sm:text-4xl">Limits the agent cannot talk its way past</h2>
          <p className="m-0 mt-3 max-w-2xl text-base-content/80">
            These are the scenarios “Test my guardrails” simulates against your own TradeVault policy on the Autonomous
            page: {guardrails.filter(g => g.outcome === "blocked").length} that must be blocked and{" "}
            {guardrails.filter(g => g.outcome === "allowed").length} that must go through.
          </p>
        </div>
        <div className={`${styles.ticker} mt-8`} data-reveal>
          <ul className={`${styles.tickerTrack} m-0 list-none p-0`}>
            {[...guardrails, ...guardrails].map((g, i) => (
              <li
                key={i}
                aria-hidden={i >= guardrails.length ? "true" : undefined}
                className={`${styles.glass} flex items-center gap-3 px-5 py-3`}
              >
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold ${
                    g.outcome === "blocked" ? "bg-vote-no text-vote-no-content" : "bg-vote-yes text-vote-yes-content"
                  }`}
                >
                  {g.outcome === "blocked" ? (
                    <NoSymbolIcon className="h-3.5 w-3.5" />
                  ) : (
                    <CheckCircleIcon className="h-3.5 w-3.5" />
                  )}
                  {g.outcome === "blocked" ? "Blocked" : "Allowed"}
                </span>
                <span className="whitespace-nowrap font-medium">{g.attempt}</span>
              </li>
            ))}
          </ul>
        </div>
      </section>

      {/* ── Two ways to use it ── */}
      <section data-section="modes" className="mx-auto max-w-7xl px-4 py-16 sm:px-6">
        <div data-reveal className="max-w-2xl">
          <p className="m-0 text-sm font-semibold uppercase tracking-widest text-primary">Two ways to use it</p>
          <h2 className="m-0 mt-2 text-3xl font-bold sm:text-4xl">Sign it yourself, or set the limits once</h2>
        </div>
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {modes.map((mode, i) => (
            <article
              key={mode.href}
              data-reveal
              style={delay(i * 140)}
              className={`${styles.glass} ${styles.lift} flex flex-col p-6 sm:p-8`}
            >
              <h3 className="m-0 text-2xl font-bold">{mode.title}</h3>
              <p className="m-0 mt-3 flex-1 text-base-content/80">{mode.body}</p>
              <Link href={mode.href} className="btn btn-primary mt-6 self-start">
                {mode.cta} <ArrowRightIcon className="h-4 w-4" />
              </Link>
            </article>
          ))}
        </div>
      </section>

      {/* ── Close ── */}
      <section data-section="close" className="mx-auto max-w-4xl px-4 pb-24 pt-8 text-center sm:px-6">
        <div data-reveal>
          <h2 className="m-0 text-3xl font-bold sm:text-5xl">
            See why a trade is proposed, <span className={styles.gradientText}>or why it is not.</span>
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href={APP_HREF} className={`${styles.glow} btn btn-primary btn-lg`}>
              {hero.primaryCta} <ArrowRightIcon className="h-5 w-5" />
            </Link>
            <Link href={POLICY_HREF} className="btn btn-outline btn-lg">
              {hero.secondaryCta}
            </Link>
          </div>
          <p className="m-0 mx-auto mt-8 max-w-2xl text-sm text-base-content/70">
            AgentTrust is a hackathon demo on the Ethereum Sepolia testnet. It uses test tokens only and has not been
            audited.{" "}
            <a href={LIMITATIONS_HREF} target="_blank" rel="noreferrer" className="link">
              Read the known limitations
            </a>
            .
          </p>
        </div>
      </section>
    </LandingShell>
  );
};

export default Landing;
