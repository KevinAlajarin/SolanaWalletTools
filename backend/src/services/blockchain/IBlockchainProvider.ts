import type {
  ParsedTransaction,
  TokenTransferInfo,
  WalletPortfolio,
  BundleDetectResult,
  FirstBuyersResult,
  CoordSellResult,
  PaginationParams,
} from '../../models/types.js';

export interface WalletAgeSummary {
  firstTxDate: Date | null;
  totalTxCount: number;
  isEstablished: boolean;
}

export interface RawHolder {
  wallet: string;
  balance: number;
}

export interface TokenMeta {
  symbol?: string;
  name?: string;
  price?: number;
}

export interface SolSender {
  address: string;
  txCount: number;
  firstSeen?: Date;
}

export interface SolReceiver {
  address: string;
  amountSol: number;
  txCount: number;
  firstSeen?: Date;
}

export interface TradeEvent {
  type: 'buy' | 'sell';
  wallet: string;
  slot: number;
  timestamp: Date;
  tokenAmount: number;
  solAmount: number;
  signature: string;
}

export interface IBlockchainProvider {
  name: string;

  getTransactionHistory(
    address: string,
    params?: PaginationParams
  ): Promise<ParsedTransaction[]>;

  getTokenTransfers(
    address: string,
    tokenAddress?: string,
    params?: PaginationParams
  ): Promise<TokenTransferInfo[]>;

  getTokenBalance(address: string, tokenAddress: string): Promise<number>;

  getSolBalance(address: string): Promise<number>;

  getWalletPortfolio(address: string): Promise<WalletPortfolio>;

  getIncomingSolSenders(address: string, limit?: number): Promise<SolSender[]>;

  getOutgoingSolReceivers(address: string, limit?: number): Promise<SolReceiver[]>;

  detectBundles(tokenMint: string, limit?: number): Promise<BundleDetectResult>;

  detectCoordinatedSells(tokenMint: string, limit?: number): Promise<CoordSellResult>;

  getFirstBuyers(tokenMint: string, maxPages?: number, topN?: number): Promise<FirstBuyersResult>;

  getTokenTopHolders(tokenMint: string, topN?: number): Promise<{ holders: RawHolder[]; totalSupply: number }>;

  getTokenMeta(tokenMint: string): Promise<TokenMeta>;

  getWalletAgeSummary(wallet: string): Promise<WalletAgeSummary>;

  getSolUsdPrice(): Promise<number>;

  getWalletTokenActivity(wallet: string, tokenMint: string): Promise<{
    solSpent: number;
    solReceived: number;
    tokensBought: number;
    tokensSold: number;
  }>;

  getTokenAllTrades(tokenMint: string, limit?: number): Promise<TradeEvent[]>;

  isValidAddress(address: string): boolean;
}
