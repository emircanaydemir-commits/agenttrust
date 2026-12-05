import type { CSSProperties } from "react";
import type { StoryStep } from "./content";
import styles from "./landing.module.css";
import { CheckIcon, NoSymbolIcon, ShieldCheckIcon, XMarkIcon } from "@heroicons/react/24/solid";

const index = (i: number) => ({ "--i": i }) as CSSProperties;

const conditionFields = ["Amount (USDC)", "Max price (USDC/ETH)", "Risk profile", "Max slippage"];
const agentRows = ["Market", "Risk", "Cost"];
const vaultLimits = ["Per-trade limit", "Daily limit", "Max price", "Slippage", "Expiry"];

/**
 * One illustration per story step. These are drawings of the flow, not results: they show
 * no prices, amounts or outcomes of a real trade.
 */
export function StoryScene({ id }: { id: StoryStep["id"] }) {
  if (id === 1) {
    return (
      <div className="flex h-full flex-col justify-center gap-3">
        {conditionFields.map((label, i) => (
          <div key={label} className={styles.field} style={index(i)}>
            <span className="text-sm font-medium">{label}</span>
            <span className={styles.fieldBar} style={index(i)} />
          </div>
        ))}
      </div>
    );
  }

  if (id === 2) {
    return (
      <div className="relative flex h-full flex-col justify-center gap-3 overflow-hidden">
        <span className={styles.scan} />
        {agentRows.map((name, i) => (
          <div key={name} className={styles.voteRow}>
            <span className="font-semibold">{name} agent</span>
            <span className="text-xs text-base-content/70">one question</span>
            <span className={styles.voteLamp} style={index(i)}>
              <CheckIcon className="h-4 w-4" />
            </span>
          </div>
        ))}
      </div>
    );
  }

  if (id === 3) {
    return (
      <div className="flex h-full flex-col justify-center gap-6">
        <div className="flex items-center gap-3">
          <span className="rounded-full bg-vote-yes px-3 py-1.5 text-sm font-semibold text-vote-yes-content">
            Risk yes
          </span>
          <span className="text-lg font-bold">+</span>
          <span className="rounded-full bg-vote-yes px-3 py-1.5 text-sm font-semibold text-vote-yes-content">
            Cost yes
          </span>
          <span className={styles.wire} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className={`${styles.verdict} rounded-2xl border border-success bg-vote-yes p-4 text-vote-yes-content`}>
            <CheckIcon className="h-6 w-6" />
            <p className="m-0 mt-2 text-lg font-bold">Proposed</p>
            <p className="m-0 text-sm">Both said yes</p>
          </div>
          <div className={`${styles.verdictAlt} rounded-2xl border border-error bg-vote-no p-4 text-vote-no-content`}>
            <XMarkIcon className="h-6 w-6" />
            <p className="m-0 mt-2 text-lg font-bold">No trade</p>
            <p className="m-0 text-sm">Any no, or missing data</p>
          </div>
        </div>
      </div>
    );
  }

  if (id === 4) {
    return (
      <div className="flex h-full items-center gap-3">
        <div className="flex w-2/5 flex-col items-end gap-2">
          <span
            className={`${styles.attempt} rounded-xl border border-base-300 bg-base-100 px-3 py-2 text-sm font-medium`}
          >
            Over-limit trade →
          </span>
          <span
            className={`${styles.blockedTag} inline-flex items-center gap-1 rounded-full bg-vote-no px-3 py-1 text-sm font-bold text-vote-no-content`}
          >
            <NoSymbolIcon className="h-4 w-4" /> Blocked
          </span>
        </div>
        <div className={`${styles.vault} flex-1 p-4`}>
          <p className="m-0 flex items-center gap-2 font-bold">
            <ShieldCheckIcon className="h-5 w-5 text-primary" /> TradeVault
          </p>
          <ul className="m-0 mt-3 list-none space-y-1.5 p-0 text-sm">
            {vaultLimits.map(limit => (
              <li key={limit} className="flex items-center gap-2">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                {limit}
              </li>
            ))}
          </ul>
        </div>
      </div>
    );
  }

  return (
    <div className="flex h-full flex-col justify-center gap-4">
      <div className="rounded-2xl border border-base-300 bg-base-100 p-4">
        <p className="m-0 text-sm text-base-content/70">Manual</p>
        <svg viewBox="0 0 220 60" className="mt-1 h-14 w-full text-primary" fill="none" aria-hidden="true">
          <path
            className={styles.signature}
            d="M6 44c14-30 24-34 26-14s8 22 18 2 14-22 18-4 10 18 20 0 16-18 22-2 12 14 24-4 20-14 30 2 18 10 44-6"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
          />
        </svg>
        <p className="m-0 font-semibold">You approve and sign</p>
      </div>
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-base-300 bg-base-100 p-4">
        <div>
          <p className="m-0 text-sm text-base-content/70">Autonomous</p>
          <p className="m-0 font-semibold">Agent policy</p>
        </div>
        <span className="rounded-full border border-error px-3 py-1.5 text-sm font-semibold text-error">Revoke</span>
      </div>
    </div>
  );
}
