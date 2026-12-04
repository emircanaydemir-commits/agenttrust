const READ_TIMEOUT_MS = 5_000;

export async function readPolicyAllowanceAtBlock(
  readAllowance: (blockNumber: bigint) => Promise<bigint>,
  blockNumber: bigint,
): Promise<bigint> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(
      () => reject(new Error("USDC allowance verification timed out. Wait for the network to catch up and try again.")),
      READ_TIMEOUT_MS,
    );
  });
  try {
    return await Promise.race([readAllowance(blockNumber), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
