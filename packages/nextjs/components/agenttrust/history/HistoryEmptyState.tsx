"use client";

import Link from "next/link";
import { ClockIcon } from "@heroicons/react/24/outline";
import { type HistoryEmptyKind, historyEmptyState } from "~~/components/agenttrust/history/empty-state";
import { RainbowKitCustomConnectButton } from "~~/components/scaffold-eth";

/** Centred empty-state box for the History tab. Shows no sample rows. */
export function HistoryEmptyState({ kind }: { kind: HistoryEmptyKind }) {
  const copy = historyEmptyState(kind);
  return (
    <section
      aria-label={copy.title}
      className="card border border-base-300 bg-base-100 px-6 py-12 text-center sm:py-16"
    >
      <div className="mx-auto flex max-w-md flex-col items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-secondary text-secondary-content">
          <ClockIcon className="h-6 w-6" aria-hidden="true" />
        </span>
        <h2 className="m-0 text-xl font-semibold">{copy.title}</h2>
        <p className="m-0 text-base-content/80">{copy.body}</p>
        <div className="mt-2 flex flex-wrap justify-center gap-2">
          {copy.action === "connect" ? (
            <RainbowKitCustomConnectButton />
          ) : (
            <>
              <Link href="/manual" className="btn btn-sm btn-primary">
                Trade manually
              </Link>
              <Link href="/autonomous" className="btn btn-sm btn-outline">
                Set up the agent
              </Link>
            </>
          )}
        </div>
      </div>
    </section>
  );
}
