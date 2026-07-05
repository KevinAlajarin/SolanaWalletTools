'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount, formatSol } from '@/lib/api';
import type { CoordSellResult, SellGroup } from '@/types';
import { TrendingDown, Copy, Check, ExternalLink, AlertTriangle, ShieldCheck, ChevronDown, ChevronUp, X } from 'lucide-react';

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

function formatDate(d: string): string {
  return new Date(d).toLocaleString('en-US', {
    month: 'short', day: 'numeric', year: 'numeric',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
  });
}

function sellRisk(walletCount: number): { label: string; textColor: string; borderColor: string; bgColor: string } {
  if (walletCount >= 5) return { label: 'Mass Dump',  textColor: 'text-red-400',    borderColor: 'border-red-500/40',    bgColor: 'bg-red-500/10'    };
  if (walletCount >= 3) return { label: 'High Risk',  textColor: 'text-orange-400', borderColor: 'border-orange-500/40', bgColor: 'bg-orange-500/10' };
  return                       { label: 'Suspicious', textColor: 'text-yellow-400', borderColor: 'border-yellow-500/40', bgColor: 'bg-yellow-500/10' };
}

function SellGroupCard({ group, index }: { group: SellGroup; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const risk = sellRisk(group.wallets.length);

  return (
    <Card className={`border ${risk.borderColor} ${risk.bgColor}`}>
      <button className="w-full text-left" onClick={() => setExpanded((p) => !p)}>
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <TrendingDown size={14} className={risk.textColor} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted font-medium">Dump #{index + 1}</span>
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${risk.bgColor} ${risk.borderColor} ${risk.textColor}`}>
                    {risk.label}
                  </span>
                </div>
                <p className="text-xs text-muted mt-0.5">
                  <span className={`font-semibold ${risk.textColor}`}>{group.wallets.length} wallets</span>
                  {' '}sold in the same slot · {formatDate(group.timestamp)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-right">
              <div>
                <p className="text-xs text-muted">Slot</p>
                <p className="text-xs font-mono text-text-secondary">{group.slot.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Tokens sold</p>
                <p className="text-xs font-mono font-semibold text-text-primary">{formatTokenAmount(group.totalTokensSold)}</p>
              </div>
              <div>
                <p className="text-xs text-muted">SOL received</p>
                <p className={`text-xs font-mono font-semibold ${risk.textColor}`}>{formatSol(group.totalSolReceived, 2)}</p>
              </div>
              {expanded ? <ChevronUp size={14} className="text-muted" /> : <ChevronDown size={14} className="text-muted" />}
            </div>
          </div>
        </CardHeader>
      </button>

      {expanded && (
        <CardContent className="pt-0">
          <div className="border border-border/30 rounded-lg overflow-hidden">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-border/30 bg-surface-2/40">
                  <th className="text-left py-2 px-3 text-muted font-medium">#</th>
                  <th className="text-left py-2 px-3 text-muted font-medium">Wallet</th>
                  <th className="text-right py-2 px-3 text-muted font-medium">Tokens sold</th>
                  <th className="text-right py-2 px-3 text-muted font-medium">SOL received</th>
                  <th className="text-right py-2 px-3 text-muted font-medium">Tx</th>
                </tr>
              </thead>
              <tbody>
                {group.wallets
                  .slice()
                  .sort((a, b) => b.tokenAmount - a.tokenAmount)
                  .map((entry, i) => (
                  <tr key={entry.wallet} className="border-b border-border/20 hover:bg-surface-2/30 transition-colors">
                    <td className="py-2 px-3 text-muted">{i + 1}</td>
                    <td className="py-2 px-3">
                      <div className="flex items-center gap-1">
                        <span className="font-mono text-text-primary">{truncateAddress(entry.wallet, 6)}</span>
                        <CopyButton text={entry.wallet} />
                        <a
                          href={`https://solscan.io/account/${entry.wallet}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-muted hover:text-primary transition-colors"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <ExternalLink size={10} />
                        </a>
                      </div>
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-text-primary">
                      {formatTokenAmount(entry.tokenAmount)}
                    </td>
                    <td className="py-2 px-3 text-right font-mono font-semibold text-danger">
                      {formatSol(entry.solReceived, 3)}
                    </td>
                    <td className="py-2 px-3 text-right">
                      <a
                        href={`https://solscan.io/tx/${entry.signature}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-muted hover:text-primary transition-colors"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <span className="font-mono">{truncateAddress(entry.signature, 4)}</span>
                        <ExternalLink size={10} />
                      </a>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      )}
    </Card>
  );
}

const LIMIT_OPTIONS = [50, 100, 200] as const;

export default function CoordSellPage() {
  const [tokenMint, setTokenMint] = usePersistedState('coord-sell:tokenMint', '');
  const [limit, setLimit] = usePersistedState<50 | 100 | 200>('coord-sell:limit', 100);
  const [result, setResult] = usePersistedState<CoordSellResult | null>('coord-sell:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setLimit(100);
    setResult(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!isValidSolanaAddress(tokenMint.trim())) { setError('Invalid token mint address'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.detectCoordinatedSells(tokenMint.trim(), limit);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const totalCoordSellers = result?.coordSells.reduce((s, g) => s + g.wallets.length, 0) ?? 0;
  const totalSolDumped    = result?.coordSells.reduce((s, g) => s + g.totalSolReceived, 0) ?? 0;

  return (
    <>
      <Header
        title="Coordinated Sell Detector"
        description="Detect multiple wallets dumping the same token in the same block — a strong signal of insider coordinated exit"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingDown size={16} className="text-danger" />
              Token to Scan
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              type="text"
              placeholder="Token mint address..."
              value={tokenMint}
              onChange={(e) => setTokenMint(e.target.value)}
              className={`w-full bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                tokenMint && !isValidSolanaAddress(tokenMint.trim()) ? 'border-danger/50' : 'border-border focus:border-primary/50'
              }`}
            />

            <div>
              <p className="text-xs text-muted mb-2">Transactions to scan</p>
              <div className="flex gap-2">
                {LIMIT_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setLimit(opt)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      limit === opt
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    {opt}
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
              <Button onClick={handleAnalyze} loading={loading} disabled={!isValidSolanaAddress(tokenMint.trim())}>
                Detect Coordinated Sells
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
              <div className="w-5 h-5 border-2 border-danger border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Scanning sell transactions and grouping by slot...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Txs scanned</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.totalTransactions}</p>
                </CardContent>
              </Card>
              <Card glow={result.coordSells.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Dump events</p>
                  <p className={`text-2xl font-bold font-mono ${result.coordSells.length > 0 ? 'text-danger' : 'text-text-primary'}`}>
                    {result.coordSells.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">coordinated sells</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Wallets dumping</p>
                  <p className={`text-2xl font-bold font-mono ${totalCoordSellers > 0 ? 'text-orange-400' : 'text-text-primary'}`}>
                    {totalCoordSellers}
                  </p>
                  <p className="text-xs text-muted mt-0.5">in coordinated events</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">SOL extracted</p>
                  <p className={`text-2xl font-bold font-mono ${totalSolDumped > 0 ? 'text-red-400' : 'text-text-primary'}`}>
                    {totalSolDumped.toFixed(2)}
                  </p>
                  <p className="text-xs text-muted mt-0.5">SOL from coord dumps</p>
                </CardContent>
              </Card>
            </div>

            {result.coordSells.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No coordinated sells detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      All {result.soloSells} sell transactions were by individual wallets in different slots.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-muted uppercase tracking-wider font-medium">
                    Coordinated dump events — ordered by wallet count
                  </p>
                  <p className="text-xs text-muted">{result.soloSells} solo sells not shown</p>
                </div>
                {result.coordSells.map((group, i) => (
                  <SellGroupCard key={group.slot} group={group} index={i} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
