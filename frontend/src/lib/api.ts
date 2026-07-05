import axios from 'axios';
import type {
  ApiResponse,
  WalletHistoryResponse,
  WalletRelationResult,
  PathFindingResult,
  TokenAnalysis,
  WalletPortfolio,
  CommonFunderResult,
  BundleDetectResult,
  FirstBuyersResult,
  TopHoldersResult,
  WalletAgeResult,
  TokenOverlapResult,
  FundFlowResult,
  PnlLeaderboardResult,
  CoordSellResult,
  ClusterMapResult,
  TokenTimelineResult,
  SniperResult,
  WashTradeResult,
  MultiWalletPnlResult,
} from '@/types';

// Call the backend directly — bypasses Next.js proxy and its ~50s timeout
const BACKEND_URL =
  typeof window !== 'undefined'
    ? process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:3001'
    : 'http://localhost:3001';

const api = axios.create({
  baseURL: `${BACKEND_URL}/api`,
  timeout: 90_000,
  headers: { 'Content-Type': 'application/json' },
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    const message =
      err.response?.data?.error ||
      err.message ||
      'An unexpected error occurred';
    return Promise.reject(new Error(message));
  }
);

export const walletApi = {
  getHistory: async (address: string, limit = 50) => {
    const res = await api.get<ApiResponse<WalletHistoryResponse>>(
      `/wallet/history/${address}`,
      { params: { limit } }
    );
    return res.data;
  },

  compareWallets: async (walletA: string, walletB: string) => {
    const res = await api.post<ApiResponse<WalletRelationResult>>(
      '/wallet/compare',
      { walletA, walletB }
    );
    return res.data;
  },

  findPaths: async (walletA: string, walletB: string, maxDepth: number) => {
    const res = await api.post<ApiResponse<PathFindingResult>>(
      '/wallet/paths',
      { walletA, walletB, maxDepth }
    );
    return res.data;
  },

  analyzeToken: async (wallet: string, tokenAddress: string) => {
    const res = await api.post<ApiResponse<TokenAnalysis>>(
      '/wallet/token-analysis',
      { wallet, tokenAddress }
    );
    return res.data;
  },

  getBalance: async (address: string) => {
    const res = await api.get<ApiResponse<WalletPortfolio>>(
      `/wallet/balance/${address}`
    );
    return res.data;
  },

  findTokenHolderOverlap: async (tokenMints: string[], minOverlap = 2) => {
    const res = await api.post<ApiResponse<TokenOverlapResult>>(
      '/wallet/token-overlap',
      { tokenMints, minOverlap }
    );
    return res.data;
  },

  analyzeWalletAges: async (params: {
    tokenMint?: string;
    wallets?: string[];
    scanDepth?: 'quick' | 'standard' | 'deep';
  }) => {
    const res = await api.post<ApiResponse<WalletAgeResult>>('/wallet/wallet-ages', params);
    return res.data;
  },

  getTopHolders: async (tokenMint: string, topN = 15) => {
    const res = await api.post<ApiResponse<TopHoldersResult>>(
      '/wallet/top-holders',
      { tokenMint, topN }
    );
    return res.data;
  },

  getFirstBuyers: async (tokenMint: string, scanDepth: 'quick' | 'standard' | 'deep' = 'standard', topN = 30) => {
    const res = await api.post<ApiResponse<FirstBuyersResult>>(
      '/wallet/first-buyers',
      { tokenMint, scanDepth, topN }
    );
    return res.data;
  },

  detectBundles: async (tokenMint: string, limit = 100) => {
    const res = await api.post<ApiResponse<BundleDetectResult>>(
      '/wallet/bundle-detect',
      { tokenMint, limit }
    );
    return res.data;
  },

  buildClusterMap: async (tokenMint: string, topN = 20) => {
    const res = await api.post<ApiResponse<ClusterMapResult>>('/wallet/cluster-map', { tokenMint, topN });
    return res.data;
  },

  detectCoordinatedSells: async (tokenMint: string, limit = 100) => {
    const res = await api.post<ApiResponse<CoordSellResult>>('/wallet/coord-sell', { tokenMint, limit });
    return res.data;
  },

  getPnlLeaderboard: async (tokenMint: string, topN = 20) => {
    const res = await api.post<ApiResponse<PnlLeaderboardResult>>('/wallet/pnl-leaderboard', { tokenMint, topN });
    return res.data;
  },

  traceFundFlow: async (params: {
    seedWallet: string;
    maxDepth?: number;
    minAmountSol?: number;
    maxNodes?: number;
  }) => {
    const res = await api.post<ApiResponse<FundFlowResult>>('/wallet/fund-flow', params);
    return res.data;
  },

  getTokenTimeline: async (tokenMint: string) => {
    const res = await api.post<ApiResponse<TokenTimelineResult>>('/wallet/timeline', { tokenMint });
    return res.data;
  },

  detectSnipers: async (tokenMint: string, maxSlotDelta = 10, topN = 30) => {
    const res = await api.post<ApiResponse<SniperResult>>('/wallet/snipers', { tokenMint, maxSlotDelta, topN });
    return res.data;
  },

  detectWashTrades: async (tokenMint: string, limit = 200, maxCycleSlots = 200) => {
    const res = await api.post<ApiResponse<WashTradeResult>>('/wallet/wash-trades', { tokenMint, limit, maxCycleSlots });
    return res.data;
  },

  getMultiWalletPnl: async (wallets: string[], tokenMint: string) => {
    const res = await api.post<ApiResponse<MultiWalletPnlResult>>('/wallet/multi-wallet-pnl', { wallets, tokenMint });
    return res.data;
  },

  findCommonFunders: async (wallets: string[]) => {
    const res = await api.post<ApiResponse<CommonFunderResult>>(
      '/wallet/common-funder',
      { wallets }
    );
    return res.data;
  },
};

export function isValidSolanaAddress(address: string): boolean {
  if (!address || address.length < 32 || address.length > 44) return false;
  return /^[1-9A-HJ-NP-Za-km-z]+$/.test(address);
}

export function truncateAddress(address: string, chars = 4): string {
  if (!address) return '';
  if (address.length <= chars * 2 + 3) return address;
  return `${address.slice(0, chars)}...${address.slice(-chars)}`;
}

export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return 'N/A';
  return new Date(dateStr).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function formatSol(amount: number, decimals = 4): string {
  if (amount === 0) return '0 SOL';
  if (Math.abs(amount) < 0.0001) return `<0.0001 SOL`;
  return `${amount.toFixed(decimals)} SOL`;
}

export function formatTokenAmount(amount: number): string {
  if (amount === 0) return '0';
  if (amount >= 1_000_000_000) return `${(amount / 1_000_000_000).toFixed(2)}B`;
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(2)}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(2)}K`;
  return amount.toLocaleString('en-US', { maximumFractionDigits: 4 });
}
