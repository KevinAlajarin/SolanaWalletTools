export interface WalletInfo {
  address: string;
  firstSeen?: Date;
  lastSeen?: Date;
  label?: string;
}

export interface ParsedTransaction {
  signature: string;
  timestamp: Date;
  sender: string;
  receiver: string;
  amount: number;
  fee: number;
  tokenAddress?: string;
  tokenSymbol?: string;
  tokenAmount?: number;
  txType: TransactionType;
  status: string;
  slot?: number;
}

export type TransactionType =
  | 'SOL_TRANSFER'
  | 'TOKEN_TRANSFER'
  | 'SWAP'
  | 'NFT_MINT'
  | 'NFT_SALE'
  | 'UNKNOWN';

export interface TokenTransferInfo {
  signature: string;
  tokenAddress: string;
  tokenSymbol?: string;
  tokenName?: string;
  sender: string;
  receiver: string;
  amount: number;
  decimals: number;
  timestamp: Date;
}

export interface WalletRelationResult {
  walletA: string;
  walletB: string;
  path: string[];
  depth: number;
  transactions: ParsedTransaction[];
  totalTransactions: number;
  totalVolumeSol: number;
  firstInteraction?: Date;
  lastInteraction?: Date;
  directConnection: boolean;
}

export interface PathFindingResult {
  found: boolean;
  paths: WalletPath[];
  analyzedWallets: number;
  timedOut?: boolean;
}

export interface FunderConnection {
  wallet: string;
  txCount: number;
  firstSeen?: Date;
}

export interface FunderCluster {
  funder: string;
  connections: FunderConnection[];
}

export interface CommonFunderResult {
  wallets: string[];
  clusters: FunderCluster[];
  isolated: string[];
}

export interface TokenOverlapEntry {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  balance: number;
  percentage: number;
}

export interface OverlappingWallet {
  wallet: string;
  tokens: TokenOverlapEntry[];
  tokenCount: number;
}

export interface TokenOverlapResult {
  inputTokens: Array<{ mint: string; symbol?: string; name?: string }>;
  overlapping: OverlappingWallet[];
}

export type WalletRiskLevel = 'critical' | 'high' | 'medium' | 'low';

export interface WalletAgeEntry {
  wallet: string;
  firstTxDate?: Date;
  walletAgeDays?: number;
  tokenFirstBuyDate?: Date;
  daysToFirstBuy?: number;
  totalTxCount: number;
  isEstablished: boolean;
  riskLevel: WalletRiskLevel;
}

export interface WalletAgeResult {
  tokenMint?: string;
  tokenSymbol?: string;
  entries: WalletAgeEntry[];
}

export interface HolderEntry {
  rank: number;
  wallet: string;
  balance: number;
  percentage: number;
  usdValue?: number;
  connectedTo: number[];
}

export interface TopHoldersResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentPrice?: number;
  totalSupply: number;
  holders: HolderEntry[];
  connectionCount: number;
}

export interface FirstBuyerEntry {
  rank: number;
  wallet: string;
  firstBuySlot: number;
  firstBuyTime: Date;
  firstBuyAmount: number;
  solSpent?: number;
  currentBalance: number;
  currentUsdValue?: number;
  signature: string;
}

export interface FirstBuyersResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentPrice?: number;
  buyers: FirstBuyerEntry[];
  totalScanned: number;
  reachedGenesis: boolean;
}

export interface BundleEntry {
  wallet: string;
  tokenAmount: number;
  signature: string;
}

export interface BundleGroup {
  slot: number;
  timestamp: Date;
  wallets: BundleEntry[];
  totalTokens: number;
}

export interface BundleDetectResult {
  tokenMint: string;
  totalTransactions: number;
  bundles: BundleGroup[];
  soloTransactions: number;
}

export interface TokenHolding {
  mint: string;
  symbol?: string;
  name?: string;
  logoUri?: string;
  amount: number;
  decimals: number;
  usdPrice?: number;
  usdValue?: number;
}

export interface WalletPortfolio {
  address: string;
  solBalance: number;
  solUsdPrice: number;
  solUsdValue: number;
  tokens: TokenHolding[];
  totalUsdValue: number;
}

export interface HopDetail {
  from: string;
  to: string;
  transactions: number;
  volumeSol: number;
  volumeDisplay: string;
  types: string[];
  firstDate?: Date;
  lastDate?: Date;
}

export interface WalletPath {
  path: string[];
  depth: number;
  transactions: number;
  volume: number;
  volumeDisplay: string;
  hops?: HopDetail[];
}

export interface TokenAnalysis {
  wallet: string;
  tokenAddress: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentBalance: number;
  totalBought: number;
  totalSold: number;
  solSpent: number;
  solReceived: number;
  netPnl: number;
  transactions: TokenTransaction[];
}

export interface TokenTransaction {
  signature: string;
  timestamp: Date;
  type: 'BUY' | 'SELL' | 'TRANSFER_IN' | 'TRANSFER_OUT';
  amount: number;
  solAmount?: number;
  price?: number;
}

