# SolTracker — Solana Wallet Intelligence

On-chain investigation tool for analyzing wallet relationships and token activity on Solana. Similar in concept to a simplified Arkham Intelligence / Bubblemaps.

## Features

- **Compare Wallets**: Find direct transactions between two wallets (SOL + tokens, dates, history)
- **Path Finder**: Detect indirect connections via BFS graph traversal (up to 3 hops)
- **Token Analysis**: Analyze buy/sell activity, PnL, and current balance for any token
- **Wallet History**: Browse complete transaction history with type filtering

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | Next.js 15, TypeScript, Tailwind CSS |
| Graph | React Flow |
| Charts | Recharts |
| Backend | Node.js, Express, TypeScript |
| Database | SQLite via Prisma ORM |
| Blockchain | Helius API (Enhanced Transactions) |

## Project Structure

```
SolanaWalletTracker/
├── frontend/          # Next.js 15 App Router
│   └── src/
│       ├── app/       # Pages
│       ├── components/
│       │   ├── ui/    # Button, Card, Input, Badge
│       │   ├── graph/ # WalletGraph (React Flow)
│       │   └── layout/
│       ├── lib/       # API client + helpers
│       └── types/     # Shared TypeScript interfaces
├── backend/           # Express REST API
│   └── src/
│       ├── controllers/
│       ├── services/
│       │   ├── blockchain/  # HeliusProvider (IBlockchainProvider)
│       │   ├── analyzer/    # WalletAnalyzer + PathFinder (BFS)
│       │   └── cache/       # SQLite-backed cache
│       ├── repositories/    # Prisma data access
│       ├── routes/
│       ├── middleware/
│       └── utils/
├── database/          # SQLite file (auto-created)
└── docs/
```

## Prerequisites

- Node.js 18+
- A [Helius](https://helius.dev) API key (free tier works)

## Setup

### 1. Clone and configure environment

```bash
cp .env.example backend/.env
cp .env.example frontend/.env.local
```

Edit `backend/.env` with your `HELIUS_API_KEY`.

### 2. Install dependencies

```bash
# Backend
cd backend
npm install

# Frontend
cd ../frontend
npm install
```

### 3. Initialize database

```bash
cd backend
npm run db:push
npm run db:generate
```

### 4. Start development servers

**Terminal 1 — Backend:**
```bash
cd backend
npm run dev
# Runs on http://localhost:3001
```

**Terminal 2 — Frontend:**
```bash
cd frontend
npm run dev
# Runs on http://localhost:3000
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Health check |
| GET | `/api/wallet/history/:address` | Wallet transaction history |
| POST | `/api/wallet/compare` | Compare two wallets (direct relation) |
| POST | `/api/wallet/paths` | Find paths between wallets (BFS) |
| POST | `/api/wallet/token-analysis` | Token buy/sell analysis |

### POST /api/wallet/compare
```json
{ "walletA": "...", "walletB": "..." }
```

### POST /api/wallet/paths
```json
{ "walletA": "...", "walletB": "...", "maxDepth": 2 }
```

### POST /api/wallet/token-analysis
```json
{ "wallet": "...", "tokenAddress": "..." }
```

## Architecture Decisions

### Why SQLite + Prisma as cache?
Helius has rate limits. SQLite acts as a persistent cache — already-fetched transactions aren't re-requested. Prisma provides type-safe access and easy migrations.

### Why separated backend (not Next.js API routes)?
Path finding with BFS can be CPU/IO intensive. A separate Express server can scale independently and avoids Vercel serverless function timeouts.

### Why IBlockchainProvider interface?
Decouples business logic from the specific blockchain API. To swap from Helius to QuickNode or direct RPC, only the provider implementation changes.

### BFS for path finding
Breadth-First Search guarantees finding the shortest path first. Configurable max depth (1-3) controls API request count and response time.

## Extending the Provider

To add a new blockchain data provider:

```typescript
// backend/src/services/blockchain/MyProvider.ts
import type { IBlockchainProvider } from './IBlockchainProvider.js';

export class MyProvider implements IBlockchainProvider {
  readonly name = 'myprovider';
  // implement all interface methods
}
```

Then swap it in `backend/src/index.ts`:
```typescript
const provider = new MyProvider(process.env.MY_API_KEY!);
```

## Rate Limits

- Helius free tier: 10 req/s, 1M credits/month
- Backend applies a 30 req/min rate limiter per IP
- Results are cached in SQLite for 5 minutes (configurable)
