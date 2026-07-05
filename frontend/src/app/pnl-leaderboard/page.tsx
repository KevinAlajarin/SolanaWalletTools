'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatSol } from '@/lib/api';
import type { PnlLeaderboardResult, PnlEntry } from '@/types';
import { Trophy, Copy, Check, ExternalLink, TrendingUp, TrendingDown, Star, X } from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handle = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handle} className="p-1 rounded transition-colors text-muted hover:text-primary flex-shrink-0">
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

function StatusBadge({ status }: { status: PnlEntry['status'] }) {
  const map = {
    holding: { label: 'Holding', cls: 'bg-blue-500/10 text-blue-400 border-blue-500/30' },
    partial:  { label: 'Partial', cls: 'bg-amber-500/10 text-amber-400 border-amber-500/30' },
    sold:     { label: 'Sold',    cls: 'bg-slate-500/10 text-slate-400 border-slate-500/30' },
  };
  const { label, cls } = map[status];
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${cls} leading-none`}>
      {label}
    </span>
  );
}

function PnlCell({ value, prefix = '' }: { value: number; prefix?: string }) {
  const isPos = value > 0;
  const isNeg = value < 0;
  const color = isPos ? 'text-accent' : isNeg ? 'text-danger' : 'text-muted';
  return (
    <span className={`font-mono font-semibold ${color}`}>
      {isPos ? '+' : ''}{prefix}{formatSol(value, 3)}
    </span>
  );
}

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) return <span className="text-base">🥇</span>;
  if (rank === 2) return <span className="text-base">🥈</span>;
  if (rank === 3) return <span className="text-base">🥉</span>;
  return <span className="text-xs font-mono text-muted w-4 text-center">{rank}</span>;
}

function formatRoi(roi?: number): string {
  if (roi == null) return '—';
  const sign = roi > 0 ? '+' : '';
  return `${sign}${roi.toFixed(1)}%`;
}

export default function PnlLeaderboardPage() {
  const [tokenMint, setTokenMint] = usePersistedState('pnl-leaderboard:tokenMint', '');
  const [topN, setTopN] = usePersistedState('pnl-leaderboard:topN', 20);
  const [result, setResult] = usePersistedState<PnlLeaderboardResult | null>('pnl-leaderboard:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setTopN(20);
    setResult(null);
    setError('');
  };

  const handleAnalyze = async () => {
    const mint = tokenMint.trim();
    if (!isValidSolanaAddress(mint)) { setError('Enter a valid token mint address'); return; }

    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.getPnlLeaderboard(mint, topN);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const isValid = isValidSolanaAddress(tokenMint.trim());
  const topGainer = result?.entries[0];
  const winners = result?.entries.filter((e) => e.totalPnlSol > 0).length ?? 0;
  const losers  = result?.entries.filter((e) => e.totalPnlSol < 0).length ?? 0;

  return (
    <>
      <Header
        title="PnL Leaderboard"
        description="Rank wallets by profit and loss on a token — see who bought early, who sold the top, and who is still holding"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy size={16} className="text-accent" />
              Token to Analyze
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              type="text"
              placeholder="Token mint address..."
              value={tokenMint}
              onChange={(e) => setTokenMint(e.target.value)}
              className={`w-full bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                tokenMint && !isValid ? 'border-danger/50' : 'border-border focus:border-primary/50'
              }`}
            />

            <div>
              <p className="text-xs text-muted mb-1.5">Wallets to rank</p>
              <div className="flex gap-2">
                {[10, 20, 30].map((n) => (
                  <button
                    key={n}
                    onClick={() => setTopN(n)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      topN === n
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    Top {n}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!isValid}>
                Build Leaderboard
              </Button>
              {(result || tokenMint) && !loading && (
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
              <p className="text-text-secondary text-sm">Fetching trade history for top holders and first buyers...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Token header */}
            {(result.tokenSymbol || result.tokenName) && (
              <div className="flex items-center gap-3">
                <div className="bg-accent/10 border border-accent/20 rounded-lg px-3 py-1.5">
                  <span className="text-accent font-bold text-sm">{result.tokenSymbol ?? result.tokenName}</span>
                  {result.currentPrice && (
                    <span className="text-muted text-xs ml-2">${result.currentPrice.toExponential(3)}</span>
                  )}
                </div>
                <span className="text-xs text-muted">{result.totalWalletsAnalyzed} wallets analyzed</span>
              </div>
            )}

            {/* Summary cards */}
            <div className="grid grid-cols-4 gap-4">
              <Card glow={!!topGainer && topGainer.totalPnlSol > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Top gainer</p>
                  <p className={`text-xl font-bold font-mono ${topGainer && topGainer.totalPnlSol > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {topGainer ? `+${formatSol(topGainer.totalPnlSol, 2)}` : '—'}
                  </p>
                  <p className="text-xs text-muted mt-0.5">SOL total PnL</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">In profit</p>
                  <p className="text-xl font-bold font-mono text-accent">{winners}</p>
                  <p className="text-xs text-muted mt-0.5">wallets positive PnL</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">In loss</p>
                  <p className="text-xl font-bold font-mono text-danger">{losers}</p>
                  <p className="text-xs text-muted mt-0.5">wallets negative PnL</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Still holding</p>
                  <p className="text-xl font-bold font-mono text-blue-400">
                    {result.entries.filter((e) => e.status !== 'sold').length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">holding or partial</p>
                </CardContent>
              </Card>
            </div>

            {/* Table */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">Wallet Rankings</CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-2.5 px-3 text-muted font-medium w-8">#</th>
                        <th className="text-left py-2.5 px-3 text-muted font-medium">Wallet</th>
                        <th className="text-center py-2.5 px-3 text-muted font-medium">Status</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">SOL Spent</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">SOL Received</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">Realized</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">Unrealized</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">Total PnL</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">ROI</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.entries.map((entry) => {
                        const isProfit = entry.totalPnlSol > 0;
                        const isLoss   = entry.totalPnlSol < 0;
                        const roiColor = entry.roi == null ? 'text-muted'
                          : entry.roi > 0 ? 'text-accent'
                          : 'text-danger';
                        return (
                          <tr
                            key={entry.wallet}
                            className={`border-b border-border/40 hover:bg-surface-2/50 transition-colors ${
                              isProfit ? 'bg-accent/3' : isLoss ? 'bg-danger/3' : ''
                            }`}
                          >
                            <td className="py-3 px-3">
                              <div className="flex items-center justify-center">
                                <RankBadge rank={entry.rank} />
                              </div>
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1">
                                {entry.isFirstBuyer && (
                                  <Star size={10} className="text-amber-400 flex-shrink-0" fill="currentColor" />
                                )}
                                <span className="font-mono text-text-primary">{truncateAddress(entry.wallet, 6)}</span>
                                <CopyButton text={entry.wallet} />
                                <a
                                  href={`https://solscan.io/account/${entry.wallet}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-muted hover:text-primary transition-colors"
                                >
                                  <ExternalLink size={10} />
                                </a>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <StatusBadge status={entry.status} />
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-muted">
                              {entry.solSpent > 0 ? formatSol(entry.solSpent, 3) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-muted">
                              {entry.solReceived > 0 ? formatSol(entry.solReceived, 3) : '—'}
                            </td>
                            <td className="py-3 px-3 text-right">
                              <PnlCell value={entry.realizedPnl} />
                            </td>
                            <td className="py-3 px-3 text-right">
                              {entry.unrealizedPnlSol != null
                                ? <PnlCell value={entry.unrealizedPnlSol} />
                                : <span className="text-muted">—</span>
                              }
                            </td>
                            <td className="py-3 px-3 text-right">
                              <div className="flex items-center justify-end gap-1">
                                {isProfit
                                  ? <TrendingUp size={11} className="text-accent" />
                                  : isLoss
                                  ? <TrendingDown size={11} className="text-danger" />
                                  : null
                                }
                                <PnlCell value={entry.totalPnlSol} />
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right">
                              <span className={`font-mono font-semibold ${roiColor}`}>
                                {formatRoi(entry.roi)}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <div className="px-4 py-2 border-t border-border/40 flex items-center gap-3">
                  <Star size={10} className="text-amber-400" fill="currentColor" />
                  <span className="text-xs text-muted">= First buyer of this token</span>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
