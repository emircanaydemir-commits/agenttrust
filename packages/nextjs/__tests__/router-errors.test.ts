import { ContractFunctionRevertedError, parseAbi } from "viem";
import { describe, expect, it } from "vitest";
import { CONTRACT_ERROR_MESSAGES, extractContractErrorName, formatContractError } from "~~/lib/contract-errors";

const abi = parseAbi(["function executeBuy((bytes32,uint256,uint256,uint256,uint16,uint256) p) returns (uint256)"]);
const revert = (reason: string) =>
  new ContractFunctionRevertedError({ abi, functionName: "executeBuy", message: reason });

describe("SwapRouter02 revert strings", () => {
  it("maps 'Too little received' to a re-analyse message", () => {
    const err = revert("Too little received");
    expect(extractContractErrorName(err)).toBe("Too little received");
    expect(formatContractError(err)).toBe(CONTRACT_ERROR_MESSAGES["Too little received"]);
    expect(formatContractError(err)).toMatch(/fresh analysis/);
  });

  it("maps 'STF' to a balance/allowance message", () => {
    const err = revert("STF");
    expect(extractContractErrorName(err)).toBe("STF");
    expect(formatContractError(err)).toBe(CONTRACT_ERROR_MESSAGES.STF);
    expect(formatContractError(err)).toMatch(/balance and allowance/);
  });

  it("also matches the strings inside plain RPC error messages", () => {
    expect(formatContractError(new Error("execution reverted: Too little received"))).toBe(
      CONTRACT_ERROR_MESSAGES["Too little received"],
    );
    expect(formatContractError(new Error("execution reverted: STF"))).toBe(CONTRACT_ERROR_MESSAGES.STF);
  });

  it("does not treat STF inside another word as the router error", () => {
    expect(extractContractErrorName(new Error("execution reverted: ASTFX"))).toBeUndefined();
  });

  it("still reports user rejection first", () => {
    expect(formatContractError(new Error("User rejected the request."))).toBe(
      "Transaction signature was rejected in your wallet.",
    );
  });
});
