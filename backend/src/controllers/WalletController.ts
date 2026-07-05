import type { Request, Response, NextFunction } from 'express';
import type { WalletAnalyzer } from '../services/analyzer/WalletAnalyzer.js';
import type { PathFinder } from '../services/analyzer/PathFinder.js';
import { isValidSolanaAddress } from '../utils/solana.js';
import type { ApiResponse } from '../models/types.js';

export class WalletController {
  constructor(
    private readonly analyzer: WalletAnalyzer,
    private readonly pathFinder: PathFinder
  ) {}

  getHistory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const address = req.params.address as string;
      const limitRaw = req.query.limit;
      const limitStr = typeof limitRaw === 'string' ? limitRaw : '50';
      const limit = Math.min(parseInt(limitStr) || 50, 100);

      if (!isValidSolanaAddress(address)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Solana address',
        } satisfies ApiResponse<never>);
      }

      const transactions = await this.analyzer.fetchAndCacheWalletHistory(address, limit);

      return res.json({
        success: true,
        data: {
          address,
          transactions,
          count: transactions.length,
        },
      });
    } catch (err) {
      next(err);
    }
  };

  compareWallets = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { walletA, walletB } = req.body as { walletA: string; walletB: string };

      if (!isValidSolanaAddress(walletA) || !isValidSolanaAddress(walletB)) {
        return res.status(400).json({
          success: false,
          error: 'One or both Solana addresses are invalid',
        } satisfies ApiResponse<never>);
      }

      if (walletA === walletB) {
        return res.status(400).json({
          success: false,
          error: 'Wallet addresses must be different',
        } satisfies ApiResponse<never>);
      }

      const relation = await this.analyzer.analyzeDirectRelation(walletA, walletB);

      return res.json({
        success: true,
        data: relation,
      } satisfies ApiResponse<typeof relation>);
    } catch (err) {
      next(err);
    }
  };

  findPaths = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { walletA, walletB, maxDepth = 2 } = req.body as {
        walletA: string;
        walletB: string;
        maxDepth?: number;
      };

      if (!isValidSolanaAddress(walletA) || !isValidSolanaAddress(walletB)) {
        return res.status(400).json({
          success: false,
          error: 'One or both Solana addresses are invalid',
        } satisfies ApiResponse<never>);
      }

      const depth = Math.min(Math.max(parseInt(String(maxDepth)) || 2, 1), 5);

      const result = await this.pathFinder.findPaths(walletA, walletB, depth);

      return res.json({
        success: true,
        data: result,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getBalance = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const address = req.params.address as string;

      if (!isValidSolanaAddress(address)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid Solana address',
        } satisfies ApiResponse<never>);
      }

      const portfolio = await this.analyzer.getWalletPortfolio(address);

      return res.json({
        success: true,
        data: portfolio,
      } satisfies ApiResponse<typeof portfolio>);
    } catch (err) {
      next(err);
    }
  };

  findTokenHolderOverlap = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMints, minOverlap = 2 } = req.body as { tokenMints: string[]; minOverlap?: number };

      if (!Array.isArray(tokenMints) || tokenMints.length < 2) {
        return res.status(400).json({ success: false, error: 'Provide at least 2 token mint addresses' } satisfies ApiResponse<never>);
      }
      if (tokenMints.length > 5) {
        return res.status(400).json({ success: false, error: 'Maximum 5 token mints per request' } satisfies ApiResponse<never>);
      }
      const invalid = tokenMints.filter((m) => !isValidSolanaAddress(m));
      if (invalid.length > 0) {
        return res.status(400).json({ success: false, error: `Invalid mint address: ${invalid[0]}` } satisfies ApiResponse<never>);
      }

      const result = await this.analyzer.findTokenHolderOverlap(tokenMints, Math.max(2, minOverlap));
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  analyzeWalletAges = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, wallets, scanDepth = 'standard' } = req.body as {
        tokenMint?: string;
        wallets?: string[];
        scanDepth?: 'quick' | 'standard' | 'deep';
      };

      if (!tokenMint && (!wallets || wallets.length === 0)) {
        return res.status(400).json({
          success: false,
          error: 'Provide a token mint or a list of wallets',
        } satisfies ApiResponse<never>);
      }

      if (tokenMint && !isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint' } satisfies ApiResponse<never>);
      }

      const pageMap: Record<string, number> = { quick: 3, standard: 10, deep: 20 };
      const maxPages = pageMap[scanDepth] ?? 10;

      let walletsToAnalyze: string[] = [];
      let firstBuyDates: Map<string, Date> | undefined;

      if (tokenMint) {
        // Auto-fetch first buyers + their buy dates
        const buyers = await this.analyzer.getFirstBuyers(tokenMint, maxPages, 20);
        walletsToAnalyze = buyers.buyers.map((b) => b.wallet);
        firstBuyDates = new Map(
          buyers.buyers.map((b) => [b.wallet, new Date(b.firstBuyTime as unknown as string)])
        );
        // Merge with any manually provided wallets
        if (wallets?.length) {
          const extra = wallets.filter((w) => isValidSolanaAddress(w) && !walletsToAnalyze.includes(w));
          walletsToAnalyze.push(...extra.slice(0, 10));
        }
      } else {
        walletsToAnalyze = (wallets ?? []).filter((w) => isValidSolanaAddress(w)).slice(0, 30);
      }

      if (walletsToAnalyze.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid wallets to analyze' } satisfies ApiResponse<never>);
      }

      const result = await this.analyzer.analyzeWalletAges(walletsToAnalyze, tokenMint, firstBuyDates);

      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getTopHolders = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, topN = 15 } = req.body as { tokenMint: string; topN?: number };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid token mint address',
        } satisfies ApiResponse<never>);
      }

      const safeTopN = Math.min(Math.max(parseInt(String(topN)) || 15, 5), 20);
      const result = await this.analyzer.analyzeTopHolders(tokenMint, safeTopN);

      return res.json({
        success: true,
        data: result,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getFirstBuyers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, scanDepth = 'standard', topN = 30 } = req.body as {
        tokenMint: string;
        scanDepth?: 'quick' | 'standard' | 'deep';
        topN?: number;
      };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid token mint address',
        } satisfies ApiResponse<never>);
      }

      const pageMap: Record<string, number> = { quick: 3, standard: 10, deep: 20 };
      const maxPages = pageMap[scanDepth] ?? 10;
      const safeTopN = Math.min(Math.max(parseInt(String(topN)) || 30, 5), 50);

      const result = await this.analyzer.getFirstBuyers(tokenMint, maxPages, safeTopN);

      return res.json({
        success: true,
        data: result,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  detectCoordinatedSells = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, limit = 100 } = req.body as { tokenMint: string; limit?: number };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const txLimit = Math.min(Math.max(parseInt(String(limit)) || 100, 10), 200);
      const result = await this.analyzer.detectCoordinatedSells(tokenMint, txLimit);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  detectBundles = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, limit = 100 } = req.body as { tokenMint: string; limit?: number };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid token mint address',
        } satisfies ApiResponse<never>);
      }

      const txLimit = Math.min(Math.max(parseInt(String(limit)) || 100, 10), 200);
      const result = await this.analyzer.detectBundles(tokenMint, txLimit);

      return res.json({
        success: true,
        data: result,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  findCommonFunders = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { wallets } = req.body as { wallets: string[] };

      if (!Array.isArray(wallets) || wallets.length < 2) {
        return res.status(400).json({
          success: false,
          error: 'Provide at least 2 wallet addresses',
        } satisfies ApiResponse<never>);
      }

      if (wallets.length > 20) {
        return res.status(400).json({
          success: false,
          error: 'Maximum 20 wallets per request',
        } satisfies ApiResponse<never>);
      }

      const invalid = wallets.filter((w) => !isValidSolanaAddress(w));
      if (invalid.length > 0) {
        return res.status(400).json({
          success: false,
          error: `Invalid address(es): ${invalid.join(', ')}`,
        } satisfies ApiResponse<never>);
      }

      const result = await this.analyzer.findCommonFunders(wallets);

      return res.json({
        success: true,
        data: result,
      } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  buildClusterMap = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, topN = 20 } = req.body as { tokenMint: string; topN?: number };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const safeTopN = Math.min(Math.max(parseInt(String(topN)) || 20, 5), 30);
      const result = await this.analyzer.buildClusterMap(tokenMint, safeTopN);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getPnlLeaderboard = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, topN = 20 } = req.body as { tokenMint: string; topN?: number };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const safeTopN = Math.min(Math.max(parseInt(String(topN)) || 20, 5), 30);
      const result = await this.analyzer.getPnlLeaderboard(tokenMint, safeTopN);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  traceFundFlow = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { seedWallet, maxDepth = 2, minAmountSol = 0.05, maxNodes = 50 } = req.body as {
        seedWallet: string;
        maxDepth?: number;
        minAmountSol?: number;
        maxNodes?: number;
      };

      if (!isValidSolanaAddress(seedWallet)) {
        return res.status(400).json({ success: false, error: 'Invalid seed wallet address' } satisfies ApiResponse<never>);
      }

      const safeDepth = Math.min(Math.max(parseInt(String(maxDepth)) || 2, 1), 3);
      const safeMin = Math.max(parseFloat(String(minAmountSol)) || 0.05, 0.001);
      const safeMax = Math.min(Math.max(parseInt(String(maxNodes)) || 50, 5), 100);

      const result = await this.analyzer.traceFundFlow(seedWallet, safeDepth, safeMin, safeMax);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getMultiWalletPnl = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { wallets, tokenMint } = req.body as { wallets: string[]; tokenMint: string };

      if (!Array.isArray(wallets) || wallets.length === 0) {
        return res.status(400).json({ success: false, error: 'Provide at least one wallet address' } satisfies ApiResponse<never>);
      }
      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const validWallets = wallets.filter(isValidSolanaAddress).slice(0, 20);
      if (validWallets.length === 0) {
        return res.status(400).json({ success: false, error: 'No valid Solana addresses provided' } satisfies ApiResponse<never>);
      }

      const result = await this.analyzer.getMultiWalletPnl(validWallets, tokenMint);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  detectWashTrades = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, limit = 200, maxCycleSlots = 200 } = req.body as {
        tokenMint: string;
        limit?: number;
        maxCycleSlots?: number;
      };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const safeLimit = Math.min(Math.max(parseInt(String(limit)) || 200, 50), 500);
      const safeSlots = Math.min(Math.max(parseInt(String(maxCycleSlots)) || 200, 10), 1000);

      const result = await this.analyzer.detectWashTrades(tokenMint, safeLimit, safeSlots);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  detectSnipers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint, maxSlotDelta = 10, topN = 30 } = req.body as {
        tokenMint: string;
        maxSlotDelta?: number;
        topN?: number;
      };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const safeDelta = Math.min(Math.max(parseInt(String(maxSlotDelta)) || 10, 1), 50);
      const safeTopN  = Math.min(Math.max(parseInt(String(topN)) || 30, 5), 50);

      const result = await this.analyzer.detectSnipers(tokenMint, safeDelta, safeTopN);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  getTokenTimeline = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { tokenMint } = req.body as { tokenMint: string };

      if (!isValidSolanaAddress(tokenMint)) {
        return res.status(400).json({ success: false, error: 'Invalid token mint address' } satisfies ApiResponse<never>);
      }

      const result = await this.analyzer.getTokenTimeline(tokenMint);
      return res.json({ success: true, data: result } satisfies ApiResponse<typeof result>);
    } catch (err) {
      next(err);
    }
  };

  analyzeToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { wallet, tokenAddress } = req.body as {
        wallet: string;
        tokenAddress: string;
      };

      if (!isValidSolanaAddress(wallet)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid wallet address',
        } satisfies ApiResponse<never>);
      }

      if (!isValidSolanaAddress(tokenAddress)) {
        return res.status(400).json({
          success: false,
          error: 'Invalid token contract address',
        } satisfies ApiResponse<never>);
      }

      const analysis = await this.analyzer.analyzeTokenActivity(wallet, tokenAddress);

      return res.json({
        success: true,
        data: analysis,
      } satisfies ApiResponse<typeof analysis>);
    } catch (err) {
      next(err);
    }
  };
}
