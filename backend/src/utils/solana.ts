import bs58 from 'bs58';

export function isValidSolanaAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  try {
    const decoded = bs58.decode(address);
    return decoded.length === 32;
  } catch {
    return false;
  }
}

export function lamportsToSol(lamports: number): number {
  return lamports / 1_000_000_000;
}

export function solToLamports(sol: number): number {
  return Math.round(sol * 1_000_000_000);
}

export function truncateAddress(address: string, chars = 4): string {
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function formatVolume(sol: number): string {
  if (sol === 0) return '0 SOL';
  if (sol < 0.001) return `${(sol * 1000).toFixed(3)} mSOL`;
  if (sol >= 1_000_000) return `${(sol / 1_000_000).toFixed(2)}M SOL`;
  if (sol >= 1_000) return `${(sol / 1_000).toFixed(2)}K SOL`;
  return `${sol.toFixed(4)} SOL`;
}
