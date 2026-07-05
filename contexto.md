# SolTracker — Contexto completo del proyecto

> Leer este archivo al inicio de cada conversación para tener contexto inmediato de lo que está hecho, cómo está estructurado el proyecto y qué es lo próximo a implementar.

---

## Descripción general

**SolTracker** es una herramienta full-stack de análisis de wallets en Solana, enfocada en detectar patrones sospechosos: insiders coordinados, bundle buying, wallets nuevas comprando en lanzamientos, fondos compartidos entre wallets, etc.

- **Objetivo principal**: investigación on-chain de tokens de Solana (memecoins, pump.fun, etc.)
- **Usuario**: el dueño del proyecto, desarrollador, trabaja en Windows 10, PowerShell

---

## Stack tecnológico

### Backend (`/backend`)
- **Runtime**: Node.js + TypeScript (ESM, `"type": "module"`)
- **Framework**: Express.js
- **Base de datos**: SQLite via **Prisma ORM** (archivo `prisma/dev.db`)
- **Cache**: tabla `AnalysisCache` en SQLite con TTL (clase `CacheService`)
- **API blockchain**: **Helius** (RPC + Enhanced Transactions API)
- **Precios / metadatos de tokens**: **DexScreener API**
- **Rate limiting**: `express-rate-limit` (30 req/min en `/api`)
- **Puerto**: `3001`

### Frontend (`/frontend`)
- **Framework**: Next.js 14 (App Router, `'use client'` donde sea necesario)
- **Estilos**: Tailwind CSS con tema oscuro custom
- **HTTP client**: Axios (llama directo al backend en `localhost:3001`, bypass del proxy de Next.js para evitar el timeout de 50s)
- **Iconos**: Lucide React
- **Grafos**: ReactFlow (usado en FundFlowGraph y ClusterGraph)
- **Puerto**: `3000`

---

## Variables de entorno

### Backend (`backend/.env`)
```
HELIUS_API_KEY=<tu_api_key>
DATABASE_URL="file:./prisma/dev.db"
PORT=3001
FRONTEND_URL=http://localhost:3000
```

### Frontend (`frontend/.env.local`)
```
NEXT_PUBLIC_BACKEND_URL=http://localhost:3001
```

---

## Estructura de archivos

```
SolanaWalletTracker/
├── contexto.md                          ← este archivo
├── backend/
│   ├── src/
│   │   ├── index.ts                     ← bootstrap: Express, Prisma, DI manual
│   │   ├── models/
│   │   │   └── types.ts                 ← TODOS los interfaces/types del backend
│   │   ├── services/
│   │   │   ├── blockchain/
│   │   │   │   ├── IBlockchainProvider.ts  ← interfaz + TradeEvent + todos los aux interfaces
│   │   │   │   └── HeliusProvider.ts       ← implementación real con Helius/DexScreener
│   │   │   ├── analyzer/
│   │   │   │   ├── WalletAnalyzer.ts    ← lógica de negocio + cache (14 métodos principales)
│   │   │   │   └── PathFinder.ts        ← BFS para paths entre wallets
│   │   │   └── cache/
│   │   │       └── CacheService.ts      ← get/set/invalidate sobre AnalysisCache (SQLite)
│   │   ├── controllers/
│   │   │   └── WalletController.ts      ← handlers HTTP, validación de inputs
│   │   ├── routes/
│   │   │   └── wallet.routes.ts         ← registro de todas las rutas
│   │   ├── repositories/
│   │   │   └── WalletRepository.ts      ← persistencia de wallets en DB
│   │   ├── middleware/
│   │   │   └── errorHandler.ts          ← manejo global de errores
│   │   └── utils/
│   │       └── solana.ts                ← isValidSolanaAddress, lamportsToSol, etc.
│   └── prisma/
│       ├── schema.prisma
│       └── dev.db
└── frontend/
    └── src/
        ├── app/
        │   ├── layout.tsx               ← layout raíz (Sidebar + main)
        │   ├── page.tsx                 ← Dashboard (2 secciones: Wallet Tools + Token Investigation)
        │   ├── balance/page.tsx
        │   ├── compare/page.tsx
        │   ├── paths/page.tsx
        │   ├── history/page.tsx
        │   ├── token/page.tsx
        │   ├── common-funder/page.tsx
        │   ├── bundle-detect/page.tsx
        │   ├── first-buyers/page.tsx
        │   ├── top-holders/page.tsx
        │   ├── wallet-age/page.tsx
        │   ├── token-overlap/page.tsx
        │   ├── fund-flow/page.tsx
        │   ├── pnl-leaderboard/page.tsx
        │   ├── coord-sell/page.tsx
        │   ├── cluster-map/page.tsx
        │   ├── timeline/page.tsx
        │   ├── snipers/page.tsx
        │   ├── wash-trades/page.tsx
        │   └── multi-pnl/page.tsx
        ├── components/
        │   ├── layout/
        │   │   ├── Sidebar.tsx          ← navegación lateral (todos los ítems)
        │   │   └── Header.tsx           ← header de página
        │   ├── ui/
        │   │   ├── Card.tsx             ← Card, CardHeader, CardContent, CardTitle (prop `glow`)
        │   │   ├── Button.tsx           ← Button con prop `loading`
        │   │   ├── Input.tsx
        │   │   └── Badge.tsx
        │   └── graph/
        │       ├── WalletGraph.tsx      ← grafo de paths (ReactFlow)
        │       ├── FundFlowGraph.tsx    ← árbol de fund flow por niveles de profundidad
        │       └── ClusterGraph.tsx     ← grafo circular de clusters de wallets
        ├── hooks/
        │   └── usePersistedState.ts     ← sessionStorage con fix de hidratación SSR
        ├── lib/
        │   └── api.ts                   ← walletApi (axios), helpers: formatDate, formatSol, formatTokenAmount, truncateAddress, isValidSolanaAddress
        └── types/
            └── index.ts                 ← todos los tipos del frontend (espejo del backend, Date→string)
```

