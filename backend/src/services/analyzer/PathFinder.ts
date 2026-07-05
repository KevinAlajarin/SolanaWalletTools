import type { WalletAnalyzer } from './WalletAnalyzer.js';
import type { PathFindingResult, WalletPath } from '../../models/types.js';
import { formatVolume } from '../../utils/solana.js';

interface QueueEntry {
  wallet: string;
  path: string[];
  depth: number;
}

const MAX_COUNTERPARTIES_PER_WALLET = 25;

const TIME_LIMITS_MS: Record<number, number> = {
  1: 15_000,
  2: 25_000,
  3: 40_000,
  4: 60_000,
  5: 80_000,
};

const WALLET_BUDGETS: Record<number, number> = {
  1: 40,
  2: 100,
  3: 180,
  4: 250,
  5: 350,
};

export class PathFinder {
  constructor(private readonly analyzer: WalletAnalyzer) {}

  async findPaths(
    walletA: string,
    walletB: string,
    maxDepth: number = 2
  ): Promise<PathFindingResult> {
    // Pre-check direct 1-hop connection in both directions before full BFS
    const directPath = await this.checkDirectConnection(walletA, walletB);
    if (directPath) {
      console.log('[PathFinder] Direct 1-hop connection confirmed, running full BFS');
    }

    const forward = await this.findPathsDirected(walletA, walletB, maxDepth);

    if (forward.found || forward.timedOut) {
      // Merge pre-checked direct path if BFS missed it
      if (directPath && !forward.paths.some((p) => p.depth === 1)) {
        forward.paths.unshift(directPath);
        forward.paths.sort((a, b) => a.depth - b.depth);
        forward.found = true;
      }
      return forward;
    }

    // No paths found A→B — if we confirmed a direct connection, return it
    if (directPath) {
      return {
        found: true,
        paths: [directPath],
        analyzedWallets: forward.analyzedWallets,
        timedOut: false,
      };
    }

    // Try reverse B→A (handles asymmetric counterparty detection)
    const reverse = await this.findPathsDirected(walletB, walletA, maxDepth);

    if (reverse.found) {
      return {
        found: true,
        paths: reverse.paths.map((p) => ({
          ...p,
          path: [...p.path].reverse(),
        })),
        analyzedWallets: forward.analyzedWallets + reverse.analyzedWallets,
        timedOut: reverse.timedOut,
      };
    }

    return {
      found: false,
      paths: [],
      analyzedWallets: forward.analyzedWallets + reverse.analyzedWallets,
      timedOut: reverse.timedOut,
    };
  }

  private async checkDirectConnection(walletA: string, walletB: string): Promise<WalletPath | null> {
    try {
      const [counterpartiesA, counterpartiesB] = await Promise.all([
        this.analyzer.getWalletCounterparties(walletA),
        this.analyzer.getWalletCounterparties(walletB),
      ]);
      const directAtoB = counterpartiesA.includes(walletB);
      const directBtoA = counterpartiesB.includes(walletA);
      if (directAtoB || directBtoA) {
        return await this.computePathStats([walletA, walletB]);
      }
    } catch {
      // Non-fatal — BFS will still run
    }
    return null;
  }

  private async findPathsDirected(
    walletA: string,
    walletB: string,
    maxDepth: number
  ): Promise<PathFindingResult> {
    const maxWallets = WALLET_BUDGETS[maxDepth] ?? 180;
    const timeLimitMs = TIME_LIMITS_MS[maxDepth] ?? 50_000;
    const startTime = Date.now();

    const foundPaths: WalletPath[] = [];
    const visited = new Set<string>();
    const queue: QueueEntry[] = [{ wallet: walletA, path: [walletA], depth: 0 }];

    let analyzedWallets = 0;
    let timedOut = false;

    while (queue.length > 0) {
      if (analyzedWallets >= maxWallets) break;

      const elapsed = Date.now() - startTime;
      if (elapsed >= timeLimitMs) {
        timedOut = true;
        console.warn(`[PathFinder] Time limit reached (${elapsed}ms) after ${analyzedWallets} wallets`);
        break;
      }

      const current = queue.shift()!;
      const { wallet, path, depth } = current;

      if (visited.has(wallet)) continue;
      visited.add(wallet);
      analyzedWallets++;

      if (wallet === walletB) {
        try {
          const pathStats = await this.computePathStats(path);
          foundPaths.push(pathStats);
        } catch (err) {
          console.warn('[PathFinder] computePathStats failed:', path.join('→'), (err as Error).message);
          foundPaths.push({
            path,
            depth: path.length - 1,
            transactions: 0,
            volume: 0,
            volumeDisplay: 'unknown',
          });
        }
        continue;
      }

      if (depth >= maxDepth) continue;

      let counterparties: string[] = [];
      try {
        counterparties = await this.analyzer.getWalletCounterparties(wallet);
        counterparties = counterparties.slice(0, MAX_COUNTERPARTIES_PER_WALLET);
      } catch (err) {
        console.warn(`[PathFinder] Skipping ${wallet}:`, (err as Error).message);
        continue;
      }

      for (const counterparty of counterparties) {
        if (!counterparty || path.includes(counterparty)) continue;

        if (counterparty === walletB) {
          const fullPath = [...path, walletB];
          try {
            const pathStats = await this.computePathStats(fullPath);
            foundPaths.push(pathStats);
          } catch (err) {
            console.warn('[PathFinder] computePathStats failed:', fullPath.join('→'), (err as Error).message);
            foundPaths.push({
              path: fullPath,
              depth: fullPath.length - 1,
              transactions: 0,
              volume: 0,
              volumeDisplay: 'unknown',
            });
          }
        } else if (depth + 1 < maxDepth) {
          queue.push({
            wallet: counterparty,
            path: [...path, counterparty],
            depth: depth + 1,
          });
        }
      }
    }

    foundPaths.sort((a, b) => a.depth - b.depth);

    console.log(`[PathFinder] Done (${walletA.slice(0, 6)}→${walletB.slice(0, 6)}): ${analyzedWallets} wallets, ${foundPaths.length} paths, ${Date.now() - startTime}ms${timedOut ? ' (timed out)' : ''}`);

    return {
      found: foundPaths.length > 0,
      paths: foundPaths,
      analyzedWallets,
      timedOut,
    };
  }

  private async computePathStats(path: string[]): Promise<WalletPath> {
    let totalTransactions = 0;
    let totalVolume = 0;
    const hops = [];

    for (let i = 0; i < path.length - 1; i++) {
      const relation = await this.analyzer.analyzeDirectRelation(path[i], path[i + 1]);
      totalTransactions += relation.totalTransactions;
      totalVolume += relation.totalVolumeSol;

      const types = [...new Set(relation.transactions.map((tx) => tx.txType))];
      const dates = relation.transactions.map((tx) => tx.timestamp.getTime());

      hops.push({
        from: path[i],
        to: path[i + 1],
        transactions: relation.totalTransactions,
        volumeSol: relation.totalVolumeSol,
        volumeDisplay: formatVolume(relation.totalVolumeSol),
        types,
        firstDate: dates.length > 0 ? new Date(Math.min(...dates)) : undefined,
        lastDate: dates.length > 0 ? new Date(Math.max(...dates)) : undefined,
      });
    }

    return {
      path,
      depth: path.length - 1,
      transactions: totalTransactions,
      volume: totalVolume,
      volumeDisplay: formatVolume(totalVolume),
      hops,
    };
  }
}