export interface FlowNode {
  address: string;
  depth: number;
  receivedSol: number;
  txCount: number;
  firstSeen?: Date;
}

export interface FlowEdge {
  from: string;
  to: string;
  amountSol: number;
  txCount: number;
  firstDate?: Date;
}

export type PnlStatus = 'holding' | 'partial' | 'sold';

export interface PnlEntry {
  rank: number;
  wallet: string;
  solSpent: number;
  solReceived: number;
  currentBalance: number;
  currentUsdValue?: number;
  realizedPnl: number;
  unrealizedPnlSol?: number;
  totalPnlSol: number;
  roi?: number;
  status: PnlStatus;
  isFirstBuyer: boolean;
}

export type ClusterSignal = 'bundle' | 'co-funded';

export interface ClusterNode {
  address: string;
  signals: ClusterSignal[];
  isFirstBuyer: boolean;
  isTopHolder: boolean;
  clusterId: number;
}

export interface ClusterEdge {
  from: string;
  to: string;
  type: ClusterSignal;
  detail?: string;
}

export interface WalletCluster {
  id: number;
  wallets: string[];
  signals: ClusterSignal[];
  size: number;
}

export interface ClusterMapResult {
  tokenMint: string;
  tokenSymbol?: string;
  nodes: ClusterNode[];
  edges: ClusterEdge[];
  clusters: WalletCluster[];
  isolated: string[];
}

export interface SellEntry {
  wallet: string;
  tokenAmount: number;
  solReceived: number;
  signature: string;
}

export interface SellGroup {
  slot: number;
  timestamp: Date;
  wallets: SellEntry[];
  totalTokensSold: number;
  totalSolReceived: number;
}

export interface CoordSellResult {
  tokenMint: string;
  totalTransactions: number;
  coordSells: SellGroup[];
  soloSells: number;
  totalSellers: number;
}

export interface PnlLeaderboardResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentPrice?: number;
  solUsdPrice?: number;
  entries: PnlEntry[];
  totalWalletsAnalyzed: number;
}

export interface FundFlowResult {
  seed: string;
  maxDepth: number;
  minAmountSol: number;
  nodes: FlowNode[];
  edges: FlowEdge[];
  totalTracked: number;
}

export type TimelineEventType = 'launch' | 'first-buy' | 'bundle' | 'dump';
export type TimelineSeverity = 'info' | 'warning' | 'danger';

export interface TimelineEvent {
  type: TimelineEventType;
  slot: number;
  timestamp: Date;
  label: string;
  wallets: string[];
  amountSol?: number;
  tokenAmount?: number;
  signature?: string;
  severity: TimelineSeverity;
  minutesFromLaunch?: number;
}

export interface TokenTimelineResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  launchSlot?: number;
  launchTimestamp?: Date;
  events: TimelineEvent[];
  minutesToFirstBundle?: number;
  minutesToFirstDump?: number;
  totalEvents: number;
}

export type SnipeTier = 'ultra' | 'fast' | 'normal';

export interface SniperEntry {
  rank: number;
  wallet: string;
  slot: number;
  slotDelta: number;
  secondsDelta: number;
  tokenAmount: number;
  solSpent?: number;
  currentBalance: number;
  currentUsdValue?: number;
  signature: string;
  tier: SnipeTier;
  isBundled: boolean;
  status: 'holding' | 'sold';
}

export interface SniperResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentPrice?: number;
  launchSlot: number;
  launchTimestamp?: Date;
  snipers: SniperEntry[];
  totalScanned: number;
  ultraCount: number;
  fastCount: number;
  bundledSnipers: number;
  totalSolSniped: number;
}

export interface WashCycle {
  wallet: string;
  buySlot: number;
  sellSlot: number;
  slotDelta: number;
  tokenAmount: number;
  solRoundTrip: number;
  netSolLoss: number;
  buySignature: string;
  sellSignature: string;
}

export interface WashPair {
  walletA: string;
  walletB: string;
  interactions: number;
  totalTokenCirculated: number;
}

export interface WashTradeResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  totalTransactions: number;
  suspiciousCycles: WashCycle[];
  suspiciousPairs: WashPair[];
  totalWashVolume: number;
  affectedWallets: number;
}

export interface MultiWalletPnlEntry {
  wallet: string;
  solSpent: number;
  solReceived: number;
  currentBalance: number;
  currentUsdValue?: number;
  realizedPnl: number;
  unrealizedPnlSol?: number;
  totalPnlSol: number;
  roi?: number;
  status: PnlStatus;
}

export interface MultiWalletPnlResult {
  tokenMint: string;
  tokenSymbol?: string;
  tokenName?: string;
  currentPrice?: number;
  solUsdPrice?: number;
  entries: MultiWalletPnlEntry[];
  totalSolSpent: number;
  totalSolReceived: number;
  totalRealizedPnl: number;
  totalUnrealizedPnlSol?: number;
  totalPnlSol: number;
  walletsAnalyzed: number;
  walletsWithActivity: number;
}

export interface PaginationParams {
  limit?: number;
  before?: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
  message?: string;
}
