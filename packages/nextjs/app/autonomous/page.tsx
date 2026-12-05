"use client";

import { useEffect, useRef, useState } from "react";
import { erc20Abi, formatUnits, parseAbi, zeroAddress } from "viem";
import { hardhat, sepolia } from "viem/chains";
import { useAccount, useChainId, useConfig, usePublicClient, useReadContract, useWriteContract } from "wagmi";
import { getAccount } from "wagmi/actions";
import { ActivityLog } from "~~/components/agenttrust/autonomous/ActivityLog";
import { AgentIdentityBadge } from "~~/components/agenttrust/autonomous/AgentIdentityBadge";
import { AgentIdentityCard } from "~~/components/agenttrust/autonomous/AgentIdentityCard";
import { BrowserAgentCard } from "~~/components/agenttrust/autonomous/BrowserAgentCard";
import { GuardrailTest } from "~~/components/agenttrust/autonomous/GuardrailTest";
import { type PolicyDraft, PolicyForm } from "~~/components/agenttrust/autonomous/PolicyForm";
import { RunnerStatus } from "~~/components/agenttrust/autonomous/RunnerStatus";
import {
  useConfiguredAgentEns,
  useVerifiedAgentIdentity,
} from "~~/components/agenttrust/autonomous/useAgentEnsIdentity";
import { PRICE_X6_DECIMALS, USDC_DECIMALS } from "~~/lib/constants";
import { formatContractError } from "~~/lib/contract-errors";
import { normalizeEnsName } from "~~/lib/ens/agent-identity";
import { readPolicyAllowanceAtBlock } from "~~/lib/policy-allowance";
import { contracts } from "~~/utils/scaffold-eth/contract";

const policyAbi = parseAbi([
  "struct AgentPolicy { address agent; uint256 maxAmountPerTrade; uint256 dailyLimit; uint256 maxUsdcPerEthX6; uint16 maxSlippageBps; uint64 validUntil; }",
  "function setAgentPolicy(AgentPolicy policy)",
  "function revokeAgent()",
  "function policies(address user) view returns (address agent, uint256 maxAmountPerTrade, uint256 dailyLimit, uint256 maxUsdcPerEthX6, uint16 maxSlippageBps, uint64 validUntil)",
  "function USDC() view returns (address)",
]);

