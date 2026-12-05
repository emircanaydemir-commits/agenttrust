import { afterEach, describe, expect, it } from "vitest";
import { GET } from "~~/app/api/autonomous/agent-ens/route";

describe("GET /api/autonomous/agent-ens", () => {
  const original = process.env.RUNNER_AGENT_ENS;

  afterEach(() => {
    if (original === undefined) delete process.env.RUNNER_AGENT_ENS;
    else process.env.RUNNER_AGENT_ENS = original;
  });

  it("returns null when RUNNER_AGENT_ENS is not set", async () => {
    delete process.env.RUNNER_AGENT_ENS;
    const res = GET();
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(await res.json()).toEqual({ ensName: null });
  });

  it("returns the normalized ENS name when RUNNER_AGENT_ENS is valid", async () => {
    process.env.RUNNER_AGENT_ENS = "  Agent.Example.ETH  ";
    const res = GET();
    expect(await res.json()).toEqual({ ensName: "agent.example.eth" });
  });

  it("returns null instead of echoing invalid env values", async () => {
    process.env.RUNNER_AGENT_ENS = "not-a-valid-name";
    const res = GET();
    expect(await res.json()).toEqual({ ensName: null });
  });
});
