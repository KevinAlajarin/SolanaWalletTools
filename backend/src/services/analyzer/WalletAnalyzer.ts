import type { IBlockchainProvider } from '../blockchain/IBlockchainProvider.js';
import type { WalletRepository } from '../../repositories/WalletRepository.js';
import type { CacheService } from '../cache/CacheService.js';
import type {
  ParsedTransaction,
  TokenAnalysis,
  TokenTransaction,
  WalletRelationResult,
  WalletPortfolio,
  CommonFunderResult,
  FunderCluster,
  BundleDetectResult,
  FirstBuyersResult,
  TopHoldersResult,
  HolderEntry,
  WalletAgeResult,
  WalletAgeEntry,
  WalletRiskLevel,
  TokenOverlapResult,
  TokenOverlapEntry,
  FundFlowResult,
  FlowNode,
  FlowEdge,
  PnlLeaderboardResult,
  PnlEntry,
  PnlStatus,
  CoordSellResult,
  ClusterMapResult,
  ClusterNode,
  ClusterEdge,
  WalletCluster,
  ClusterSignal,
  TokenTimelineResult,
  TimelineEvent,
  TimelineEventType,
  TimelineSeverity,
  SniperResult,
  SniperEntry,
  SnipeTier,
  WashTradeResult,
  WashCycle,
  WashPair,
  MultiWalletPnlResult,
  MultiWalletPnlEntry,
} from '../../models/types.js';
import type { TokenMeta } from '../blockchain/IBlockchainProvider.js';
import { formatVolume } from '../../utils/solana.js';

export class WalletAnalyzer {
  constructor(
    private readonly provider: IBlockchainProvider,
    private readonly repository: WalletRepository,
    private readonly cache: CacheService
  ) {}

  async fetchAndCacheWalletHistory(
    address: string,
    limit = 100
  ): Promise<ParsedTransaction[]> {
    const cacheKey = this.cache.buildKey('tx-history', address, String(limit));
    const cached = await this.cache.get<ParsedTransaction[]>(cacheKey);
    if (cached) {
      // JSON.stringify converts Date → string; re-hydrate before returning
      return cached.map((tx) => ({ ...tx, timestamp: new Date(tx.timestamp) }));
    }

    let transactions: ParsedTransaction[] = [];
    try {
      transactions = await this.provider.getTransactionHistory(address, { limit });
    } catch (err) {
      const msg = (err as Error).message;
      console.warn(`[WalletAnalyzer] Helius error for ${address}: ${msg}`);
      // Propagate rate-limit / auth errors so the controller can respond properly
      throw err;
    }

    // Always upsert the wallet record first (needed for FK constraints on relations)
    try {
      await this.repository.upsertWallet(address);
    } catch (dbErr) {
      console.warn(`[WalletAnalyzer] upsertWallet failed for ${address}:`, (dbErr as Error).message);
    }

    if (transactions.length > 0) {
      try {
        await this.repository.saveTransactions(transactions);
        const dates = transactions.map((t) => t.timestamp.getTime());
        await this.repository.upsertWallet(
          address,
          new Date(Math.min(...dates)),
          new Date(Math.max(...dates))
        );
      } catch (dbErr) {
        console.warn(`[WalletAnalyzer] DB save error for ${address}:`, (dbErr as Error).message);
      }
    }

    await this.cache.set(cacheKey, transactions, 300);
    return transactions;
  }

  async getWalletCounterparties(address: string): Promise<string[]> {
    const cacheKey = this.cache.buildKey('counterparties', address);
    const cached = await this.cache.get<string[]>(cacheKey);
    if (cached) return cached;

    // Fetch history (writes to DB). Throws on Helius error → caught by PathFinder.
    const txs = await this.fetchAndCacheWalletHistory(address, 50);

    // Build counterparties from the in-memory result (no second Helius call needed)
    const counterparties = new Set<string>();
    for (const tx of txs) {
      if (tx.sender && tx.sender !== address) counterparties.add(tx.sender);
      if (tx.receiver && tx.receiver !== address) counterparties.add(tx.receiver);
    }

    // Also pull from DB in case this wallet was seen from other paths already
    const dbCounterparties = await this.repository.findWalletCounterparties(address, 20);
    for (const addr of dbCounterparties) counterparties.add(addr);

    counterparties.delete(address);
    const result = [...counterparties].filter(Boolean);
    await this.cache.set(cacheKey, result, 600);
    return result;
  }

  async analyzeDirectRelation(
    walletA: string,
    walletB: string
  ): Promise<WalletRelationResult> {
    const [txsFromA, txsFromB] = await Promise.all([
      this.fetchAndCacheWalletHistory(walletA, 100),
      this.fetchAndCacheWalletHistory(walletB, 100),
    ]);

    const directTxs = [...txsFromA, ...txsFromB].filter(
      (tx) =>
        (tx.sender === walletA && tx.receiver === walletB) ||
        (tx.sender === walletB && tx.receiver === walletA)
    );

    const uniqueTxs = [...new Map(directTxs.map((t) => [t.signature, t])).values()];
    uniqueTxs.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const totalVolumeSol = uniqueTxs.reduce((sum, tx) => sum + (tx.amount ?? 0), 0);
    const timestamps = uniqueTxs.map((t) => new Date(t.timestamp));

    const result: WalletRelationResult = {
      walletA,
      walletB,
      path: [walletA, walletB],
      depth: 1,
      transactions: uniqueTxs,
      totalTransactions: uniqueTxs.length,
      totalVolumeSol,
      firstInteraction: timestamps.length > 0 ? timestamps[0] : undefined,
      lastInteraction: timestamps.length > 0 ? timestamps[timestamps.length - 1] : undefined,
      directConnection: uniqueTxs.length > 0,
    };

    if (uniqueTxs.length > 0) {
      try {
        await this.repository.saveWalletRelation({
          walletAAddr: walletA,
          walletBAddr: walletB,
          depth: 1,
          path: [walletA, walletB],
          totalTransactions: result.totalTransactions,
          totalVolumeSol: result.totalVolumeSol,
          firstInteraction: result.firstInteraction,
          lastInteraction: result.lastInteraction,
        });
      } catch (dbErr) {
        console.warn(`[WalletAnalyzer] saveWalletRelation failed:`, (dbErr as Error).message);
      }
    }

    return result;
  }

