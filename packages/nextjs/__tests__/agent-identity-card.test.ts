import { describe, expect, it } from "vitest";
import { identityCardVerificationDisplay } from "~~/components/agenttrust/autonomous/AgentIdentityBadge";

describe("identityCardVerificationDisplay (T50 neutral state without policy)", () => {
  it("shows a neutral prompt instead of a 'Not verified' badge when no wallet is connected", () => {
    expect(identityCardVerificationDisplay({ verificationStatus: null, hasWallet: false, hasPolicy: false })).toEqual({
      kind: "note",
      text: "Connect a wallet to verify",
    });
  });

  it("shows a neutral prompt when connected but no policy is configured yet", () => {
    expect(identityCardVerificationDisplay({ verificationStatus: null, hasWallet: true, hasPolicy: false })).toEqual({
      kind: "note",
      text: "Set a policy to verify",
    });
  });

  it("shows a neutral checking note while verification is pending on an existing policy", () => {
    expect(
      identityCardVerificationDisplay({ verificationStatus: undefined, hasWallet: true, hasPolicy: true }),
    ).toEqual({ kind: "note", text: "Checking policy match…" });
  });

  it("keeps Verified and Name mismatch badges when verification status is known", () => {
    expect(
      identityCardVerificationDisplay({ verificationStatus: "verified", hasWallet: true, hasPolicy: true }),
    ).toEqual({ kind: "badge", label: "Verified", className: "badge-success" });

    expect(
      identityCardVerificationDisplay({ verificationStatus: "mismatch", hasWallet: true, hasPolicy: true }),
    ).toEqual({ kind: "badge", label: "Name mismatch", className: "badge-warning" });
  });
});