---

## Rutas API del backend

Todas bajo `/api/wallet`:

| Método | Ruta | Descripción | Parámetros body/query |
|--------|------|-------------|----------------------|
| GET | `/history/:address` | Historial de txs de una wallet | `?limit=50` |
| GET | `/balance/:address` | Portfolio completo (SOL + tokens) | — |
| POST | `/compare` | Relación directa entre 2 wallets | `{ walletA, walletB }` |
| POST | `/paths` | BFS de paths entre 2 wallets | `{ walletA, walletB, maxDepth }` |
| POST | `/token-analysis` | PnL de un token en una wallet | `{ wallet, tokenAddress }` |
| POST | `/common-funder` | Funder SOL común entre wallets | `{ wallets: string[] }` (2-20) |
| POST | `/bundle-detect` | Detectar bundle buying en un token | `{ tokenMint, limit }` (limit 10-200) |
| POST | `/first-buyers` | Primeros compradores de un token | `{ tokenMint, scanDepth, topN }` |
| POST | `/top-holders` | Top holders con conexiones entre sí | `{ tokenMint, topN }` (topN 5-20) |
| POST | `/wallet-ages` | Edad de wallets (por mint o manual) | `{ tokenMint?, wallets?, scanDepth }` |
| POST | `/token-overlap` | Overlap de holders entre tokens | `{ tokenMints: string[], minOverlap }` (2-5 mints) |
| POST | `/fund-flow` | BFS de flujo SOL desde wallet semilla | `{ seedWallet, maxDepth, minAmountSol, maxNodes }` |
| POST | `/pnl-leaderboard` | Ranking PnL de wallets en un token | `{ tokenMint, topN }` |
| POST | `/coord-sell` | Ventas coordinadas en mismo slot | `{ tokenMint, limit }` |
| POST | `/cluster-map` | Mapa de clusters de wallets | `{ tokenMint, topN }` |
| POST | `/timeline` | Línea de tiempo del lanzamiento | `{ tokenMint }` |
| POST | `/snipers` | Snipers en primeros slots | `{ tokenMint, maxSlotDelta, topN }` |
| POST | `/wash-trades` | Detección de wash trading | `{ tokenMint, limit, maxCycleSlots }` |
| POST | `/multi-wallet-pnl` | PnL de un set manual de wallets | `{ wallets: string[], tokenMint }` |

---

## APIs externas utilizadas

### Helius RPC (`https://mainnet.helius-rpc.com/?api-key=KEY`)
- `getSignaturesForAddress` — historial de firmas, paginado con `before`, retorna newest-first
- `getTokenLargestAccounts` — top 20 token accounts de un mint
- `getMultipleAccounts` (jsonParsed) — resolver token accounts → owner wallets
- `getTokenSupply` — supply total de un token
- `getAccountInfo` — info de cuenta

