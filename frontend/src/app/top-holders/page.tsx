'use client';

import { useState, useCallback, useMemo } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { TopHoldersResult, HolderEntry } from '@/types';
import { PieChart, Copy, Check, ExternalLink, Link2, ShieldAlert, X } from 'lucide-react';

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

function formatUsd(v: number): string {
  if (v === 0) return '$0';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(1)}K`;
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPrice(p: number): string {
  if (p === 0) return '—';
  if (p < 0.000001) return `$${p.toExponential(2)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

// Color each holder row — connected holders share accent color hints
const RANK_COLORS = [
  'text-yellow-400', 'text-slate-300', 'text-orange-400',
  'text-primary-light', 'text-primary-light', 'text-primary-light',
];

function concentrationRisk(top3pct: number): { label: string; color: string } {
  if (top3pct >= 50) return { label: 'Critical', color: 'text-red-400' };
  if (top3pct >= 30) return { label: 'High', color: 'text-orange-400' };
  if (top3pct >= 15) return { label: 'Medium', color: 'text-yellow-400' };
  return { label: 'Low', color: 'text-accent' };
}

const TOP_N_OPTIONS = [10, 15, 20] as const;

export default function TopHoldersPage() {
  const [tokenMint, setTokenMint] = usePersistedState('top-holders:tokenMint', '');
  const [topN, setTopN] = usePersistedState<10 | 15 | 20>('top-holders:topN', 15);
  const [result, setResult] = usePersistedState<TopHoldersResult | null>('top-holders:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setTopN(15);
    setResult(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!isValidSolanaAddress(tokenMint.trim())) {
      setError('Invalid token mint address');
      return;
    }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.getTopHolders(tokenMint.trim(), topN);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const stats = useMemo(() => {
    if (!result) return null;
    const top3pct = result.holders.slice(0, 3).reduce((s, h) => s + h.percentage, 0);
    const connectedHolders = result.holders.filter((h) => h.connectedTo.length > 0).length;
    const risk = concentrationRisk(top3pct);
    return { top3pct, connectedHolders, risk };
  }, [result]);

  // Build a connected-component map for highlighting rows
  const connectedGroups = useMemo(() => {
    if (!result) return new Map<number, number>();
    const groupMap = new Map<number, number>(); // rank → groupId
    let groupId = 0;
    for (const h of result.holders) {
      if (h.connectedTo.length > 0) {
        const existingGroup = groupMap.get(h.rank) ??
          h.connectedTo.map((r) => groupMap.get(r)).find((g) => g !== undefined);
        const id = existingGroup ?? ++groupId;
        groupMap.set(h.rank, id);
        for (const r of h.connectedTo) groupMap.set(r, id);
      }
    }
    return groupMap;
  }, [result]);

  const groupColors = ['border-l-purple-500', 'border-l-blue-500', 'border-l-emerald-500',
    'border-l-rose-500', 'border-l-amber-500', 'border-l-cyan-500'];

  return (
    <>
      <Header
        title="Top Holders"
        description="Identify largest token holders and detect direct connections between them — clustered whales signal coordinated control"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <PieChart size={16} className="text-accent" />
              Holder Analysis
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Token Mint Address"
              placeholder="Enter token mint (CA)..."
              value={tokenMint}
              onChange={(e) => setTokenMint(e.target.value)}
            />

            <div>
              <p className="text-xs text-muted mb-2">Number of top holders to analyze</p>
              <div className="flex gap-2">
                {TOP_N_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setTopN(opt)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      topN === opt
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    Top {opt}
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
              <Button onClick={handleAnalyze} loading={loading} disabled={!tokenMint}>
                Analyze Holders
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
              <div>
                <p className="text-text-secondary text-sm">Fetching holders and checking connections...</p>
                <p className="text-muted text-xs mt-0.5">Analyzes up to {topN} wallets · may take 15–30s</p>
              </div>
            </CardContent>
          </Card>
        )}

        {result && stats && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary cards */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Total Supply</p>
                  <p className="text-lg font-bold font-mono text-text-primary">{formatTokenAmount(result.totalSupply)}</p>
                  {result.currentPrice && (
                    <p className="text-xs text-muted mt-0.5">{formatPrice(result.currentPrice)}</p>
                  )}
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Top 3 holders own</p>
                  <p className={`text-lg font-bold font-mono ${stats.risk.color}`}>
                    {stats.top3pct.toFixed(1)}%
                  </p>
                  <p className={`text-xs mt-0.5 ${stats.risk.color}`}>{stats.risk.label} concentration</p>
                </CardContent>
              </Card>
              <Card glow={result.connectionCount > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Connected pairs</p>
                  <p className={`text-lg font-bold font-mono ${result.connectionCount > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.connectionCount}
                  </p>
                  <p className="text-xs text-muted mt-0.5">{stats.connectedHolders} holders linked</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Analyzed</p>
                  <p className="text-lg font-bold font-mono text-text-primary">{result.holders.length}</p>
                  <p className="text-xs text-muted mt-0.5">top holders</p>
                </CardContent>
              </Card>
            </div>

            {/* Connection alert */}
            {result.connectionCount > 0 && (
              <Card className="border border-orange-500/30 bg-orange-500/5">
                <CardContent className="flex items-start gap-3 py-4">
                  <ShieldAlert size={16} className="text-orange-400 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="text-sm font-medium text-orange-400">
                      {result.connectionCount} direct connection{result.connectionCount > 1 ? 's' : ''} detected between top holders
                    </p>
                    <p className="text-xs text-muted mt-0.5">
                      Holders with the same left-border color have transacted with each other — possible coordinated control.
                    </p>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* Holders table */}
            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  {result.tokenSymbol && <span className="text-accent mr-2">{result.tokenSymbol}</span>}
                  Top {result.holders.length} Holders
                </CardTitle>
              </CardHeader>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-2.5 px-4 text-muted font-medium w-10">#</th>
                        <th className="text-left py-2.5 px-3 text-muted font-medium">Wallet</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">Balance</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">% Supply</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">USD Value</th>
                        <th className="text-left py-2.5 px-4 text-muted font-medium">Connected to</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.holders.map((holder) => {
                        const groupId = connectedGroups.get(holder.rank);
                        const borderColor = groupId ? groupColors[(groupId - 1) % groupColors.length] : '';
                        const isConnected = holder.connectedTo.length > 0;

                        return (
                          <tr
                            key={holder.wallet}
                            className={`border-b border-border/40 hover:bg-surface-2/50 transition-colors ${isConnected ? `border-l-2 ${borderColor}` : ''}`}
                          >
                            <td className={`py-3 px-4 font-mono font-bold ${RANK_COLORS[holder.rank - 1] ?? 'text-text-secondary'}`}>
                              #{holder.rank}
                            </td>
                            <td className="py-3 px-3">
                              <div className="flex items-center gap-1">
                                <span className="font-mono text-text-primary">{truncateAddress(holder.wallet, 6)}</span>
                                <CopyButton text={holder.wallet} />
                                <a
                                  href={`https://solscan.io/account/${holder.wallet}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-muted hover:text-primary transition-colors"
                                >
                                  <ExternalLink size={10} />
                                </a>
                              </div>
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-text-primary">
                              {formatTokenAmount(holder.balance)}
                            </td>
                            <td className="py-3 px-3 text-right font-mono">
                              <span className={holder.percentage >= 10 ? 'text-orange-400 font-semibold' : 'text-text-secondary'}>
                                {holder.percentage.toFixed(2)}%
                              </span>
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-text-secondary">
                              {holder.usdValue != null ? formatUsd(holder.usdValue) : '—'}
                            </td>
                            <td className="py-3 px-4">
                              {holder.connectedTo.length > 0 ? (
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <Link2 size={10} className="text-accent flex-shrink-0" />
                                  {holder.connectedTo.map((rank) => (
                                    <span
                                      key={rank}
                                      className={`px-1.5 py-0.5 rounded text-xs font-bold border border-current ${borderColor.replace('border-l-', 'text-')} opacity-90`}
                                    >
                                      #{rank}
                                    </span>
                                  ))}
                                </div>
                              ) : (
                                <span className="text-muted">—</span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
