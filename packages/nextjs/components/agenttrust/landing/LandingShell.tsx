"use client";

import { type ReactNode, useEffect, useRef } from "react";
import styles from "./landing.module.css";

/**
 * Tracks which section and which story step is in the middle of the screen and writes them to
 * data attributes on the root. The CSS module does the rest: the background blobs move and change
 * colour per section, and the sticky story panel swaps its scene per step.
 *
 * Without JavaScript nothing is hidden: `data-ready` is only set here, and the reveal styles
 * apply only when it is present.
 */
export function LandingShell({ children }: { children: ReactNode }) {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = rootRef.current;
    if (!root || typeof IntersectionObserver === "undefined") return;
    root.dataset.ready = "true";

    const reveal = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).dataset.in = "true";
          reveal.unobserve(entry.target);
        }
      },
      { threshold: 0.12 },
    );
    root.querySelectorAll("[data-reveal]").forEach(el => reveal.observe(el));

    // A thin band in the middle of the viewport decides what is "current".
    const current = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          const el = entry.target as HTMLElement;
          if (el.dataset.section) root.dataset.scene = el.dataset.section;
          if (el.dataset.storyStep) root.dataset.step = el.dataset.storyStep;
        }
      },
      { rootMargin: "-45% 0px -45% 0px" },
    );
    root.querySelectorAll("[data-section], [data-story-step]").forEach(el => current.observe(el));

    return () => {
      reveal.disconnect();
      current.disconnect();
      delete root.dataset.ready;
    };
  }, []);

  return (
    <div ref={rootRef} className={styles.root} data-scene="hero" data-step="1">
      <div className={styles.backdrop} aria-hidden="true">
        <span className={`${styles.blob} ${styles.blobA}`} />
        <span className={`${styles.blob} ${styles.blobB}`} />
        <span className={`${styles.blob} ${styles.blobC}`} />
        <span className={styles.grid} />
      </div>
      <div className={styles.content}>{children}</div>
    </div>
  );
}
