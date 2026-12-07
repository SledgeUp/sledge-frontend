/** Solana pari-mutuel return in base units. The fee comes from the losing side. */
export function winningPoolReturn(stake: bigint, winningTotal: bigint, losingTotal: bigint, feeBps: number): bigint {
  if (stake === 0n || winningTotal === 0n) return stake;
  const fee = losingTotal * BigInt(feeBps) / 10_000n;
  return stake + (losingTotal - fee) * stake / winningTotal;
}