  async analyzeTokenActivity(
    walletAddress: string,
    tokenAddress: string
  ): Promise<TokenAnalysis> {
    const cacheKey = this.cache.buildKey('token-analysis', walletAddress, tokenAddress);
    const cached = await this.cache.get<TokenAnalysis>(cacheKey);
    if (cached) return cached;

    const [transfers, currentBalance] = await Promise.all([
      this.provider.getTokenTransfers(walletAddress, tokenAddress, { limit: 100 }),
      this.provider.getTokenBalance(walletAddress, tokenAddress),
    ]);

    if (transfers.length > 0) {
      await this.repository.saveTokenTransfers(transfers);
    }

    const allWalletTxs = await this.fetchAndCacheWalletHistory(walletAddress, 100);
    const tokenTxSignatures = new Set(transfers.map((t) => t.signature));
    const relevantTxs = allWalletTxs.filter((tx) => tokenTxSignatures.has(tx.signature));

    const solBySignature = new Map<string, number>();
    for (const tx of relevantTxs) {
      solBySignature.set(tx.signature, tx.amount);
    }

    const tokenTransactions: TokenTransaction[] = [];
    let totalBought = 0;
    let totalSold = 0;
    let solSpent = 0;
    let solReceived = 0;

    for (const transfer of transfers) {
      const isBuy = transfer.receiver === walletAddress;
      const solAmount = solBySignature.get(transfer.signature);

      const txType = isBuy ? 'BUY' : 'SELL';

      if (isBuy) {
        totalBought += transfer.amount;
        if (solAmount) solSpent += solAmount;
      } else {
        totalSold += transfer.amount;
        if (solAmount) solReceived += solAmount;
      }

      tokenTransactions.push({
        signature: transfer.signature,
        timestamp: transfer.timestamp,
        type: txType,
        amount: transfer.amount,
        solAmount,
      });
    }

    tokenTransactions.sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime());

    const analysis: TokenAnalysis = {
      wallet: walletAddress,
      tokenAddress,
      currentBalance,
      totalBought,
      totalSold,
      solSpent,
      solReceived,
      netPnl: solReceived - solSpent,
      transactions: tokenTransactions,
    };