### Helius Enhanced Transactions (`https://api.helius.xyz/v0/transactions?api-key=KEY`)
- POST con `{ transactions: [sig1, sig2, ...] }` (hasta 100 por request)
- Retorna txs enriquecidas: `tokenTransfers`, `nativeTransfers`, `accountData[].nativeBalanceChange`, `slot`, `timestamp`, `type`
- **Campo clave para PnL**: `accountData[].nativeBalanceChange` — cambio neto de SOL en lamports por wallet en la tx

### DexScreener (`https://api.dexscreener.com/tokens/v1/solana/{mints}`)
- GET con hasta varios mints separados por coma
- Retorna pares con `priceUsd`, `info.imageUrl`, `baseToken.name/symbol`
- Se selecciona el par de mayor liquidez por mint

---

## Detalles técnicos importantes

### Cache (SQLite via Prisma)
- **Tabla**: `AnalysisCache` con campos `cacheKey`, `data` (JSON string), `expiresAt`
- **TTLs por endpoint**: portfolio=60s, snipers/pnl/coord-sell=120s, cluster-map=180s, fund-flow=300s, wash-trades=180s, multi-wallet-pnl=90s
- **Cuidado**: el cache persiste entre reinicios del backend (es DB, no memoria)
- **Limpiar cache en dev**: eliminar `dev.db` y recrear con `npx prisma db push`

### Tokens SPL vs Token-2022
- SPL clásico: `TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA`
- Token-2022 (pump.fun): `TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb`
- Las queries de holders consultan **ambos programas en paralelo**

### Persistencia de inputs en frontend (usePersistedState)
- Hook en `/frontend/src/hooks/usePersistedState.ts`
- Usa `sessionStorage` (no `localStorage`) para persistir inputs y resultados entre navegaciones
- Siempre inicia con `initialValue` en el render del servidor, lee sessionStorage en `useEffect` post-mount (fix de hidratación SSR)
- **Todas las páginas** usan este patrón para inputs y resultado
- **Botón Clear** en todas las páginas: resetea inputs a defaults, limpia resultado y error

### Rate limiting en análisis batch
- `getFirstBuyers`: batches de 10 wallets con delay de 300ms entre batches
- `analyzeWalletAges`: batches de 5 wallets con delay de 400ms
- `getPnlLeaderboard` / `getMultiWalletPnl`: CONCURRENCY=5, delay de 400ms entre batches

### Algoritmo de primeros compradores
- `getSignaturesForAddress` retorna newest-first → se pagina hacia atrás (campo `before`)
- Se acumulan páginas y luego se ordenan por `slot ASC` para encontrar los más antiguos
- Se enriquecen con Helius Enhanced Transactions para obtener `tokenTransfers`
- Se consultan balances actuales en lotes para ver si aún holdean

### Cálculo de PnL (SOL)
- **BUY**: wallet recibe tokens + `nativeBalanceChange < 0` → sumar `Math.abs(change)` a `solSpent`
- **SELL**: wallet envía tokens + `nativeBalanceChange > 0` → sumar a `solReceived`
- Usar `accountData[].nativeBalanceChange` (no `nativeTransfers`) para precisión exacta incluyendo fees y refunds
- `realizedPnl = solReceived - solSpent`
- `unrealizedPnlSol = currentBalance × (tokenPriceUsd / solUsdPrice)`
- `totalPnlSol = realizedPnl + unrealizedPnlSol`

### Detección de wash trading
- `getTokenAllTrades(tokenMint, limit)` en HeliusProvider: retorna todos los trades (buy + sell) de las últimas N txs del token
- BUY: `toUserAccount` recibe tokens + `nativeBalanceChange < 0` (pagó SOL)
- SELL: `fromUserAccount` envía tokens + `nativeBalanceChange > 0` (recibió SOL)
- Un "ciclo sospechoso" = misma wallet que compró Y vendió dentro de `maxCycleSlots` slots
- Un "par sospechoso" = dos wallets que ambas compran y venden en direcciones opuestas ≥2 veces

### Cluster Map (Union-Find)
- Combina: `getFirstBuyers` (3 páginas) + `getTokenTopHolders` + `detectBundles` en paralelo
- Edges de bundles: topología estrella (primer wallet → todos los demás) para evitar O(n²)
- Edges de co-funded: llama a `findCommonFunders` sobre el set completo de wallets
- Union-Find para encontrar componentes conectados → ordena clusters por tamaño desc
- Layout: círculo por cluster (trigonométrico), clusters espaciados 420px horizontalmente

