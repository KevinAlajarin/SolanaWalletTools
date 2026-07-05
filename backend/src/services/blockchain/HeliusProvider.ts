import axios, { AxiosInstance } from 'axios';
import type { IBlockchainProvider, SolSender, SolReceiver, RawHolder, TokenMeta, WalletAgeSummary, TradeEvent } from './IBlockchainProvider.js';
import type {
  ParsedTransaction,
  TokenTransferInfo,
  WalletPortfolio,
  TokenHolding,
  BundleDetectResult,
  BundleEntry,
  FirstBuyersResult,
  CoordSellResult,
  PaginationParams,
  TransactionType,
} from '../../models/types.js';
import { isValidSolanaAddress, lamportsToSol } from '../../utils/solana.js';

interface HeliusEnhancedTransaction {
  signature: string;
  timestamp: number;
  slot: number;
  fee: number;
  feePayer: string;
  type: string;
  source: string;
  description: string;
  nativeTransfers: Array<{
    fromUserAccount: string;
    toUserAccount: string;
    amount: number;
  }>;
  tokenTransfers: Array<{
    fromUserAccount: string;
    toUserAccount: string;
    fromTokenAccount: string;
    toTokenAccount: string;
    tokenAmount: number;
    decimals: number;
    mint: string;
    tokenStandard: string;
  }>;
  accountData: Array<{
    account: string;
    nativeBalanceChange: number;
    tokenBalanceChanges: Array<{
      mint: string;
      rawTokenAmount: { tokenAmount: string; decimals: number };
      userAccount: string;
    }>;
  }>;
  transactionError: null | object;
}

interface HeliusTokenBalance {
  mint: string;
  amount: string;
  decimals: number;
  tokenAccount: string;
}

export class HeliusProvider implements IBlockchainProvider {
  readonly name = 'helius';
  private readonly client: AxiosInstance;
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly rpcUrl: string;

  constructor(apiKey: string) {
    this.apiKey = apiKey;
    this.baseUrl = 'https://api.helius.xyz/v0';
    this.rpcUrl = `https://mainnet.helius-rpc.com/?api-key=${apiKey}`;

    this.client = axios.create({
      timeout: 30_000,
      headers: { 'Content-Type': 'application/json' },
    });
  }

  isValidAddress(address: string): boolean {
    return isValidSolanaAddress(address);
  }

