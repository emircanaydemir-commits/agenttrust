import type { Address } from "viem";
import { describe, expect, it, vi } from "vitest";
import { RUNNER_ENS_MISMATCH_MESSAGE, assertRunnerAgentEns } from "~~/lib/autonomous/runner-ens";

const AGENT = "0x58aAb78686218ab0Df43DC5D9F6eF9428d2822D5" as Address;
const OTHER = "0x1CBA7da7EF26fA520D78f769241A884D9a90666a" as Address;

describe("assertRunnerAgentEns", () => {
  it("skips ENS lookup when RUNNER_AGENT_ENS is not configured", async () => {
    const getEnsAddress = vi.fn();
    expect(await assertRunnerAgentEns({ getEnsAddress }, undefined, AGENT)).toEqual({ checked: false });
    expect(await assertRunnerAgentEns({ getEnsAddress }, "   ", AGENT)).toEqual({ checked: false });
    expect(getEnsAddress).not.toHaveBeenCalled();
  });

  it("passes when RUNNER_AGENT_ENS resolves to the agent wallet", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(AGENT.toLowerCase());
    expect(await assertRunnerAgentEns({ getEnsAddress }, "Agent.AgentTrust.eth", AGENT)).toEqual({
      checked: true,
      name: "agent.agenttrust.eth",
      address: AGENT,
    });
  });

  it("stops before trading when RUNNER_AGENT_ENS resolves to a different wallet", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(OTHER);
    await expect(assertRunnerAgentEns({ getEnsAddress }, "agent.agenttrust.eth", AGENT)).rejects.toThrow(
      RUNNER_ENS_MISMATCH_MESSAGE,
    );
  });

  it("stops before trading when RUNNER_AGENT_ENS does not resolve", async () => {
    const getEnsAddress = vi.fn().mockResolvedValue(null);
    await expect(assertRunnerAgentEns({ getEnsAddress }, "missing.agenttrust.eth", AGENT)).rejects.toThrow(
      RUNNER_ENS_MISMATCH_MESSAGE,
    );
  });
});
