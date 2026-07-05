'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { MultiWalletPnlResult, MultiWalletPnlEntry, PnlStatus } from '@/types';
import {
  Users,
  Copy,
  Check,
  ExternalLink,
  TrendingUp,
  TrendingDown,
  Minus,
  X,
} from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handle = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handle} className="p-1 rounded text-muted hover:text-primary transition-colors flex-shrink-0">
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

function PnlCell({ value }: { value: number }) {
  if (value > 0.001)  return <span className="text-accent font-mono text-xs">+{value.toFixed(3)}</span>;
  if (value < -0.001) return <span className="text-danger font-mono text-xs">{value.toFixed(3)}</span>;
  return <span className="text-muted font-mono text-xs">0.000</span>;
}

function StatusBadge({ status }: { status: PnlStatus }) {
  if (status === 'holding')
    return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-accent/10 text-accent border-accent/30 leading-none">Holding</span>;
  if (status === 'partial')
    return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-amber-500/10 text-amber-400 border-amber-500/30 leading-none">Partial</span>;
  return <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-surface-2 text-muted border-border leading-none">Sold</span>;
}

function EntryRow({ entry, rank }: { entry: MultiWalletPnlEntry; rank: number }) {
  const medals = ['🥇', '🥈', '🥉'];
  const TrendIcon = entry.totalPnlSol > 0.001 ? TrendingUp : entry.totalPnlSol < -0.001 ? TrendingDown : Minus;
  const trendColor = entry.totalPnlSol > 0.001 ? 'text-accent' : entry.totalPnlSol < -0.001 ? 'text-danger' : 'text-muted';

  return (
    <tr className="border-t border-border hover:bg-surface-2/40 transition-colors">
      <td className="px-4 py-3 text-sm font-mono text-muted">
        {rank <= 3 ? medals[rank - 1] : rank}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <span className="font-mono text-xs text-text-primary">{truncateAddress(entry.wallet, 6)}</span>
          <CopyButton text={entry.wallet} />
          <a
            href={`https://solscan.io/account/${entry.wallet}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted hover:text-primary transition-colors"
          >
            <ExternalLink size={11} />
          </a>
        </div>
      </td>
      <td className="px-4 py-3"><StatusBadge status={entry.status} /></td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">{entry.solSpent.toFixed(3)}</td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">{entry.solReceived.toFixed(3)}</td>
      <td className="px-4 py-3"><PnlCell value={entry.realizedPnl} /></td>
      <td className="px-4 py-3">
        {entry.unrealizedPnlSol !== undefined
          ? <PnlCell value={entry.unrealizedPnlSol} />
          : <span className="text-muted text-xs">—</span>}
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1">
          <TrendIcon size={12} className={trendColor} />
          <PnlCell value={entry.totalPnlSol} />
        </div>
      </td>
      <td className="px-4 py-3 text-xs font-mono">
        {entry.roi !== undefined
          ? <span className={entry.roi >= 0 ? 'text-accent' : 'text-danger'}>{entry.roi >= 0 ? '+' : ''}{entry.roi.toFixed(1)}%</span>
          : <span className="text-muted">—</span>}
      </td>
      <td className="px-4 py-3 text-xs font-mono text-muted">
        {entry.currentBalance > 0 ? formatTokenAmount(entry.currentBalance) : '0'}
      </td>
    </tr>
  );
}

function AggregateCard({
  label, value, sub, color,
}: { label: string; value: string; sub: string; color?: string }) {
  return (
    <Card>
      <CardContent>
        <p className="text-xs text-muted mb-1">{label}</p>
        <p className={`text-2xl font-bold font-mono ${color ?? 'text-text-primary'}`}>{value}</p>
        <p className="text-xs text-muted mt-0.5">{sub}</p>
      </CardContent>
    </Card>
  );
}

export default function MultiPnlPage() {
  const [tokenMint, setTokenMint]   = usePersistedState('multi-pnl:tokenMint', '');
  const [walletsRaw, setWalletsRaw] = usePersistedState('multi-pnl:walletsRaw', '');
  const [result, setResult]         = usePersistedState<MultiWalletPnlResult | null>('multi-pnl:result', null);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const handleClear = () => {
    setTokenMint('');
    setWalletsRaw('');
    setResult(null);
    setError('');
  };

  const parsedWallets = walletsRaw
    .split(/[\n,\s]+/)
    .map((w) => w.trim())
    .filter(isValidSolanaAddress);

  const isValidMint   = isValidSolanaAddress(tokenMint.trim());
  const canAnalyze    = isValidMint && parsedWallets.length > 0;

  const handleAnalyze = async () => {
    if (!canAnalyze) return;
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.getMultiWalletPnl(parsedWallets.slice(0, 20), tokenMint.trim());
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header
        title="Multi-Wallet PnL"
        description="Aggregate profit and loss for a custom set of wallets on a specific token"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users size={16} className="text-accent" />
              Wallets + Token
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="text-xs text-muted mb-1.5 block">Token mint address</label>
              <input
                type="text"
                placeholder="Token mint..."
                value={tokenMint}
                onChange={(e) => setTokenMint(e.target.value)}
                className={`w-full bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                  tokenMint && !isValidMint ? 'border-danger/50' : 'border-border focus:border-primary/50'
                }`}
              />
            </div>

            <div>
              <label className="text-xs text-muted mb-1.5 block">
                Wallet addresses
                <span className="ml-2 text-primary-light">
                  {parsedWallets.length > 0 ? `${parsedWallets.length} valid` : ''}
                  {parsedWallets.length > 20 ? ' (max 20, rest ignored)' : ''}
                </span>
              </label>
              <textarea
                rows={6}
                placeholder={"One wallet per line (or comma-separated):\nABC123...\nDEF456...\nGHI789..."}
                value={walletsRaw}
                onChange={(e) => setWalletsRaw(e.target.value)}
                className="w-full bg-surface-2 border border-border rounded-lg px-3 py-2 text-xs font-mono text-text-primary placeholder-muted focus:outline-none focus:border-primary/50 transition-colors resize-none"
              />
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!canAnalyze}>
                Analyze PnL
              </Button>
              {(result || tokenMint || walletsRaw) && !loading && (
                <button
                  onClick={handleClear}
                  className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-sm border border-border text-muted hover:text-text-primary hover:border-border/80 transition-colors"
                >
                  <X size={14} />
                  Clear
                </button>
              )}
            </div>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">
                Fetching activity for {parsedWallets.length} wallets...
              </p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Aggregate stats */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <AggregateCard
                label="Total SOL in"
                value={result.totalSolSpent.toFixed(3)}
                sub={`${result.walletsWithActivity} of ${result.walletsAnalyzed} wallets active`}
              />
              <AggregateCard
                label="Total SOL out"
                value={result.totalSolReceived.toFixed(3)}
                sub="from sells"
              />
              <AggregateCard
                label="Realized PnL"
                value={(result.totalRealizedPnl >= 0 ? '+' : '') + result.totalRealizedPnl.toFixed(3) + ' SOL'}
                sub="sold - bought"
                color={result.totalRealizedPnl >= 0 ? 'text-accent' : 'text-danger'}
              />
              <AggregateCard
                label="Total PnL"
                value={(result.totalPnlSol >= 0 ? '+' : '') + result.totalPnlSol.toFixed(3) + ' SOL'}
                sub={result.totalUnrealizedPnlSol !== undefined ? 'realized + unrealized' : 'realized only'}
                color={result.totalPnlSol >= 0 ? 'text-accent' : 'text-danger'}
              />
            </div>

            {/* Token info strip */}
            {(result.tokenSymbol || result.currentPrice) && (
              <div className="flex items-center gap-4 text-xs text-muted">
                {result.tokenSymbol && (
                  <span className="text-text-primary font-semibold">{result.tokenSymbol}</span>
                )}
                {result.tokenName && <span>{result.tokenName}</span>}
                {result.currentPrice && (
                  <span>Price: <span className="text-primary-light font-mono">${result.currentPrice.toExponential(3)}</span></span>
                )}
                {result.solUsdPrice && (
                  <span>SOL: <span className="font-mono text-text-secondary">${result.solUsdPrice.toFixed(0)}</span></span>
                )}
              </div>
            )}

            {result.walletsWithActivity === 0 ? (
              <Card>
                <CardContent className="py-6 text-center">
                  <p className="text-sm text-muted">None of the provided wallets have activity on this token.</p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Per-Wallet Breakdown</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-xs text-muted border-b border-border">
                          <th className="px-4 py-3 font-medium">#</th>
                          <th className="px-4 py-3 font-medium">Wallet</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium">SOL in</th>
                          <th className="px-4 py-3 font-medium">SOL out</th>
                          <th className="px-4 py-3 font-medium">Realized</th>
                          <th className="px-4 py-3 font-medium">Unrealized</th>
                          <th className="px-4 py-3 font-medium">Total PnL</th>
                          <th className="px-4 py-3 font-medium">ROI</th>
                          <th className="px-4 py-3 font-medium">Balance</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.entries.map((entry, i) => (
                          <EntryRow key={entry.wallet} entry={entry} rank={i + 1} />
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