  async getSolBalance(address: string): Promise<number> {
    const response = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0',
      id: 1,
      method: 'getBalance',
      params: [address],
    });
    const lamports = response.data?.result?.value ?? 0;
    return lamportsToSol(lamports);
  }

  async getTokenBalance(address: string, tokenAddress: string): Promise<number> {
    const response = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0',
      id: 1,
      method: 'getTokenAccountsByOwner',
      params: [
        address,
        { mint: tokenAddress },
        { encoding: 'jsonParsed' },
      ],
    });

    const accounts = response.data?.result?.value ?? [];
    if (accounts.length === 0) return 0;

    const amount = accounts[0]?.account?.data?.parsed?.info?.tokenAmount;
    if (!amount) return 0;

    return parseFloat(amount.uiAmountString ?? '0');
  }

  private async sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async getWithRetry(url: string, params: Record<string, string | number>) {
    try {
      return await this.client.get(url, { params });
    } catch (err) {
      const status = (err as { response?: { status: number } }).response?.status;
      if (status === 429) {
        // Wait 1.5s and retry once — stays within free-tier rate limits
        await this.sleep(1500);
        return this.client.get(url, { params });
      }
      throw err;
    }
  }

  async getTransactionHistory(
    address: string,
    params: PaginationParams = {}
  ): Promise<ParsedTransaction[]> {
    const limit = Math.min(params.limit ?? 100, 100);
    const url = `${this.baseUrl}/addresses/${address}/transactions`;

    const queryParams: Record<string, string | number> = {
      'api-key': this.apiKey,
      limit,
      type: 'TRANSFER',
    };
    if (params.before) {
      queryParams.before = params.before;
    }

    const response = await this.getWithRetry(url, queryParams);
    const rawData = response.data;

    if (!Array.isArray(rawData)) {
      console.warn('[Helius] Unexpected response format for', address, typeof rawData);
      return [];
    }

    const results: ParsedTransaction[] = [];
    for (const tx of rawData as HeliusEnhancedTransaction[]) {
      try {
        results.push(this.parseEnhancedTransaction(tx, address));
      } catch (err) {
        console.warn('[Helius] Failed to parse tx', tx?.signature, (err as Error).message);
      }
    }
    return results;
  }

  async getTokenTransfers(
    address: string,
    tokenAddress?: string,
    params: PaginationParams = {}
  ): Promise<TokenTransferInfo[]> {
    const limit = Math.min(params.limit ?? 100, 100);
    const url = `${this.baseUrl}/addresses/${address}/transactions`;

    const queryParams: Record<string, string | number> = {
      'api-key': this.apiKey,
      limit,
      type: 'TRANSFER',
    };
    if (params.before) queryParams.before = params.before;

    const response = await this.client.get(url, { params: queryParams });
    const rawTxs: HeliusEnhancedTransaction[] = response.data ?? [];

    const transfers: TokenTransferInfo[] = [];

    for (const tx of rawTxs) {
      for (const transfer of tx.tokenTransfers ?? []) {
        if (tokenAddress && transfer.mint !== tokenAddress) continue;

        transfers.push({
          signature: tx.signature,
          tokenAddress: transfer.mint,
          sender: transfer.fromUserAccount,
          receiver: transfer.toUserAccount,
          amount: transfer.tokenAmount,
          decimals: transfer.decimals,
          timestamp: new Date(tx.timestamp * 1000),
        });
      }
    }

    return transfers;
  }

  async getTokenMetadata(mintAddress: string): Promise<{ symbol?: string; name?: string }> {
    try {
      const url = `${this.baseUrl}/token-metadata`;
      const response = await this.client.post(url, {
        mintAccounts: [mintAddress],
        includeOffChain: true,
        disableCache: false,
      }, {
        params: { 'api-key': this.apiKey },
      });

      const meta = response.data?.[0];
      if (!meta) return {};

      return {
        symbol: meta.onChainMetadata?.metadata?.data?.symbol
          || meta.offChainMetadata?.metadata?.symbol,
        name: meta.onChainMetadata?.metadata?.data?.name
          || meta.offChainMetadata?.metadata?.name,
      };
    } catch {
      return {};
    }
  }

  async getWalletAgeSummary(wallet: string): Promise<WalletAgeSummary> {
    const MAX_PAGES = 5;
    const PAGE_SIZE = 100;
    let before: string | undefined;
    let firstTxDate: Date | null = null;
    let totalTxCount = 0;
    let isEstablished = false;

    for (let page = 0; page < MAX_PAGES; page++) {
      const res = await this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 1,
        method: 'getSignaturesForAddress',
        params: [wallet, { limit: PAGE_SIZE, ...(before ? { before } : {}) }],
      });

      const sigs: Array<{ signature: string; blockTime: number | null; err: unknown }> =
        res.data?.result ?? [];
      if (sigs.length === 0) break;

      totalTxCount += sigs.filter((s) => !s.err).length;

      // Last entry = oldest on this page (API returns newest-first)
      const oldest = sigs[sigs.length - 1];
      if (oldest.blockTime) firstTxDate = new Date(oldest.blockTime * 1000);
      before = oldest.signature;

      if (sigs.length < PAGE_SIZE) break;
      if (page === MAX_PAGES - 1) isEstablished = true;
    }

    return { firstTxDate, totalTxCount, isEstablished };
  }

  async getTokenMeta(tokenMint: string): Promise<TokenMeta> {
    const data = await this.getTokenData([tokenMint]);
    return data[tokenMint] ?? {};
  }

  async getTokenTopHolders(tokenMint: string, topN = 20): Promise<{ holders: RawHolder[]; totalSupply: number }> {
    // Get top 20 token accounts by balance + total supply in parallel
    const [largestRes, supplyRes] = await Promise.all([
      this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 1,
        method: 'getTokenLargestAccounts',
        params: [tokenMint],
      }),
      this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 2,
        method: 'getTokenSupply',
        params: [tokenMint],
      }),
    ]);

    const tokenAccounts: Array<{ address: string; uiAmount: number }> =
      largestRes.data?.result?.value ?? [];
    const totalSupply: number = supplyRes.data?.result?.value?.uiAmount ?? 0;

    if (tokenAccounts.length === 0) return { holders: [], totalSupply };

    // Resolve token account addresses → owner wallets
    const addresses = tokenAccounts.map((a) => a.address);
    const multiRes = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0', id: 3,
      method: 'getMultipleAccounts',
      params: [addresses, { encoding: 'jsonParsed' }],
    });

    const accounts: Array<{ data?: { parsed?: { info?: { owner?: string } } } } | null> =
      multiRes.data?.result?.value ?? [];

    const holders: RawHolder[] = [];
    for (let i = 0; i < tokenAccounts.length && holders.length < topN; i++) {
      const owner = accounts[i]?.data?.parsed?.info?.owner;
      const balance = tokenAccounts[i].uiAmount;
      if (owner && balance > 0) {
        holders.push({ wallet: owner, balance });
      }
    }

    return { holders, totalSupply };
  }

  async getFirstBuyers(tokenMint: string, maxPages = 10, topN = 30): Promise<FirstBuyersResult> {
    // Paginate getSignaturesForAddress backwards (newest→oldest) to reach genesis txs
    const PAGE_SIZE = 100;
    const allSigs: Array<{ signature: string; slot: number; blockTime: number | null }> = [];
    let before: string | undefined;
    let reachedGenesis = false;

    for (let page = 0; page < maxPages; page++) {
      const res = await this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 1,
        method: 'getSignaturesForAddress',
        params: [tokenMint, { limit: PAGE_SIZE, ...(before ? { before } : {}) }],
      });
      const pageData: Array<{ signature: string; slot: number; blockTime: number | null; err: unknown }> =
        res.data?.result ?? [];
      if (pageData.length === 0) { reachedGenesis = true; break; }

      for (const s of pageData) {
        if (!s.err) allSigs.push({ signature: s.signature, slot: s.slot, blockTime: s.blockTime });
      }
      before = pageData[pageData.length - 1].signature;
      if (pageData.length < PAGE_SIZE) { reachedGenesis = true; break; }
    }

    if (allSigs.length === 0) {
      return { tokenMint, buyers: [], totalScanned: 0, reachedGenesis };
    }

    // Sort ascending — oldest first (those are the first buyers)
    allSigs.sort((a, b) => a.slot - b.slot);

    // Enrich oldest signatures in batches until we find topN unique buyers
    const firstBuyByWallet = new Map<string, {
      slot: number; timestamp: Date; tokenAmount: number; solSpent?: number; signature: string;
    }>();
    const ENRICH_BATCH = 100;

    for (let i = 0; i < allSigs.length && firstBuyByWallet.size < topN; i += ENRICH_BATCH) {
      const batch = allSigs.slice(i, i + ENRICH_BATCH).map((s) => s.signature);
      try {
        const res = await this.client.post(
          `${this.baseUrl}/transactions`,
          { transactions: batch },
          { params: { 'api-key': this.apiKey }, timeout: 15_000 }
        );
        const txs: HeliusEnhancedTransaction[] = Array.isArray(res.data) ? res.data : [];
        txs.sort((a, b) => (a.slot ?? 0) - (b.slot ?? 0));

        for (const tx of txs) {
          if (tx.transactionError) continue;
          const ts = tx.timestamp ? new Date(tx.timestamp * 1000) : new Date();

          for (const transfer of tx.tokenTransfers ?? []) {
            if (transfer.mint !== tokenMint || transfer.tokenAmount <= 0) continue;
            const wallet = transfer.toUserAccount;
            if (!wallet || firstBuyByWallet.has(wallet)) continue;

            // Estimate SOL spent: SOL outflow from this wallet in same tx
            const solOut = (tx.nativeTransfers ?? [])
              .filter((t) => t.fromUserAccount === wallet)
              .reduce((s, t) => s + t.amount, 0);

            firstBuyByWallet.set(wallet, {
              slot: tx.slot ?? 0,
              timestamp: ts,
              tokenAmount: transfer.tokenAmount,
              solSpent: solOut > 0 ? lamportsToSol(solOut) : undefined,
              signature: tx.signature,
            });
          }
        }
      } catch { /* skip batch */ }
    }

    // Take the topN earliest buyers
    const sorted = [...firstBuyByWallet.entries()]
      .sort(([, a], [, b]) => a.slot - b.slot)
      .slice(0, topN);

    // Get current price
    let currentPrice: number | undefined;
    try {
      const dexRes = await this.client.get(
        `https://api.dexscreener.com/tokens/v1/solana/${tokenMint}`,
        { timeout: 8_000 }
      );
      const pairs = (dexRes.data ?? []) as Array<{ priceUsd?: string; liquidity?: { usd?: number } }>;
      if (pairs.length > 0) {
        const best = pairs.sort((a, b) => (b.liquidity?.usd ?? 0) - (a.liquidity?.usd ?? 0))[0];
        const p = parseFloat(best.priceUsd ?? '0');
        if (p > 0) currentPrice = p;
      }
    } catch { /* no price */ }

    // Get current balances in parallel (batches of 10 to respect rate limits)
    const BALANCE_BATCH = 10;
    const buyers: FirstBuyersResult['buyers'] = [];

    for (let i = 0; i < sorted.length; i += BALANCE_BATCH) {
      const chunk = sorted.slice(i, i + BALANCE_BATCH);
      const balances = await Promise.allSettled(
        chunk.map(([wallet]) => this.getTokenBalance(wallet, tokenMint))
      );
      chunk.forEach(([wallet, info], j) => {
        const currentBalance = balances[j].status === 'fulfilled' ? balances[j].value : 0;
        buyers.push({
          rank: i + j + 1,
          wallet,
          firstBuySlot: info.slot,
          firstBuyTime: info.timestamp,
          firstBuyAmount: info.tokenAmount,
          solSpent: info.solSpent,
          currentBalance,
          currentUsdValue: currentPrice != null ? currentBalance * currentPrice : undefined,
          signature: info.signature,
        });
      });
      if (i + BALANCE_BATCH < sorted.length) await this.sleep(300);
    }

    // Get token metadata
    const meta = await this.getTokenData([tokenMint]);
    const tokenMeta = meta[tokenMint] ?? {};

    return {
      tokenMint,
      tokenSymbol: tokenMeta.symbol,
      tokenName: tokenMeta.name,
      currentPrice,
      buyers,
      totalScanned: allSigs.length,
      reachedGenesis,
    };
  }

  async detectBundles(tokenMint: string, limit = 100): Promise<BundleDetectResult> {
    // Step 1: get recent signatures involving the mint via RPC
    const sigsRes = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0',
      id: 1,
      method: 'getSignaturesForAddress',
      params: [tokenMint, { limit }],
    });

    const sigInfos: Array<{ signature: string; slot: number; blockTime: number | null; err: unknown }> =
      sigsRes.data?.result ?? [];

    if (sigInfos.length === 0) {
      return { tokenMint, totalTransactions: 0, bundles: [], soloTransactions: 0 };
    }

    const slotBySignature = new Map(
      sigInfos.map((s) => [s.signature, { slot: s.slot, blockTime: s.blockTime }])
    );

    // Step 2: enrich with Helius enhanced transactions (up to 100 per batch)
    const BATCH = 100;
    const allSignatures = sigInfos.filter((s) => !s.err).map((s) => s.signature);
    const enhanced: HeliusEnhancedTransaction[] = [];

    for (let i = 0; i < allSignatures.length; i += BATCH) {
      const batch = allSignatures.slice(i, i + BATCH);
      try {
        const res = await this.client.post(
          `${this.baseUrl}/transactions`,
          { transactions: batch },
          { params: { 'api-key': this.apiKey }, timeout: 15_000 }
        );
        if (Array.isArray(res.data)) enhanced.push(...res.data);
      } catch { /* skip batch */ }
    }

    // Step 3: group token recipients by slot
    const slotMap = new Map<number, { timestamp: Date; entries: Map<string, BundleEntry> }>();

    for (const tx of enhanced) {
      if (tx.transactionError) continue;

      const meta = slotBySignature.get(tx.signature);
      const slot = tx.slot ?? meta?.slot;
      if (!slot) continue;

      const timestamp = tx.timestamp
        ? new Date(tx.timestamp * 1000)
        : meta?.blockTime
        ? new Date(meta.blockTime * 1000)
        : new Date();

      for (const transfer of tx.tokenTransfers ?? []) {
        if (transfer.mint !== tokenMint) continue;
        if (!transfer.toUserAccount || transfer.tokenAmount <= 0) continue;

        if (!slotMap.has(slot)) slotMap.set(slot, { timestamp, entries: new Map() });
        const slotData = slotMap.get(slot)!;
        const existing = slotData.entries.get(transfer.toUserAccount);
        if (existing) {
          existing.tokenAmount += transfer.tokenAmount;
        } else {
          slotData.entries.set(transfer.toUserAccount, {
            wallet: transfer.toUserAccount,
            tokenAmount: transfer.tokenAmount,
            signature: tx.signature,
          });
        }
      }
    }

    // Step 4: split into bundles (2+ wallets) vs solo
    const bundles: BundleDetectResult['bundles'] = [];
    let soloTransactions = 0;

    for (const [slot, { timestamp, entries }] of slotMap) {
      const wallets = [...entries.values()];
      if (wallets.length >= 2) {
        bundles.push({
          slot,
          timestamp,
          wallets,
          totalTokens: wallets.reduce((s, e) => s + e.tokenAmount, 0),
        });
      } else {
        soloTransactions++;
      }
    }

    bundles.sort((a, b) => b.wallets.length - a.wallets.length || b.slot - a.slot);

    return { tokenMint, totalTransactions: allSignatures.length, bundles, soloTransactions };
  }

  async detectCoordinatedSells(tokenMint: string, limit = 100): Promise<CoordSellResult> {
    const sigsRes = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0', id: 1,
      method: 'getSignaturesForAddress',
      params: [tokenMint, { limit }],
    });

    const sigInfos: Array<{ signature: string; slot: number; blockTime: number | null; err: unknown }> =
      sigsRes.data?.result ?? [];

    if (sigInfos.length === 0) {
      return { tokenMint, totalTransactions: 0, coordSells: [], soloSells: 0, totalSellers: 0 };
    }

    const slotBySignature = new Map(
      sigInfos.map((s) => [s.signature, { slot: s.slot, blockTime: s.blockTime }])
    );

    const allSignatures = sigInfos.filter((s) => !s.err).map((s) => s.signature);
    const enhanced: HeliusEnhancedTransaction[] = [];
    const BATCH = 100;

    for (let i = 0; i < allSignatures.length; i += BATCH) {
      try {
        const res = await this.client.post(
          `${this.baseUrl}/transactions`,
          { transactions: allSignatures.slice(i, i + BATCH) },
          { params: { 'api-key': this.apiKey }, timeout: 15_000 }
        );
        if (Array.isArray(res.data)) enhanced.push(...res.data);
      } catch { /* skip batch */ }
    }

    const slotMap = new Map<number, { timestamp: Date; entries: Map<string, import('../../models/types.js').SellEntry> }>();
    const allSellers = new Set<string>();

    for (const tx of enhanced) {
      if (tx.transactionError) continue;

      const meta = slotBySignature.get(tx.signature);
      const slot = tx.slot ?? meta?.slot;
      if (!slot) continue;

      const timestamp = tx.timestamp
        ? new Date(tx.timestamp * 1000)
        : meta?.blockTime ? new Date(meta.blockTime * 1000) : new Date();

      for (const transfer of tx.tokenTransfers ?? []) {
        if (transfer.mint !== tokenMint || !transfer.fromUserAccount || transfer.tokenAmount <= 0) continue;

        const seller = transfer.fromUserAccount;

        // Only count as a sell if the seller received SOL in the same tx (swap, not a transfer)
        const sellerAccount = (tx.accountData ?? []).find((a) => a.account === seller);
        const netSol = sellerAccount ? lamportsToSol(sellerAccount.nativeBalanceChange) : 0;
        if (netSol <= 0) continue;

        allSellers.add(seller);

        if (!slotMap.has(slot)) slotMap.set(slot, { timestamp, entries: new Map() });
        const slotData = slotMap.get(slot)!;
        const existing = slotData.entries.get(seller);
        if (existing) {
          existing.tokenAmount += transfer.tokenAmount;
          existing.solReceived += netSol;
        } else {
          slotData.entries.set(seller, {
            wallet: seller,
            tokenAmount: transfer.tokenAmount,
            solReceived: netSol,
            signature: tx.signature,
          });
        }
      }
    }

    const coordSells: CoordSellResult['coordSells'] = [];
    let soloSells = 0;

    for (const [slot, { timestamp, entries }] of slotMap) {
      const wallets = [...entries.values()];
      if (wallets.length >= 2) {
        coordSells.push({
          slot,
          timestamp,
          wallets,
          totalTokensSold: wallets.reduce((s, e) => s + e.tokenAmount, 0),
          totalSolReceived: wallets.reduce((s, e) => s + e.solReceived, 0),
        });
      } else {
        soloSells++;
      }
    }

    coordSells.sort((a, b) => b.wallets.length - a.wallets.length || b.slot - a.slot);

    return {
      tokenMint,
      totalTransactions: allSignatures.length,
      coordSells,
      soloSells,
      totalSellers: allSellers.size,
    };
  }

  async getIncomingSolSenders(address: string, limit = 100): Promise<SolSender[]> {
    const url = `${this.baseUrl}/addresses/${address}/transactions`;
    const response = await this.getWithRetry(url, {
      'api-key': this.apiKey,
      limit,
      type: 'TRANSFER',
    });

    const rawData = response.data;
    if (!Array.isArray(rawData)) return [];

    const senders: Record<string, { txCount: number; firstSeen: Date }> = {};

    for (const tx of rawData as HeliusEnhancedTransaction[]) {
      const txDate = new Date(tx.timestamp * 1000);
      for (const transfer of tx.nativeTransfers ?? []) {
        if (
          transfer.toUserAccount === address &&
          transfer.fromUserAccount !== address &&
          transfer.amount > 0
        ) {
          const s = transfer.fromUserAccount;
          if (!senders[s]) {
            senders[s] = { txCount: 0, firstSeen: txDate };
          }
          senders[s].txCount++;
          if (txDate < senders[s].firstSeen) senders[s].firstSeen = txDate;
        }
      }
    }

    return Object.entries(senders)
      .map(([address, d]) => ({ address, txCount: d.txCount, firstSeen: d.firstSeen }))
      .sort((a, b) => b.txCount - a.txCount);
  }

  async getOutgoingSolReceivers(address: string, limit = 100): Promise<SolReceiver[]> {
    const url = `${this.baseUrl}/addresses/${address}/transactions`;
    const response = await this.getWithRetry(url, {
      'api-key': this.apiKey,
      limit,
      type: 'TRANSFER',
    });

    const rawData = response.data;
    if (!Array.isArray(rawData)) return [];

    const receivers: Record<string, { amountSol: number; txCount: number; firstSeen: Date }> = {};

    for (const tx of rawData as HeliusEnhancedTransaction[]) {
      if (tx.transactionError) continue;
      const txDate = new Date(tx.timestamp * 1000);
      for (const transfer of tx.nativeTransfers ?? []) {
        if (
          transfer.fromUserAccount === address &&
          transfer.toUserAccount !== address &&
          transfer.amount > 0
        ) {
          const r = transfer.toUserAccount;
          const sol = lamportsToSol(transfer.amount);
          if (!receivers[r]) receivers[r] = { amountSol: 0, txCount: 0, firstSeen: txDate };
          receivers[r].amountSol += sol;
          receivers[r].txCount++;
          if (txDate < receivers[r].firstSeen) receivers[r].firstSeen = txDate;
        }
      }
    }

    return Object.entries(receivers)
      .map(([addr, d]) => ({ address: addr, amountSol: d.amountSol, txCount: d.txCount, firstSeen: d.firstSeen }))
      .sort((a, b) => b.amountSol - a.amountSol);
  }

  async getSolUsdPrice(): Promise<number> {
    return this.getSolPrice();
  }

  async getWalletTokenActivity(wallet: string, tokenMint: string): Promise<{
    solSpent: number;
    solReceived: number;
    tokensBought: number;
    tokensSold: number;
  }> {
    const url = `${this.baseUrl}/addresses/${wallet}/transactions`;
    let response;
    try {
      response = await this.getWithRetry(url, { 'api-key': this.apiKey, limit: 100, type: 'TRANSFER' });
    } catch {
      return { solSpent: 0, solReceived: 0, tokensBought: 0, tokensSold: 0 };
    }

    const rawData = response.data;
    if (!Array.isArray(rawData)) return { solSpent: 0, solReceived: 0, tokensBought: 0, tokensSold: 0 };

    let solSpent = 0;
    let solReceived = 0;
    let tokensBought = 0;
    let tokensSold = 0;

    for (const tx of rawData as HeliusEnhancedTransaction[]) {
      if (tx.transactionError) continue;

      const tokenIn = (tx.tokenTransfers ?? []).filter(
        (t) => t.mint === tokenMint && t.toUserAccount === wallet && t.tokenAmount > 0
      );
      const tokenOut = (tx.tokenTransfers ?? []).filter(
        (t) => t.mint === tokenMint && t.fromUserAccount === wallet && t.tokenAmount > 0
      );

      if (tokenIn.length === 0 && tokenOut.length === 0) continue;

      // Use accountData nativeBalanceChange for accurate SOL delta (includes fees)
      const walletAccount = (tx.accountData ?? []).find((a) => a.account === wallet);
      const netSolChange = walletAccount ? lamportsToSol(walletAccount.nativeBalanceChange) : 0;

      if (tokenIn.length > 0) {
        tokensBought += tokenIn.reduce((s, t) => s + t.tokenAmount, 0);
        if (netSolChange < 0) solSpent += Math.abs(netSolChange);
      }
      if (tokenOut.length > 0) {
        tokensSold += tokenOut.reduce((s, t) => s + t.tokenAmount, 0);
        if (netSolChange > 0) solReceived += netSolChange;
      }
    }

    return { solSpent, solReceived, tokensBought, tokensSold };
  }

  async getWalletPortfolio(address: string): Promise<WalletPortfolio> {
    const [solBalance, rawTokens] = await Promise.all([
      this.getSolBalance(address),
      this.getAllTokenAccounts(address),
    ]);

    const mints = rawTokens.map((t) => t.mint);
    const [solUsdPrice, tokenData] = await Promise.all([
      this.getSolPrice(),
      mints.length > 0 ? this.getTokenData(mints) : Promise.resolve({} as Record<string, { name?: string; symbol?: string; price?: number }>),
    ]);

    const solUsdValue = solBalance * solUsdPrice;

    const tokens: TokenHolding[] = rawTokens.map((t) => {
      const data = tokenData[t.mint] ?? {};
      return {
        mint: t.mint,
        symbol: data.symbol,
        name: data.name,
        logoUri: data.logoUri,
        amount: t.amount,
        decimals: t.decimals,
        usdPrice: data.price || undefined,
        usdValue: data.price ? t.amount * data.price : undefined,
      };
    });

    tokens.sort((a, b) => (b.usdValue ?? -1) - (a.usdValue ?? -1));

    const totalUsdValue = solUsdValue + tokens.reduce((sum, t) => sum + (t.usdValue ?? 0), 0);

    return { address, solBalance, solUsdPrice, solUsdValue, tokens, totalUsdValue };
  }

  private async getAllTokenAccounts(
    address: string
  ): Promise<Array<{ mint: string; amount: number; decimals: number }>> {
    const SPL_PROGRAM = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
    const TOKEN2022_PROGRAM = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';

    const [splRes, t22Res] = await Promise.all([
      this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 1,
        method: 'getTokenAccountsByOwner',
        params: [address, { programId: SPL_PROGRAM }, { encoding: 'jsonParsed' }],
      }),
      this.client.post(this.rpcUrl, {
        jsonrpc: '2.0', id: 2,
        method: 'getTokenAccountsByOwner',
        params: [address, { programId: TOKEN2022_PROGRAM }, { encoding: 'jsonParsed' }],
      }),
    ]);

    const allAccounts: unknown[] = [
      ...(splRes.data?.result?.value ?? []),
      ...(t22Res.data?.result?.value ?? []),
    ];

    const result: Array<{ mint: string; amount: number; decimals: number }> = [];

    for (const acc of allAccounts) {
      try {
        const info = (acc as { account: { data: { parsed: { info: { mint: string; tokenAmount: { uiAmount: number; decimals: number } } } } } }).account.data.parsed.info;
        const amount = info.tokenAmount.uiAmount ?? 0;
        if (amount > 0) {
          result.push({ mint: info.mint, amount, decimals: info.tokenAmount.decimals });
        }
      } catch {
        // skip malformed accounts
      }
    }

    return result;
  }

  private async getSolPrice(): Promise<number> {
    try {
      const r = await this.client.get(
        'https://api.binance.com/api/v3/ticker/price?symbol=SOLUSDT',
        { timeout: 5_000 }
      );
      const price = parseFloat(r.data?.price ?? '0');
      if (price > 0) return price;
    } catch { /* try fallback */ }
    try {
      const r = await this.client.get(
        'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd',
        { timeout: 5_000 }
      );
      return r.data?.solana?.usd ?? 0;
    } catch {
      return 0;
    }
  }

  private async getTokenData(
    mints: string[]
  ): Promise<Record<string, { name?: string; symbol?: string; price?: number }>> {
    if (mints.length === 0) return {};

    const result: Record<string, { name?: string; symbol?: string; price?: number; logoUri?: string }> = {};
    const foundOnDex = new Set<string>();
    const CHUNK_SIZE = 30;

    // DexScreener: prices + name + symbol in one call
    for (let i = 0; i < mints.length; i += CHUNK_SIZE) {
      const chunk = mints.slice(i, i + CHUNK_SIZE);
      try {
        const response = await this.client.get(
          `https://api.dexscreener.com/tokens/v1/solana/${chunk.join(',')}`,
          { timeout: 10_000 }
        );

        const rawData = response.data;
        console.log('[DexScreener] raw response type:', typeof rawData, Array.isArray(rawData) ? `array[${rawData.length}]` : JSON.stringify(rawData)?.slice(0, 200));

        const pairs = (rawData ?? []) as Array<{
          baseToken?: { address?: string; name?: string; symbol?: string };
          priceUsd?: string;
          liquidity?: { usd?: number };
          info?: { imageUrl?: string };
        }>;

        const bestLiq: Record<string, number> = {};
        for (const pair of pairs) {
          const mint = pair.baseToken?.address;
          if (!mint) continue;
          const liq = pair.liquidity?.usd ?? 0;
          if (liq > (bestLiq[mint] ?? -1)) {
            bestLiq[mint] = liq;
            const price = parseFloat(pair.priceUsd ?? '0');
            result[mint] = {
              name: pair.baseToken?.name,
              symbol: pair.baseToken?.symbol,
              price: price > 0 ? price : undefined,
              logoUri: pair.info?.imageUrl,
            };
            foundOnDex.add(mint);
          }
        }
        console.log('[DexScreener] found mints:', [...foundOnDex]);
      } catch (err) {
        console.error('[DexScreener] chunk failed:', (err as Error).message);
      }
    }

    // Helius metadata fallback for tokens not listed on any DEX
    const missing = mints.filter((m) => !foundOnDex.has(m));
    if (missing.length > 0) {
      try {
        const response = await this.client.post(
          `${this.baseUrl}/token-metadata`,
          { mintAccounts: missing, includeOffChain: true, disableCache: false },
          { params: { 'api-key': this.apiKey } }
        );
        for (const meta of (response.data as unknown[]) ?? []) {
          const m = meta as {
            account: string;
            onChainMetadata?: { metadata?: { data?: { symbol?: string; name?: string } } };
            offChainMetadata?: { metadata?: { symbol?: string; name?: string } };
          };
          result[m.account] = {
            symbol: m.onChainMetadata?.metadata?.data?.symbol?.replace(/\0/g, '').trim()
              || m.offChainMetadata?.metadata?.symbol,
            name: m.onChainMetadata?.metadata?.data?.name?.replace(/\0/g, '').trim()
              || m.offChainMetadata?.metadata?.name,
          };
        }
      } catch { /* metadata fallback failed */ }
    }

    return result;
  }

  private parseEnhancedTransaction(
    tx: HeliusEnhancedTransaction,
    forAddress: string
  ): ParsedTransaction {
    const timestamp = new Date(tx.timestamp * 1000);
    const hasTokenTransfers = tx.tokenTransfers?.length > 0;
    const hasNativeTransfers = tx.nativeTransfers?.length > 0;

    let sender = tx.feePayer;
    let receiver = '';
    let amount = 0;
    let tokenAddress: string | undefined;
    let tokenSymbol: string | undefined;
    let tokenAmount: number | undefined;
    let txType: TransactionType = 'UNKNOWN';

    if (hasNativeTransfers) {
      const relevantTransfer = tx.nativeTransfers.find(
        (t) => t.fromUserAccount === forAddress || t.toUserAccount === forAddress
      ) ?? tx.nativeTransfers[0];

      sender = relevantTransfer.fromUserAccount;
      receiver = relevantTransfer.toUserAccount;
      amount = lamportsToSol(relevantTransfer.amount);
      txType = 'SOL_TRANSFER';
    }

    if (hasTokenTransfers) {
      const relevantTransfer = tx.tokenTransfers.find(
        (t) => t.fromUserAccount === forAddress || t.toUserAccount === forAddress
      ) ?? tx.tokenTransfers[0];

      if (relevantTransfer) {
        sender = relevantTransfer.fromUserAccount || sender;
        receiver = relevantTransfer.toUserAccount || receiver;
        tokenAddress = relevantTransfer.mint;
        tokenAmount = relevantTransfer.tokenAmount;
        txType = hasNativeTransfers ? 'SWAP' : 'TOKEN_TRANSFER';
      }
    }

    const heliusTypeMap: Record<string, TransactionType> = {
      NFT_MINT: 'NFT_MINT',
      NFT_SALE: 'NFT_SALE',
      SWAP: 'SWAP',
      TRANSFER: hasTokenTransfers ? 'TOKEN_TRANSFER' : 'SOL_TRANSFER',
    };

    if (tx.type in heliusTypeMap) {
      txType = heliusTypeMap[tx.type];
    }

    return {
      signature: tx.signature,
      timestamp,
      sender,
      receiver,
      amount,
      fee: lamportsToSol(tx.fee),
      tokenAddress,
      tokenSymbol,
      tokenAmount,
      txType,
      status: tx.transactionError ? 'failed' : 'confirmed',
      slot: tx.slot,
    };
  }

  async getTokenAllTrades(tokenMint: string, limit = 200): Promise<TradeEvent[]> {
    const sigsRes = await this.client.post(this.rpcUrl, {
      jsonrpc: '2.0', id: 1,
      method: 'getSignaturesForAddress',
      params: [tokenMint, { limit }],
    });

    const sigInfos: Array<{ signature: string; slot: number; blockTime: number | null; err: unknown }> =
      sigsRes.data?.result ?? [];
    if (sigInfos.length === 0) return [];

    const slotBySignature = new Map(
      sigInfos.map((s) => [s.signature, { slot: s.slot, blockTime: s.blockTime }])
    );
    const allSignatures = sigInfos.filter((s) => !s.err).map((s) => s.signature);
    const enhanced: HeliusEnhancedTransaction[] = [];
    const BATCH = 100;

    for (let i = 0; i < allSignatures.length; i += BATCH) {
      try {
        const res = await this.client.post(
          `${this.baseUrl}/transactions`,
          { transactions: allSignatures.slice(i, i + BATCH) },
          { params: { 'api-key': this.apiKey }, timeout: 15_000 }
        );
        if (Array.isArray(res.data)) enhanced.push(...res.data);
      } catch { /* skip batch */ }
    }

    const trades: TradeEvent[] = [];

    for (const tx of enhanced) {
      if (tx.transactionError) continue;

      const meta = slotBySignature.get(tx.signature);
      const slot = tx.slot ?? meta?.slot;
      if (!slot) continue;

      const timestamp = tx.timestamp
        ? new Date(tx.timestamp * 1000)
        : meta?.blockTime ? new Date(meta.blockTime * 1000) : new Date();

      const accountData = tx.accountData ?? [];

      for (const transfer of tx.tokenTransfers ?? []) {
        if (transfer.mint !== tokenMint || transfer.tokenAmount <= 0) continue;

        // SELL: fromUserAccount sent tokens AND received SOL (real swap)
        if (transfer.fromUserAccount) {
          const sellerData = accountData.find((a) => a.account === transfer.fromUserAccount);
          const solReceived = sellerData ? lamportsToSol(sellerData.nativeBalanceChange) : 0;
          if (solReceived > 0) {
            trades.push({
              type: 'sell',
              wallet: transfer.fromUserAccount,
              slot,
              timestamp,
              tokenAmount: transfer.tokenAmount,
              solAmount: solReceived,
              signature: tx.signature,
            });
          }
        }

        // BUY: toUserAccount received tokens AND paid SOL (real swap)
        if (transfer.toUserAccount) {
          const buyerData = accountData.find((a) => a.account === transfer.toUserAccount);
          const solSpent = buyerData ? -lamportsToSol(buyerData.nativeBalanceChange) : 0;
          if (solSpent > 0) {
            trades.push({
              type: 'buy',
              wallet: transfer.toUserAccount,
              slot,
              timestamp,
              tokenAmount: transfer.tokenAmount,
              solAmount: solSpent,
              signature: tx.signature,
            });
          }
        }
      }
    }

    return trades;
  }
}