### Fund Flow Tracer
- BFS sobre `getOutgoingSolReceivers(wallet, 100)` que filtra `nativeTransfers.fromUserAccount === wallet`
- Límites: `maxDepth` (1-3), `minAmountSol` (0.001-∞), `maxNodes` (5-100)
- Delay de 300ms entre niveles de BFS para no saturar la API

### Sniper Detection
- Toma el slot del primer comprador detectado como "launch slot"
- `slotDelta = buyerSlot - launchSlot`
- Tiers: `ultra` = delta 0, `fast` = delta 1-2, `normal` = delta 3+
- Marca wallets que también aparecen en bundles dentro de la ventana como `isBundled`

---

## Features implementadas (✅ completo — 14/14)

| # | Feature | Ruta frontend | Ruta API | TTL cache |
|---|---------|--------------|----------|-----------|
| 1 | Common Funder Detection | `/common-funder` | POST `/common-funder` | 120s |
| 2 | Bundle Detector | `/bundle-detect` | POST `/bundle-detect` | 120s |
| 3 | First Buyers | `/first-buyers` | POST `/first-buyers` | 120s |
| 4 | Top Holders con conexiones | `/top-holders` | POST `/top-holders` | 120s |
| 5 | Wallet Age & Activation Pattern | `/wallet-age` | POST `/wallet-ages` | 120s |
| 6 | Token Holder Overlap | `/token-overlap` | POST `/token-overlap` | 120s |
| 7 | Fund Flow Tracer | `/fund-flow` | POST `/fund-flow` | 300s |
| 8 | PnL Leaderboard | `/pnl-leaderboard` | POST `/pnl-leaderboard` | 120s |
| 9 | Coordinated Sell Detector | `/coord-sell` | POST `/coord-sell` | 120s |
| 10 | Wallet Cluster Map | `/cluster-map` | POST `/cluster-map` | 180s |
| 11 | Token Launch Timeline | `/timeline` | POST `/timeline` | 180s |
| 12 | Sniper Detection | `/snipers` | POST `/snipers` | 120s |
| 13 | Wash Trade Detector | `/wash-trades` | POST `/wash-trades` | 180s |
| 14 | Multi-Wallet PnL | `/multi-pnl` | POST `/multi-wallet-pnl` | 90s |

**No hay features pendientes.** El roadmap original está 100% completo.

---

## Cómo arrancar el proyecto

```bash
# Backend (en /backend)
npm run dev        # usa ts-node/nodemon, puerto 3001

# Frontend (en /frontend)
npm run dev        # Next.js, puerto 3000
```

---

## Convenciones y patrones del proyecto

- **Inyección de dependencias manual** en `index.ts`: `new HeliusProvider → WalletAnalyzer → WalletController → Router`
- **Patrón cache en WalletAnalyzer**: `cache.get` primero → lógica → `cache.set`. Clave con `cache.buildKey('nombre', param1, param2, ...)`
- **Validaciones**: en el controller antes de llegar al analyzer. Siempre `isValidSolanaAddress` para wallets y mints
- **Tipos duplicados**: backend en `models/types.ts`, frontend en `types/index.ts` (deben mantenerse sincronizados; `Date` → `string` en frontend)
- **Comunicación frontend→backend**: siempre directo a `http://localhost:3001/api` via Axios (no proxy de Next.js)
- **Componentes UI**: `Card` (con prop `glow`), `Button` (con prop `loading`), `Badge`, `Input` en `/components/ui/` — reutilizar siempre
- **Layout de páginas**: `<Header title="..." description="..." />` + `<div className="flex-1 p-6 space-y-6 animate-fade-in">`
- **Colores del tema**: `text-accent` (verde), `text-danger` (rojo), `text-primary-light` (violeta claro), `text-muted`, `bg-surface`, `bg-surface-2`, `border-border`
- **Persistencia de estado**: usar `usePersistedState('page:field', default)` para inputs y resultado. `loading` y `error` siempre con `useState` normal
- **Botón Clear**: siempre visible cuando hay input o resultado, al lado del botón principal. Resetea todo a defaults
- **Grafos (ReactFlow)**: `FundFlowGraph` usa layout por columnas por nivel de profundidad. `ClusterGraph` usa layout circular por cluster. Siempre `proOptions={{ hideAttribution: true }}`
- **Todas las páginas en inglés**: descripciones, labels, badges y headers en inglés
