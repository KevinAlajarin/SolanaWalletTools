'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { FirstBuyersResult, FirstBuyerEntry } from '@/types';
import { Trophy, Copy, Check, ExternalLink, ShieldCheck, Info, X } from 'lucide-react';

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

function formatPrice(p: number): string {
  if (p === 0) return '—';
  if (p < 0.000001) return `$${p.toExponential(2)}`;
  if (p < 0.01) return `$${p.toFixed(6)}`;
  if (p < 1) return `$${p.toFixed(4)}`;
  return `$${p.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatUsd(v: number): string {
  if (v === 0) return '$0.00';
  if (v < 0.01) return '<$0.01';
  if (v >= 1_000_000) return `$${(v / 1_000_000).toFixed(2)}M`;
  if (v >= 1_000) return `$${(v / 1_000).toFixed(2)}K`;
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatDate(d: string): string {
  return new Date(d).toLocaleString('en-US', {
    month: 'short', day: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function holdingStatus(entry: FirstBuyerEntry): { label: string; color: string; bg: string } {
  if (entry.currentBalance === 0)
    return { label: 'Sold All', color: 'text-red-400', bg: 'bg-red-500/10' };
  if (entry.currentBalance >= entry.firstBuyAmount * 0.99)
    return { label: 'Holding', color: 'text-accent', bg: 'bg-accent/10' };
  return { label: 'Partial', color: 'text-yellow-400', bg: 'bg-yellow-500/10' };
}

function rankBadge(rank: number): string {
  if (rank === 1) return '🥇';
  if (rank === 2) return '🥈';
  if (rank === 3) return '🥉';
  return `#${rank}`;
}

const SCAN_OPTIONS = [
  { value: 'quick',    label: 'Quick',    desc: '~300 txs', pages: 3 },
  { value: 'standard', label: 'Standard', desc: '~1000 txs', pages: 10 },
  { value: 'deep',     label: 'Deep',     desc: '~2000 txs', pages: 20 },
] as const;

export default function FirstBuyersPage() {
  const [tokenMint, setTokenMint] = usePersistedState('first-buyers:tokenMint', '');
  const [scanDepth, setScanDepth] = usePersistedState<'quick' | 'standard' | 'deep'>('first-buyers:scanDepth', 'standard');
  const [result, setResult] = usePersistedState<FirstBuyersResult | null>('first-buyers:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setScanDepth('standard');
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
      const res = await walletApi.getFirstBuyers(tokenMint.trim(), scanDepth, 30);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const stillHolding = result?.buyers.filter((b) => b.currentBalance > 0).length ?? 0;
  const soldAll = result?.buyers.filter((b) => b.currentBalance === 0).length ?? 0;

  return (
    <>
      <Header
        title="First Buyers"
        description="Find the earliest wallets to buy a token — insiders almost always appear in the first transactions"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Trophy size={16} className="text-accent" />
              Token Analysis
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
              <p className="text-xs text-muted mb-2">Scan depth</p>
              <div className="flex gap-2">
                {SCAN_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setScanDepth(opt.value)}
                    className={`flex-1 px-3 py-2 rounded-lg text-xs border transition-colors text-left ${
                      scanDepth === opt.value
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    <p className="font-semibold">{opt.label}</p>
                    <p className="text-muted mt-0.5">{opt.desc}</p>
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted mt-2 flex items-center gap-1">
                <Info size={11} />
                Paginates backwards from the most recent tx. Best for tokens with fewer total transactions than the scan depth.
              </p>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!tokenMint}>
                Find First Buyers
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
                <p className="text-text-secondary text-sm">Paginating transaction history...</p>
                <p className="text-muted text-xs mt-0.5">This can take 20–60s for deep scans</p>
              </div>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Txs Scanned</p>
                  <p className="text-xl font-bold font-mono text-text-primary">{result.totalScanned}</p>
                  <p className="text-xs text-muted mt-0.5">{result.reachedGenesis ? '✓ Full history' : 'Partial'}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">First Buyers</p>
                  <p className="text-xl font-bold font-mono text-text-primary">{result.buyers.length}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Still Holding</p>
                  <p className="text-xl font-bold font-mono text-accent">{stillHolding}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Sold All</p>
                  <p className="text-xl font-bold font-mono text-red-400">{soldAll}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Current Price</p>
                  <p className="text-xl font-bold font-mono text-text-primary">
                    {result.currentPrice ? formatPrice(result.currentPrice) : '—'}
                  </p>
                </CardContent>
              </Card>
            </div>

            {/* Token header */}
            {(result.tokenSymbol || result.tokenName) && (
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-text-primary">{result.tokenSymbol}</span>
                {result.tokenName && result.tokenName !== result.tokenSymbol && (
                  <span className="text-xs text-muted">{result.tokenName}</span>
                )}
                <span className="text-xs font-mono text-muted">· {truncateAddress(result.tokenMint, 6)}</span>
                <CopyButton text={result.tokenMint} />
              </div>
            )}

            {result.buyers.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <p className="text-sm text-text-secondary">
                    No token recipients found in the scanned window. Try a deeper scan.
                  </p>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2.5 px-4 text-muted font-medium">Rank</th>
                          <th className="text-left py-2.5 px-3 text-muted font-medium">Wallet</th>
                          <th className="text-left py-2.5 px-3 text-muted font-medium">First Buy</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Tokens bought</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">SOL spent</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Current balance</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Current value</th>
                          <th className="text-center py-2.5 px-4 text-muted font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.buyers.map((buyer) => {
                          const status = holdingStatus(buyer);
                          return (
                            <tr key={buyer.wallet} className="border-b border-border/40 hover:bg-surface-2/50 transition-colors">
                              <td className="py-2.5 px-4 font-mono font-bold text-text-secondary">
                                {rankBadge(buyer.rank)}
                              </td>
                              <td className="py-2.5 px-3">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono text-text-primary">{truncateAddress(buyer.wallet, 6)}</span>
                                  <CopyButton text={buyer.wallet} />
                                  <a
                                    href={`https://solscan.io/account/${buyer.wallet}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 text-muted hover:text-primary transition-colors"
                                  >
                                    <ExternalLink size={10} />
                                  </a>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-text-secondary whitespace-nowrap">
                                <div>{formatDate(buyer.firstBuyTime)}</div>
                                <div className="text-muted mt-0.5">
                                  <a
                                    href={`https://solscan.io/tx/${buyer.signature}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 hover:text-primary transition-colors"
                                  >
                                    slot {buyer.firstBuySlot.toLocaleString()}
                                    <ExternalLink size={9} />
                                  </a>
                                </div>
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-text-primary">
                                {formatTokenAmount(buyer.firstBuyAmount)}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-text-secondary">
                                {buyer.solSpent != null ? `◎${buyer.solSpent.toFixed(3)}` : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono text-text-primary">
                                {buyer.currentBalance > 0 ? formatTokenAmount(buyer.currentBalance) : <span className="text-muted">0</span>}
                              </td>
                              <td className="py-2.5 px-3 text-right font-mono font-semibold text-text-primary">
                                {buyer.currentUsdValue != null ? formatUsd(buyer.currentUsdValue) : '—'}
                              </td>
                              <td className="py-2.5 px-4 text-center">
                                <span className={`px-2 py-0.5 rounded text-xs font-medium ${status.bg} ${status.color}`}>
                                  {status.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })}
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