    await this.cache.set(cacheKey, analysis, 300);
    return analysis;
  }

  async findCommonFunders(wallets: string[]): Promise<CommonFunderResult> {
    // Fetch incoming SOL senders for all wallets in parallel
    const perWallet = await Promise.all(
      wallets.map(async (wallet) => {
        const cacheKey = this.cache.buildKey('sol-senders', wallet);
        const cached = await this.cache.get<{ address: string; txCount: number; firstSeen?: string }[]>(cacheKey);
        if (cached) {
          return {
            wallet,
            senders: cached.map((s) => ({ ...s, firstSeen: s.firstSeen ? new Date(s.firstSeen) : undefined })),
          };
        }
        const senders = await this.provider.getIncomingSolSenders(wallet, 100);
        await this.cache.set(cacheKey, senders, 300);
        return { wallet, senders };
      })
    );

    // Build reverse map: funder → list of (wallet, txCount, firstSeen)
    const funderMap: Record<string, Array<{ wallet: string; txCount: number; firstSeen?: Date }>> = {};

    for (const { wallet, senders } of perWallet) {
      for (const sender of senders) {
        if (!funderMap[sender.address]) funderMap[sender.address] = [];
        funderMap[sender.address].push({ wallet, txCount: sender.txCount, firstSeen: sender.firstSeen });
      }
    }

    // Keep only funders that appear across 2+ distinct wallets
    const clusters: FunderCluster[] = [];
    const clusteredWallets = new Set<string>();

    for (const [funder, connections] of Object.entries(funderMap)) {
      if (connections.length >= 2) {
        clusters.push({ funder, connections });
        for (const c of connections) clusteredWallets.add(c.wallet);
      }
    }

    // Sort by how many wallets each funder touches (most suspicious first)
    clusters.sort((a, b) => b.connections.length - a.connections.length);

    const isolated = wallets.filter((w) => !clusteredWallets.has(w));

    return { wallets, clusters, isolated };
  }

  async findTokenHolderOverlap(tokenMints: string[], minOverlap = 2): Promise<TokenOverlapResult> {
    const cacheKey = this.cache.buildKey('token-overlap', [...tokenMints].sort().join(','), String(minOverlap));
    const cached = await this.cache.get<TokenOverlapResult>(cacheKey);
    if (cached) return cached;

    // Fetch top holders + metadata for each token in parallel
    const perToken = await Promise.all(
      tokenMints.map(async (mint) => {
        const [{ holders, totalSupply }, meta] = await Promise.all([
          this.provider.getTokenTopHolders(mint, 20),
          this.provider.getTokenMeta(mint),
        ]);
        return { mint, symbol: meta.symbol, name: meta.name, holders, totalSupply };
      })
    );

    // Build wallet → token holdings map
    const walletMap = new Map<string, TokenOverlapEntry[]>();
    for (const { mint, symbol, name, holders, totalSupply } of perToken) {
      for (const h of holders) {
        if (!walletMap.has(h.wallet)) walletMap.set(h.wallet, []);
        walletMap.get(h.wallet)!.push({
          tokenMint: mint,
          tokenSymbol: symbol,
          tokenName: name,
          balance: h.balance,
          percentage: totalSupply > 0 ? (h.balance / totalSupply) * 100 : 0,
        });
      }
    }

    // Keep wallets appearing in minOverlap+ tokens
    const overlapping = [...walletMap.entries()]
      .filter(([, tokens]) => tokens.length >= minOverlap)
      .map(([wallet, tokens]) => ({
        wallet,
        tokens: tokens.sort((a, b) => b.percentage - a.percentage),
        tokenCount: tokens.length,
      }))
      .sort((a, b) =>
        b.tokenCount - a.tokenCount ||
        b.tokens.reduce((s, t) => s + t.percentage, 0) -
        a.tokens.reduce((s, t) => s + t.percentage, 0)
      );

    const result: TokenOverlapResult = {
      inputTokens: perToken.map(({ mint, symbol, name }) => ({ mint, symbol, name })),
      overlapping,
    };

    await this.cache.set(cacheKey, result, 180);
    return result;
  }

  async analyzeWalletAges(
    wallets: string[],
    tokenMint?: string,
    firstBuyDates?: Map<string, Date>
  ): Promise<WalletAgeResult> {
    const cacheKey = this.cache.buildKey('wallet-ages', wallets.sort().join(','), tokenMint ?? '');
    const cached = await this.cache.get<WalletAgeResult>(cacheKey);
    if (cached) return cached;

    // Fetch wallet age summaries in batches of 5 to respect rate limits
    const CONCURRENCY = 5;
    const ageSummaries = new Map<string, Awaited<ReturnType<typeof this.provider.getWalletAgeSummary>>>();

    for (let i = 0; i < wallets.length; i += CONCURRENCY) {
      const chunk = wallets.slice(i, i + CONCURRENCY);
      const results = await Promise.allSettled(
        chunk.map((w) => this.provider.getWalletAgeSummary(w))
      );
      chunk.forEach((wallet, j) => {
        if (results[j].status === 'fulfilled') {
          ageSummaries.set(wallet, results[j].value);
        }
      });
      if (i + CONCURRENCY < wallets.length) await new Promise((r) => setTimeout(r, 400));
    }

    const now = Date.now();

    const entries: WalletAgeEntry[] = wallets.map((wallet) => {
      const age = ageSummaries.get(wallet);
      const tokenFirstBuyDate = firstBuyDates?.get(wallet);

      const walletAgeDays = age?.firstTxDate
        ? Math.floor((now - age.firstTxDate.getTime()) / 86_400_000)
        : undefined;

      let daysToFirstBuy: number | undefined;
      if (age?.firstTxDate && tokenFirstBuyDate) {
        daysToFirstBuy = Math.max(
          0,
          Math.floor((tokenFirstBuyDate.getTime() - age.firstTxDate.getTime()) / 86_400_000)
        );
      }

      const riskLevel: WalletRiskLevel = (() => {
        if (age?.isEstablished) return 'low';
        if (daysToFirstBuy !== undefined) {
          if (daysToFirstBuy === 0 && (age?.totalTxCount ?? 0) < 10) return 'critical';
          if (daysToFirstBuy <= 3 && (age?.totalTxCount ?? 0) < 30) return 'critical';
          if (daysToFirstBuy <= 7) return 'high';
          if (daysToFirstBuy <= 30) return 'medium';
          return 'low';
        }
        // No token buy date — classify by wallet age only
        if (!age?.firstTxDate) return 'medium';
        if (walletAgeDays !== undefined && walletAgeDays < 7) return 'high';
        if (walletAgeDays !== undefined && walletAgeDays < 30) return 'medium';
        return 'low';
      })();

      return {
        wallet,
        firstTxDate: age?.firstTxDate ?? undefined,
        walletAgeDays,
        tokenFirstBuyDate,
        daysToFirstBuy,
        totalTxCount: age?.totalTxCount ?? 0,
        isEstablished: age?.isEstablished ?? false,
        riskLevel,
      };
    });

    // Sort: critical → high → medium → low, then by daysToFirstBuy ascending
    const RISK_ORDER: Record<WalletRiskLevel, number> = { critical: 0, high: 1, medium: 2, low: 3 };
    entries.sort((a, b) => {
      const rd = RISK_ORDER[a.riskLevel] - RISK_ORDER[b.riskLevel];
      if (rd !== 0) return rd;
      return (a.daysToFirstBuy ?? 9999) - (b.daysToFirstBuy ?? 9999);
    });

    // Token symbol if mint provided
    let tokenSymbol: string | undefined;
    if (tokenMint) {
      const meta = await this.provider.getTokenMeta(tokenMint).catch(() => ({}));
      tokenSymbol = meta.symbol;
    }

    const result: WalletAgeResult = { tokenMint, tokenSymbol, entries };
    await this.cache.set(cacheKey, result, 300);
    return result;
  }

  async analyzeTopHolders(tokenMint: string, topN: number): Promise<TopHoldersResult> {
    const cacheKey = this.cache.buildKey('top-holders', tokenMint, String(topN));
    const cached = await this.cache.get<TopHoldersResult>(cacheKey);
    if (cached) return cached;

    // Get holders + supply
    const { holders: rawHolders, totalSupply } = await this.provider.getTokenTopHolders(tokenMint, topN);

    if (rawHolders.length === 0) {
      return { tokenMint, totalSupply: 0, holders: [], connectionCount: 0 };
    }

    const walletSet = new Set(rawHolders.map((h) => h.wallet));

    // Fetch tx histories in parallel (limited concurrency to avoid rate limits)
    const CONCURRENCY = 5;
    const counterpartiesPerHolder: Map<string, Set<string>> = new Map();

    for (let i = 0; i < rawHolders.length; i += CONCURRENCY) {
      const chunk = rawHolders.slice(i, i + CONCURRENCY);
      await Promise.allSettled(
        chunk.map(async ({ wallet }) => {
          try {
            const txs = await this.fetchAndCacheWalletHistory(wallet, 100);
            const peers = new Set<string>();
            for (const tx of txs) {
              if (tx.sender && tx.sender !== wallet) peers.add(tx.sender);
              if (tx.receiver && tx.receiver !== wallet) peers.add(tx.receiver);
            }
            counterpartiesPerHolder.set(wallet, peers);
          } catch {
            counterpartiesPerHolder.set(wallet, new Set());
          }
        })
      );
    }

    // Get token metadata + price
    const meta = await this.provider.getTokenMeta(tokenMint).catch(() => ({}));

    // Build holder entries with connection info
    let connectionCount = 0;
    const holders: HolderEntry[] = rawHolders.map((h, idx) => {
      const rank = idx + 1;
      const peers = counterpartiesPerHolder.get(h.wallet) ?? new Set();
      const connectedTo: number[] = [];

      rawHolders.forEach((other, otherIdx) => {
        if (other.wallet === h.wallet) return;
        if (peers.has(other.wallet)) {
          connectedTo.push(otherIdx + 1);
        }
      });

      return {
        rank,
        wallet: h.wallet,
        balance: h.balance,
        percentage: totalSupply > 0 ? (h.balance / totalSupply) * 100 : 0,
        usdValue: meta.price ? h.balance * meta.price : undefined,
        connectedTo,
      };
    });

    // Count unique connection pairs (A→B and B→A = 1 pair)
    const seen = new Set<string>();
    for (const h of holders) {
      for (const r of h.connectedTo) {
        const key = [Math.min(h.rank, r), Math.max(h.rank, r)].join('-');
        seen.add(key);
      }
    }
    connectionCount = seen.size;

    const result: TopHoldersResult = {
      tokenMint,
      tokenSymbol: meta.symbol,
      tokenName: meta.name,
      currentPrice: meta.price,
      totalSupply,
      holders,
      connectionCount,
    };

    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async getFirstBuyers(tokenMint: string, maxPages: number, topN: number): Promise<FirstBuyersResult> {
    const cacheKey = this.cache.buildKey('first-buyers', tokenMint, String(maxPages), String(topN));
    const cached = await this.cache.get<FirstBuyersResult>(cacheKey);
    if (cached) return cached;

    const result = await this.provider.getFirstBuyers(tokenMint, maxPages, topN);
    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async buildClusterMap(tokenMint: string, topN = 20): Promise<ClusterMapResult> {
    const cacheKey = this.cache.buildKey('cluster-map', tokenMint, String(topN));
    const cached = await this.cache.get<ClusterMapResult>(cacheKey);
    if (cached) return cached;

    // Gather candidates: first buyers + top holders + bundles in parallel
    const [firstBuyersResult, { holders: topHolders }, bundleResult] = await Promise.all([
      this.provider.getFirstBuyers(tokenMint, 3, topN).catch(() => ({
        buyers: [] as FirstBuyersResult['buyers'], tokenMint, totalScanned: 0, reachedGenesis: false,
      })),
      this.provider.getTokenTopHolders(tokenMint, topN).catch(() => ({ holders: [], totalSupply: 0 })),
      this.provider.detectBundles(tokenMint, 100).catch(() => ({
        tokenMint, totalTransactions: 0, bundles: [] as BundleDetectResult['bundles'], soloTransactions: 0,
      })),
    ]);

    const firstBuyerSet = new Set(firstBuyersResult.buyers.map((b) => b.wallet));
    const topHolderSet  = new Set(topHolders.map((h) => h.wallet));
    const knownWallets  = new Set([...firstBuyerSet, ...topHolderSet]);
    const allWallets    = [...knownWallets];

    const rawEdges: ClusterEdge[] = [];

    // Bundle edges — only between wallets already in our known set
    for (const bundle of bundleResult.bundles) {
      const knownInBundle = bundle.wallets.map((w) => w.wallet).filter((w) => knownWallets.has(w));
      if (knownInBundle.length < 2) continue;
      // Star topology from the first wallet to avoid O(n²) edges
      for (let i = 1; i < knownInBundle.length; i++) {
        rawEdges.push({ from: knownInBundle[0], to: knownInBundle[i], type: 'bundle', detail: String(bundle.slot) });
      }
    }

    // Co-funded edges via common funder detection
    if (allWallets.length >= 2) {
      const funderResult = await this.findCommonFunders(allWallets).catch(() => ({ wallets: [], clusters: [], isolated: [] }));
      for (const cluster of funderResult.clusters) {
        const funded = cluster.connections.map((c) => c.wallet).filter((w) => knownWallets.has(w));
        if (funded.length < 2) continue;
        for (let i = 1; i < funded.length; i++) {
          rawEdges.push({ from: funded[0], to: funded[i], type: 'co-funded', detail: cluster.funder });
        }
      }
    }

    // Deduplicate edges (same pair + same type)
    const seenEdges = new Set<string>();
    const edges: ClusterEdge[] = rawEdges.filter((e) => {
      const key = [e.type, ...[e.from, e.to].sort()].join('|');
      if (seenEdges.has(key)) return false;
      seenEdges.add(key);
      return true;
    });

    // Union-Find for connected components
    const parent = new Map<string, string>();
    const find = (x: string): string => {
      if (!parent.has(x)) parent.set(x, x);
      if (parent.get(x) !== x) parent.set(x, find(parent.get(x)!));
      return parent.get(x)!;
    };
    const union = (x: string, y: string) => parent.set(find(x), find(y));

    for (const w of allWallets) find(w);
    for (const e of edges) union(e.from, e.to);

    const componentMap = new Map<string, string[]>();
    for (const w of allWallets) {
      const root = find(w);
      if (!componentMap.has(root)) componentMap.set(root, []);
      componentMap.get(root)!.push(w);
    }

    const clusterList = [...componentMap.values()].sort((a, b) => b.length - a.length);
    const walletToCluster = new Map<string, number>();

    const clusters: WalletCluster[] = clusterList.map((wallets, i) => {
      for (const w of wallets) walletToCluster.set(w, i);
      const signals = new Set<ClusterSignal>();
      for (const e of edges) {
        if (wallets.includes(e.from) || wallets.includes(e.to)) signals.add(e.type);
      }
      return { id: i, wallets, signals: [...signals], size: wallets.length };
    });

    const activeClusters = clusters.filter((c) => c.size > 1);
    const isolated       = clusters.filter((c) => c.size === 1).flatMap((c) => c.wallets);

    const nodes: ClusterNode[] = allWallets.map((address) => ({
      address,
      signals: [...new Set(edges.filter((e) => e.from === address || e.to === address).map((e) => e.type))],
      isFirstBuyer: firstBuyerSet.has(address),
      isTopHolder:  topHolderSet.has(address),
      clusterId: walletToCluster.get(address) ?? -1,
    }));

    const meta = await this.provider.getTokenMeta(tokenMint).catch(() => ({}));

    const result: ClusterMapResult = {
      tokenMint,
      tokenSymbol: meta.symbol,
      nodes,
      edges,
      clusters: activeClusters,
      isolated,
    };

    await this.cache.set(cacheKey, result, 180);
    return result;
  }

  async detectCoordinatedSells(tokenMint: string, limit: number): Promise<CoordSellResult> {
    const cacheKey = this.cache.buildKey('coord-sells', tokenMint, String(limit));
    const cached = await this.cache.get<CoordSellResult>(cacheKey);
    if (cached) return cached;

    const result = await this.provider.detectCoordinatedSells(tokenMint, limit);
    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async detectBundles(tokenMint: string, limit: number): Promise<BundleDetectResult> {
    const cacheKey = this.cache.buildKey('bundles', tokenMint, String(limit));
    const cached = await this.cache.get<BundleDetectResult>(cacheKey);
    if (cached) return cached;

    const result = await this.provider.detectBundles(tokenMint, limit);
    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async getWalletPortfolio(address: string): Promise<WalletPortfolio> {
    const cacheKey = this.cache.buildKey('portfolio', address);
    const cached = await this.cache.get<WalletPortfolio>(cacheKey);
    if (cached) return cached;

    const portfolio = await this.provider.getWalletPortfolio(address);
    await this.cache.set(cacheKey, portfolio, 60);
    return portfolio;
  }

  async getPnlLeaderboard(tokenMint: string, topN = 20): Promise<PnlLeaderboardResult> {
    const cacheKey = this.cache.buildKey('pnl-leaderboard', tokenMint, String(topN));
    const cached = await this.cache.get<PnlLeaderboardResult>(cacheKey);
    if (cached) return cached;

    // Gather candidate wallets: first buyers + current top holders
    const [firstBuyersResult, { holders: topHolders }] = await Promise.all([
      this.provider.getFirstBuyers(tokenMint, 5, 20).catch(() => ({
        buyers: [] as FirstBuyersResult['buyers'],
        tokenMint,
        totalScanned: 0,
        reachedGenesis: false,
      })),
      this.provider.getTokenTopHolders(tokenMint, 20).catch(() => ({ holders: [], totalSupply: 0 })),
    ]);

    const firstBuyerSet = new Set(firstBuyersResult.buyers.map((b) => b.wallet));
    const allWallets = [
      ...new Set([
        ...firstBuyersResult.buyers.map((b) => b.wallet),
        ...topHolders.map((h) => h.wallet),
      ]),
    ].slice(0, topN + 10);

    const [meta, solUsdPrice] = await Promise.all([
      this.provider.getTokenMeta(tokenMint).catch(() => ({})),
      this.provider.getSolUsdPrice().catch(() => 0),
    ]);

    // Fetch activity + balance per wallet in batches
    const CONCURRENCY = 5;
    const walletData = new Map<string, {
      solSpent: number; solReceived: number;
      tokensBought: number; tokensSold: number; currentBalance: number;
    }>();

    for (let i = 0; i < allWallets.length; i += CONCURRENCY) {
      const chunk = allWallets.slice(i, i + CONCURRENCY);
      await Promise.allSettled(
        chunk.map(async (wallet) => {
          const [activity, balance] = await Promise.all([
            this.provider.getWalletTokenActivity(wallet, tokenMint),
            this.provider.getTokenBalance(wallet, tokenMint),
          ]);
          walletData.set(wallet, { ...activity, currentBalance: balance });
        })
      );
      if (i + CONCURRENCY < allWallets.length) await new Promise((r) => setTimeout(r, 400));
    }

    const tokenPriceSol =
      solUsdPrice > 0 && meta.price ? meta.price / solUsdPrice : 0;

    const entries: PnlEntry[] = [];

    for (const [wallet, data] of walletData) {
      if (data.solSpent === 0 && data.solReceived === 0 && data.currentBalance === 0) continue;

      const realizedPnl = data.solReceived - data.solSpent;
      const unrealizedPnlSol = tokenPriceSol > 0 ? data.currentBalance * tokenPriceSol : undefined;
      const totalPnlSol = realizedPnl + (unrealizedPnlSol ?? 0);
      const roi = data.solSpent > 0 ? (totalPnlSol / data.solSpent) * 100 : undefined;
      const currentUsdValue = meta.price ? data.currentBalance * meta.price : undefined;

      const status: PnlStatus =
        data.currentBalance > 0 && data.solReceived === 0
          ? 'holding'
          : data.currentBalance > 0
          ? 'partial'
          : 'sold';

      entries.push({
        rank: 0,
        wallet,
        solSpent: data.solSpent,
        solReceived: data.solReceived,
        currentBalance: data.currentBalance,
        currentUsdValue,
        realizedPnl,
        unrealizedPnlSol,
        totalPnlSol,
        roi,
        status,
        isFirstBuyer: firstBuyerSet.has(wallet),
      });
    }

    entries.sort((a, b) => b.totalPnlSol - a.totalPnlSol);
    entries.forEach((e, i) => { e.rank = i + 1; });

    const result: PnlLeaderboardResult = {
      tokenMint,
      tokenSymbol: meta.symbol,
      tokenName: meta.name,
      currentPrice: meta.price,
      solUsdPrice: solUsdPrice > 0 ? solUsdPrice : undefined,
      entries: entries.slice(0, topN),
      totalWalletsAnalyzed: walletData.size,
    };

    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async traceFundFlow(
    seedWallet: string,
    maxDepth = 2,
    minAmountSol = 0.05,
    maxNodes = 50
  ): Promise<FundFlowResult> {
    const cacheKey = this.cache.buildKey('fund-flow', seedWallet, String(maxDepth), String(minAmountSol), String(maxNodes));
    const cached = await this.cache.get<FundFlowResult>(cacheKey);
    if (cached) return cached;

    const nodes: FlowNode[] = [];
    const edges: FlowEdge[] = [];
    const visited = new Set<string>();

    nodes.push({ address: seedWallet, depth: 0, receivedSol: 0, txCount: 0 });
    visited.add(seedWallet);

    const queue: Array<{ wallet: string; depth: number }> = [{ wallet: seedWallet, depth: 0 }];

    while (queue.length > 0 && nodes.length < maxNodes) {
      const { wallet, depth } = queue.shift()!;
      if (depth >= maxDepth) continue;

      try {
        const receivers = await this.provider.getOutgoingSolReceivers(wallet, 100);

        for (const r of receivers) {
          if (r.amountSol < minAmountSol) continue;
          if (nodes.length >= maxNodes) break;

          edges.push({
            from: wallet,
            to: r.address,
            amountSol: r.amountSol,
            txCount: r.txCount,
            firstDate: r.firstSeen,
          });

          if (!visited.has(r.address)) {
            visited.add(r.address);
            nodes.push({
              address: r.address,
              depth: depth + 1,
              receivedSol: r.amountSol,
              txCount: r.txCount,
              firstSeen: r.firstSeen,
            });
            queue.push({ wallet: r.address, depth: depth + 1 });
          }
        }

        await new Promise((r) => setTimeout(r, 300));
      } catch {
        // skip on error, continue BFS
      }
    }

    const totalTracked = edges
      .filter((e) => e.from === seedWallet)
      .reduce((s, e) => s + e.amountSol, 0);

    const result: FundFlowResult = { seed: seedWallet, maxDepth, minAmountSol, nodes, edges, totalTracked };
    await this.cache.set(cacheKey, result, 300);
    return result;
  }

  async getTokenTimeline(tokenMint: string): Promise<TokenTimelineResult> {
    const cacheKey = this.cache.buildKey('token-timeline', tokenMint);
    const cached = await this.cache.get<TokenTimelineResult>(cacheKey);
    if (cached) return cached;

    const [firstBuyersRes, bundleRes, sellRes] = await Promise.allSettled([
      this.getFirstBuyers(tokenMint, 5, 20),
      this.detectBundles(tokenMint, 100),
      this.detectCoordinatedSells(tokenMint, 100),
    ]);

    const buyers  = firstBuyersRes.status === 'fulfilled' ? firstBuyersRes.value  : null;
    const bundles = bundleRes.status     === 'fulfilled' ? bundleRes.value        : null;
    const sells   = sellRes.status       === 'fulfilled' ? sellRes.value          : null;

    const events: TimelineEvent[] = [];
    const bundledWallets = new Set<string>();

    if (bundles) {
      for (const group of bundles.bundles) {
        group.wallets.forEach((w) => bundledWallets.add(w.wallet));
        events.push({
          type: 'bundle' as TimelineEventType,
          slot: group.slot,
          timestamp: group.timestamp,
          label: `Bundle: ${group.wallets.length} wallets bought in the same slot`,
          wallets: group.wallets.map((w) => w.wallet),
          tokenAmount: group.totalTokens,
          severity: (group.wallets.length >= 5 ? 'danger' : 'warning') as TimelineSeverity,
        });
      }
    }

    if (buyers) {
      const nonBundled = buyers.buyers.filter((b) => !bundledWallets.has(b.wallet)).slice(0, 10);
      for (const buyer of nonBundled) {
        events.push({
          type: 'first-buy' as TimelineEventType,
          slot: buyer.firstBuySlot,
          timestamp: buyer.firstBuyTime,
          label: `Early buyer #${buyer.rank}`,
          wallets: [buyer.wallet],
          tokenAmount: buyer.firstBuyAmount,
          amountSol: buyer.solSpent,
          signature: buyer.signature,
          severity: 'info' as TimelineSeverity,
        });
      }
    }

    if (sells) {
      for (const group of sells.coordSells) {
        events.push({
          type: 'dump' as TimelineEventType,
          slot: group.slot,
          timestamp: group.timestamp,
          label: `Coordinated dump: ${group.wallets.length} wallets sold`,
          wallets: group.wallets.map((w) => w.wallet),
          tokenAmount: group.totalTokensSold,
          amountSol: group.totalSolReceived,
          severity: (group.wallets.length >= 5 ? 'danger' : 'warning') as TimelineSeverity,
        });
      }
    }

    events.sort((a, b) => a.slot - b.slot);

    let launchSlot: number | undefined;
    let launchTimestamp: Date | undefined;

    if (events.length > 0) {
      launchSlot = events[0].slot;
      launchTimestamp = events[0].timestamp;
      events.unshift({
        type: 'launch' as TimelineEventType,
        slot: launchSlot,
        timestamp: launchTimestamp,
        label: `Token launched${buyers?.tokenSymbol ? ': ' + buyers.tokenSymbol : ''}${buyers?.tokenName ? ' — ' + buyers.tokenName : ''}`,
        wallets: [],
        severity: 'info' as TimelineSeverity,
        minutesFromLaunch: 0,
      });
    }

    if (launchTimestamp) {
      const launchMs = new Date(launchTimestamp).getTime();
      for (const ev of events) {
        const evMs = new Date(ev.timestamp).getTime();
        ev.minutesFromLaunch = Math.max(0, Math.round((evMs - launchMs) / 60000));
      }
    }

    const firstBundle = events.find((e) => e.type === 'bundle');
    const firstDump   = events.find((e) => e.type === 'dump');

    const result: TokenTimelineResult = {
      tokenMint,
      tokenSymbol: buyers?.tokenSymbol,
      tokenName:   buyers?.tokenName,
      launchSlot,
      launchTimestamp,
      events,
      minutesToFirstBundle: firstBundle?.minutesFromLaunch,
      minutesToFirstDump:   firstDump?.minutesFromLaunch,
      totalEvents: events.length,
    };

    await this.cache.set(cacheKey, result, 180);
    return result;
  }

  async detectSnipers(
    tokenMint: string,
    maxSlotDelta = 10,
    topN = 30
  ): Promise<SniperResult> {
    const cacheKey = this.cache.buildKey('snipers', tokenMint, String(maxSlotDelta), String(topN));
    const cached = await this.cache.get<SniperResult>(cacheKey);
    if (cached) return cached;

    const [firstBuyersRes, bundleRes] = await Promise.allSettled([
      this.getFirstBuyers(tokenMint, 5, 50),
      this.detectBundles(tokenMint, 100),
    ]);

    const firstBuyers = firstBuyersRes.status === 'fulfilled' ? firstBuyersRes.value : null;
    const bundles     = bundleRes.status === 'fulfilled'     ? bundleRes.value       : null;

    if (!firstBuyers || firstBuyers.buyers.length === 0) {
      const empty: SniperResult = {
        tokenMint, launchSlot: 0, snipers: [], totalScanned: 0,
        ultraCount: 0, fastCount: 0, bundledSnipers: 0, totalSolSniped: 0,
      };
      await this.cache.set(cacheKey, empty, 120);
      return empty;
    }

    const launchSlot      = firstBuyers.buyers[0].firstBuySlot;
    const launchTimestamp = firstBuyers.buyers[0].firstBuyTime;
    const launchMs        = new Date(launchTimestamp).getTime();

    const bundledWallets = new Set<string>();
    if (bundles) {
      for (const group of bundles.bundles) {
        if (group.slot - launchSlot <= maxSlotDelta) {
          group.wallets.forEach((w) => bundledWallets.add(w.wallet));
        }
      }
    }

    const snipers: SniperEntry[] = [];

    for (const buyer of firstBuyers.buyers) {
      const slotDelta = buyer.firstBuySlot - launchSlot;
      if (slotDelta > maxSlotDelta) continue;

      const secondsDelta = Math.max(
        0,
        Math.round((new Date(buyer.firstBuyTime).getTime() - launchMs) / 1000)
      );

      const tier: SnipeTier =
        slotDelta === 0 ? 'ultra' :
        slotDelta <= 2  ? 'fast'  : 'normal';

      snipers.push({
        rank: buyer.rank,
        wallet: buyer.wallet,
        slot: buyer.firstBuySlot,
        slotDelta,
        secondsDelta,
        tokenAmount: buyer.firstBuyAmount,
        solSpent: buyer.solSpent,
        currentBalance: buyer.currentBalance,
        currentUsdValue: buyer.currentUsdValue,
        signature: buyer.signature,
        tier,
        isBundled: bundledWallets.has(buyer.wallet),
        status: buyer.currentBalance > 0 ? 'holding' : 'sold',
      });
    }

    snipers.sort((a, b) => a.slotDelta - b.slotDelta || a.rank - b.rank);

    const result: SniperResult = {
      tokenMint,
      tokenSymbol:    firstBuyers.tokenSymbol,
      tokenName:      firstBuyers.tokenName,
      currentPrice:   firstBuyers.currentPrice,
      launchSlot,
      launchTimestamp,
      snipers: snipers.slice(0, topN),
      totalScanned:   firstBuyers.buyers.length,
      ultraCount:     snipers.filter((s) => s.tier === 'ultra').length,
      fastCount:      snipers.filter((s) => s.tier === 'fast').length,
      bundledSnipers: snipers.filter((s) => s.isBundled).length,
      totalSolSniped: snipers.reduce((sum, s) => sum + (s.solSpent ?? 0), 0),
    };

    await this.cache.set(cacheKey, result, 120);
    return result;
  }

  async detectWashTrades(
    tokenMint: string,
    limit = 200,
    maxCycleSlots = 200
  ): Promise<WashTradeResult> {
    const cacheKey = this.cache.buildKey('wash-trades', tokenMint, String(limit), String(maxCycleSlots));
    const cached = await this.cache.get<WashTradeResult>(cacheKey);
    if (cached) return cached;

    const [tradesRes, metaRes] = await Promise.allSettled([
      this.provider.getTokenAllTrades(tokenMint, limit),
      this.provider.getTokenMeta(tokenMint),
    ]);

    const trades = tradesRes.status === 'fulfilled' ? tradesRes.value : [];
    const meta: TokenMeta = metaRes.status === 'fulfilled' ? metaRes.value : {};

    // Build per-wallet buy/sell lists
    type TradeSummary = { slot: number; tokenAmount: number; solAmount: number; signature: string };
    const buysByWallet  = new Map<string, TradeSummary[]>();
    const sellsByWallet = new Map<string, TradeSummary[]>();

    for (const trade of trades) {
      const map = trade.type === 'buy' ? buysByWallet : sellsByWallet;
      const arr = map.get(trade.wallet) ?? [];
      arr.push({ slot: trade.slot, tokenAmount: trade.tokenAmount, solAmount: trade.solAmount, signature: trade.signature });
      map.set(trade.wallet, arr);
    }

    // Find wallets with rapid buy-sell cycles
    const suspiciousCycles: WashCycle[] = [];
    const washWallets = new Set<string>();

    for (const [wallet, buys] of buysByWallet) {
      const walletSells = sellsByWallet.get(wallet);
      if (!walletSells) continue;

      for (const buy of buys) {
        for (const sell of walletSells) {
          const slotDelta = Math.abs(sell.slot - buy.slot);
          if (slotDelta <= maxCycleSlots) {
            washWallets.add(wallet);
            suspiciousCycles.push({
              wallet,
              buySlot:      buy.slot,
              sellSlot:     sell.slot,
              slotDelta,
              tokenAmount:  Math.min(buy.tokenAmount, sell.tokenAmount),
              solRoundTrip: buy.solAmount + sell.solAmount,
              netSolLoss:   buy.solAmount - sell.solAmount,
              buySignature:  buy.signature,
              sellSignature: sell.signature,
            });
          }
        }
      }
    }

    suspiciousCycles.sort((a, b) => a.slotDelta - b.slotDelta);

    // Find suspicious pairs: two wallets that each appear as both buyer and seller,
    // and their buy/sell slots overlap (coordinated opposite-direction trades)
    const pairMap = new Map<string, { interactions: number; totalTokens: number }>();

    const buyerWallets = [...buysByWallet.keys()];

    for (const buyer of buyerWallets) {
      // Candidate pairs: wallets that are ALSO buyers and ALSO sellers
      for (const seller of sellsByWallet.keys()) {
        if (buyer === seller) continue;
        if (!buysByWallet.has(seller) || !sellsByWallet.has(buyer)) continue;

        const buySlots  = buysByWallet.get(buyer)!.map((b) => b.slot);
        const sellSlots = sellsByWallet.get(seller)!.map((s) => s.slot);

        let interactions = 0;
        let totalTokens  = 0;
        for (const bs of buySlots) {
          for (const ss of sellSlots) {
            if (Math.abs(bs - ss) <= maxCycleSlots) {
              interactions++;
              const buyEntry  = buysByWallet.get(buyer)!.find((b) => b.slot === bs);
              const sellEntry = sellsByWallet.get(seller)!.find((s) => s.slot === ss);
              totalTokens += Math.min(buyEntry?.tokenAmount ?? 0, sellEntry?.tokenAmount ?? 0);
            }
          }
        }

        if (interactions >= 2) {
          const key = [buyer, seller].sort().join(':');
          const existing = pairMap.get(key);
          if (!existing || existing.interactions < interactions) {
            pairMap.set(key, { interactions, totalTokens });
          }
        }
      }
    }

    const suspiciousPairs: WashPair[] = [];
    for (const [key, data] of pairMap) {
      const [walletA, walletB] = key.split(':');
      suspiciousPairs.push({ walletA, walletB, interactions: data.interactions, totalTokenCirculated: data.totalTokens });
    }
    suspiciousPairs.sort((a, b) => b.interactions - a.interactions);

    const result: WashTradeResult = {
      tokenMint,
      tokenSymbol: meta.symbol,
      tokenName:   meta.name,
      totalTransactions: trades.length,
      suspiciousCycles:  suspiciousCycles.slice(0, 30),
      suspiciousPairs:   suspiciousPairs.slice(0, 10),
      totalWashVolume:   suspiciousCycles.reduce((s, c) => s + c.tokenAmount, 0),
      affectedWallets:   washWallets.size,
    };

    await this.cache.set(cacheKey, result, 180);
    return result;
  }

  async getMultiWalletPnl(wallets: string[], tokenMint: string): Promise<MultiWalletPnlResult> {
    const cacheKey = this.cache.buildKey(
      'multi-wallet-pnl',
      tokenMint,
      [...wallets].sort().join(',')
    );
    const cached = await this.cache.get<MultiWalletPnlResult>(cacheKey);
    if (cached) return cached;

    const [meta, solUsdPrice] = await Promise.all([
      this.provider.getTokenMeta(tokenMint).catch(() => ({} as TokenMeta)),
      this.provider.getSolUsdPrice().catch(() => 0),
    ]);

    const tokenPriceSol = solUsdPrice > 0 && meta.price ? meta.price / solUsdPrice : 0;

    const CONCURRENCY = 5;
    type WalletData = { solSpent: number; solReceived: number; tokensBought: number; tokensSold: number; currentBalance: number };
    const walletData = new Map<string, WalletData>();

    for (let i = 0; i < wallets.length; i += CONCURRENCY) {
      const chunk = wallets.slice(i, i + CONCURRENCY);
      await Promise.allSettled(
        chunk.map(async (wallet) => {
          const [activity, balance] = await Promise.all([
            this.provider.getWalletTokenActivity(wallet, tokenMint),
            this.provider.getTokenBalance(wallet, tokenMint),
          ]);
          walletData.set(wallet, { ...activity, currentBalance: balance });
        })
      );
      if (i + CONCURRENCY < wallets.length) await new Promise((r) => setTimeout(r, 400));
    }

    const entries: MultiWalletPnlEntry[] = [];

    for (const [wallet, data] of walletData) {
      if (data.solSpent === 0 && data.solReceived === 0 && data.currentBalance === 0) continue;

      const realizedPnl    = data.solReceived - data.solSpent;
      const unrealizedPnlSol = tokenPriceSol > 0 ? data.currentBalance * tokenPriceSol : undefined;
      const totalPnlSol    = realizedPnl + (unrealizedPnlSol ?? 0);
      const roi            = data.solSpent > 0 ? (totalPnlSol / data.solSpent) * 100 : undefined;
      const currentUsdValue = meta.price ? data.currentBalance * meta.price : undefined;

      const status: PnlStatus =
        data.currentBalance > 0 && data.solReceived === 0 ? 'holding' :
        data.currentBalance > 0                           ? 'partial'  : 'sold';

      entries.push({
        wallet,
        solSpent: data.solSpent,
        solReceived: data.solReceived,
        currentBalance: data.currentBalance,
        currentUsdValue,
        realizedPnl,
        unrealizedPnlSol,
        totalPnlSol,
        roi,
        status,
      });
    }

    entries.sort((a, b) => b.totalPnlSol - a.totalPnlSol);

    const totalSolSpent         = entries.reduce((s, e) => s + e.solSpent, 0);
    const totalSolReceived      = entries.reduce((s, e) => s + e.solReceived, 0);
    const totalRealizedPnl      = totalSolReceived - totalSolSpent;
    const totalUnrealizedPnlSol = entries.some((e) => e.unrealizedPnlSol !== undefined)
      ? entries.reduce((s, e) => s + (e.unrealizedPnlSol ?? 0), 0)
      : undefined;
    const totalPnlSol = totalRealizedPnl + (totalUnrealizedPnlSol ?? 0);

    const result: MultiWalletPnlResult = {
      tokenMint,
      tokenSymbol:          meta.symbol,
      tokenName:            meta.name,
      currentPrice:         meta.price,
      solUsdPrice:          solUsdPrice > 0 ? solUsdPrice : undefined,
      entries,
      totalSolSpent,
      totalSolReceived,
      totalRealizedPnl,
      totalUnrealizedPnlSol,
      totalPnlSol,
      walletsAnalyzed:      wallets.length,
      walletsWithActivity:  entries.length,
    };

    await this.cache.set(cacheKey, result, 90);
    return result;
  }

  formatVolume(sol: number): string {
    return formatVolume(sol);
  }
}