export default function AutonomousPage() {
  const { address } = useAccount();
  const chainId = useChainId();
  const config = useConfig();
  const client = usePublicClient({ chainId });
  const { writeContractAsync } = useWriteContract();
  const vault =
    chainId === hardhat.id || chainId === sepolia.id ? contracts?.[chainId]?.TradeVault?.address : undefined;
  const context = `${chainId}:${address ?? ""}:${vault ?? ""}`;
  const [approved, setApproved] = useState<{ context: string; draft: PolicyDraft; blockNumber: bigint } | null>(null);
  const [feedback, setFeedback] = useState<{ context: string; text: string; error: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [formEnsName, setFormEnsName] = useState<string | null>(null);
  const [savedEnsName, setSavedEnsName] = useState<string | null>(null);
  const configuredEnsName = useConfiguredAgentEns();
  const running = useRef(false);

  const {
    data: policy,
    error: readError,
    refetch,
  } = useReadContract({
    abi: policyAbi,
    address: vault,
    chainId,
    functionName: "policies",
    args: address ? [address] : undefined,
    query: { enabled: Boolean(vault && address), retry: false },
  });

  const ready = Boolean(address && vault && client && policy);
  const configured = Boolean(policy && policy[0] !== zeroAddress);
  const ensStorageKey =
    configured && address && policy
      ? `agenttrust:ens:${chainId}:${address.toLowerCase()}:${policy[0].toLowerCase()}`
      : null;

  useEffect(() => {
    if (!ensStorageKey) {
      setSavedEnsName(null);
      return;
    }
    try {
      const stored = window.localStorage.getItem(ensStorageKey);
      setSavedEnsName(stored ? normalizeEnsName(stored) : null);
    } catch {
      setSavedEnsName(null);
    }
  }, [ensStorageKey]);

  const candidateEnsName = formEnsName ?? savedEnsName ?? configuredEnsName;
  const { identity: policyAgentIdentity } = useVerifiedAgentIdentity(
    configured && policy ? policy[0] : undefined,
    candidateEnsName,
  );
  const activeEnsName = policyAgentIdentity?.name ?? candidateEnsName;
  const activeVerificationStatus = policyAgentIdentity ? policyAgentIdentity.status : null;
  const approval = approved?.context === context ? approved : null;
  const message = feedback?.context === context ? feedback : null;

  function checkWallet() {
    const connection = getAccount(config);
    if (connection.address !== address || connection.chainId !== chainId) {
      throw new Error("The wallet account or network changed. Review the policy on the current network.");
    }
  }

  async function run(action: () => Promise<void>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setFeedback(null);
    try {
      await action();
    } catch (error) {
      setFeedback({ context, text: formatContractError(error), error: true });
    } finally {
      running.current = false;
      setBusy(false);
    }
  }

  async function approve(draft: PolicyDraft) {
    if (!ready || !address || !vault || !client || configured) return;
    await run(async () => {
      const current = await client.readContract({
        address: vault,
        abi: policyAbi,
        functionName: "policies",
        args: [address],
      });
      if (current[0] !== zeroAddress) throw new Error("Revoke the existing policy before approving a new budget.");
      const token = await client.readContract({ address: vault, abi: policyAbi, functionName: "USDC" });
      checkWallet();
      const hash = await writeContractAsync({
        address: token,
        abi: erc20Abi,
        functionName: "approve",
        args: [vault, draft.budget],
        account: address,
        chainId,
      });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The USDC approval reverted.");
      const allowance = await readPolicyAllowanceAtBlock(
        blockNumber =>
          client.readContract({
            address: token,
            abi: erc20Abi,
            functionName: "allowance",
            args: [address, vault],
            blockNumber,
          }),
        receipt.blockNumber,
      );
      if (allowance !== draft.budget) throw new Error("The confirmed USDC allowance does not match the policy budget.");
      checkWallet();
      setApproved({ context, draft, blockNumber: receipt.blockNumber });
      setFeedback({ context, text: "USDC allowance confirmed. Sign the policy to authorize the agent.", error: false });
    });
  }

  async function setPolicy() {
    if (!ready || !address || !vault || !client || !approval || configured) return;
    const { draft: savedDraft } = approval;
    await run(async () => {
      if (savedDraft.policy.validUntil <= BigInt(Math.floor(Date.now() / 1000))) {
        setApproved(null);
        throw new Error("The policy expired before signing. Choose a new expiry.");
      }
      const [current, token] = await Promise.all([
        client.readContract({ address: vault, abi: policyAbi, functionName: "policies", args: [address] }),
        client.readContract({ address: vault, abi: policyAbi, functionName: "USDC" }),
      ]);
      if (current[0] !== zeroAddress) {
        await refetch();
        throw new Error("Revoke the existing policy before setting a new one.");
      }
      const head = await client.getBlockNumber({ cacheTime: 0 });
      if (head < approval.blockNumber) {
        throw new Error(
          "The network is still catching up to the approval. Wait briefly and try setting the policy again.",
        );
      }
      const allowance = await readPolicyAllowanceAtBlock(
        blockNumber =>
          client.readContract({
            address: token,
            abi: erc20Abi,
            functionName: "allowance",
            args: [address, vault],
            blockNumber,
          }),
        head,
      );
      if (allowance !== savedDraft.budget) {
        setApproved(null);
        throw new Error("USDC allowance changed. Approve the exact budget again before setting the policy.");
      }
      checkWallet();
      const hash = await writeContractAsync({
        address: vault,
        abi: policyAbi,
        functionName: "setAgentPolicy",
        args: [savedDraft.policy],
        account: address,
        chainId,
      });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The policy transaction reverted.");
      if (savedDraft.agentEnsName) {
        const key = `agenttrust:ens:${chainId}:${address.toLowerCase()}:${savedDraft.policy.agent.toLowerCase()}`;
        try {
          window.localStorage.setItem(key, savedDraft.agentEnsName);
        } catch {
          // Ignore storage quota / privacy mode errors.
        }
        setSavedEnsName(savedDraft.agentEnsName);
      }
      setApproved(null);
      await refetch();
      setFeedback({ context, text: "Agent policy confirmed onchain.", error: false });
    });
  }

  async function revoke() {
    if (!ready || !address || !vault || !client || !configured) return;
    await run(async () => {
      checkWallet();
      const hash = await writeContractAsync({
        address: vault,
        abi: policyAbi,
        functionName: "revokeAgent",
        account: address,
        chainId,
      });
      const receipt = await client.waitForTransactionReceipt({ hash });
      if (receipt.status !== "success") throw new Error("The revoke transaction reverted.");
      if (ensStorageKey) {
        try {
          window.localStorage.removeItem(ensStorageKey);
        } catch {
          // Ignore storage errors.
        }
      }
      setSavedEnsName(null);
      setApproved(null);
      await refetch();
      setFeedback({ context, text: "Agent policy revoked onchain.", error: false });
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-8">
      <header>
        <h1 className="text-3xl font-bold">Autonomous policy</h1>
        <p>Set the USDC budget and limits TradeVault applies when your agent trades.</p>
      </header>
      {!address && <p>Connect your wallet to manage an agent policy.</p>}
      {address && !vault && <p>TradeVault is unavailable on this network.</p>}
      {address && vault && readError && <p role="alert">Policy could not be read on this deployment.</p>}
      {policy && (
        <section aria-label="Onchain policy" className="rounded border border-base-300 bg-base-100 p-4">
          <h2 className="font-semibold">Onchain policy</h2>
          {configured ? (
            <dl className="grid gap-2 break-words text-sm sm:grid-cols-2">
              <div>
                <dt>Agent</dt>
                <dd>
                  <AgentIdentityBadge agent={policy[0]} identity={policyAgentIdentity} />
                </dd>
              </div>
              <div>
                <dt>Per trade</dt>
                <dd>{formatUnits(policy[1], USDC_DECIMALS)} USDC</dd>
              </div>
              <div>
                <dt>Daily limit</dt>
                <dd>{formatUnits(policy[2], USDC_DECIMALS)} USDC</dd>
              </div>
              <div>
                <dt>Maximum price</dt>
                <dd>{formatUnits(policy[3], PRICE_X6_DECIMALS)} USDC/ETH</dd>
              </div>
              <div>
                <dt>Maximum slippage</dt>
                <dd>{formatUnits(BigInt(policy[4]), 2)}%</dd>
              </div>
              <div>
                <dt>Expiry (Unix seconds)</dt>
                <dd>{policy[5].toString()}</dd>
              </div>
            </dl>
          ) : (
            <p>No agent policy configured.</p>
          )}
        </section>
      )}
      <RunnerStatus candidateEnsName={candidateEnsName} />
      <AgentIdentityCard
        ensName={activeEnsName}
        verificationStatus={activeVerificationStatus}
        agentAddress={configured && policy ? policy[0] : null}
        userAddress={address}
      />
      <BrowserAgentCard vault={vault} />
      <GuardrailTest />
      <p className="m-0 text-sm" role="note">
        Manual USDC approvals share this allowance and can change the autonomous budget.
      </p>
      <PolicyForm
        busy={busy}
        disabled={!ready || configured}
        canSet={Boolean(approval)}
        onApprove={approve}
        onSet={setPolicy}
        onEdit={() => {
          setApproved(null);
          setFeedback(null);
        }}
        onError={text => setFeedback({ context, text, error: true })}
        onResolvedEnsName={setFormEnsName}
      />
      <section aria-label="Revoke agent policy" className="rounded border border-base-300 bg-base-100 p-4">
        <button
          className="btn btn-error btn-outline"
          type="button"
          disabled={!ready || !configured || busy}
          onClick={revoke}
        >
          Revoke agent
        </button>
        <p className="mb-0 text-sm">
          Revoking the policy removes agent authority. The token allowance remains with TradeVault.
        </p>
      </section>
      <ActivityLog chainId={chainId} />
      {message && <p role={message.error ? "alert" : "status"}>{message.text}</p>}
    </div>
  );
}
