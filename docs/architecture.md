# Architecture Overview

## Request Flow

```
Browser → Next.js Frontend
         → /api/backend/* (Next.js rewrite proxy)
         → Express Backend (localhost:3001)
         → CacheService (SQLite check)
         → HeliusProvider (if cache miss)
         → Helius API
         → WalletRepository (persist to SQLite)
         → Response
```

## Layer Responsibilities

### Frontend (Next.js)
- UI rendering (React Server + Client Components)
- `walletApi` client in `src/lib/api.ts` wraps all backend calls
- React Flow for graph visualization
- Recharts for time-series charts
- All pages are Client Components (`'use client'`) due to user interaction

### Backend (Express)
- **Controllers**: HTTP in/out, validation, error formatting
- **Services/Blockchain**: `IBlockchainProvider` → `HeliusProvider` — all Helius API calls
- **Services/Analyzer**: `WalletAnalyzer` — fetches, normalizes, persists; `PathFinder` — BFS
- **Services/Cache**: `CacheService` — TTL-based cache backed by SQLite `AnalysisCache` table
- **Repositories**: `WalletRepository` — all Prisma/SQLite operations
- **Middleware**: Error handler, rate limiter

### Database (SQLite via Prisma)
- `Wallet`: known addresses with first/last seen timestamps
- `Transaction`: parsed on-chain transactions with sender/receiver/amount
- `TokenTransfer`: token-specific transfers with mint address
- `WalletRelation`: discovered connections (path, depth, volume) — avoids re-traversal
- `AnalysisCache`: general TTL cache for API responses

## BFS Path Finding

```
findPaths(walletA, walletB, maxDepth=2):
  queue = [(walletA, path=[walletA], depth=0)]
  visited = Set()

  while queue not empty:
    current = queue.dequeue()
    if current.wallet == walletB: record path
    if current.depth >= maxDepth: skip
    
    counterparties = getWalletCounterparties(current.wallet)
    for each counterparty:
      if not in path:
        if counterparty == walletB: record path immediately
        else: enqueue(counterparty, path+[counterparty], depth+1)
```

Counterparties are fetched from SQLite first (cached from prior analysis),
then from Helius if not found locally.

## Caching Strategy

| Operation | TTL | Key |
|-----------|-----|-----|
| Tx history | 5 min | `tx-history:{address}:{limit}` |
| Counterparties | 10 min | `counterparties:{address}` |
| Token analysis | 5 min | `token-analysis:{wallet}:{token}` |

## Provider Abstraction

```typescript
interface IBlockchainProvider {
  name: string
  getTransactionHistory(address, params?): Promise<ParsedTransaction[]>
  getTokenTransfers(address, tokenAddress?, params?): Promise<TokenTransferInfo[]>
  getTokenBalance(address, tokenAddress): Promise<number>
  getSolBalance(address): Promise<number>
  isValidAddress(address): boolean
}
```

Current implementation: `HeliusProvider` (Enhanced Transactions API v0).
To swap providers: implement the interface, inject in `index.ts`.
