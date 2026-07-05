'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { walletApi, isValidSolanaAddress, truncateAddress } from '@/lib/api';
import type { WalletAgeResult, WalletAgeEntry, WalletRiskLevel } from '@/types';
import { Clock, Copy, Check, ExternalLink, Plus, Trash2, Info, ShieldAlert, ShieldCheck, X } from 'lucide-react';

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

function formatDate(d?: string): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

function formatDateTime(d?: string): string {
  if (!d) return '—';
  return new Date(d).toLocaleString('en-US', {
    month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit',
  });
}

const RISK_CONFIG: Record<WalletRiskLevel, { label: string; textColor: string; bg: string; border: string }> = {
  critical: { label: 'Critical',  textColor: 'text-red-400',    bg: 'bg-red-500/10',    border: 'border-l-red-500' },
  high:     { label: 'High',      textColor: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-l-orange-500' },
  medium:   { label: 'Medium',    textColor: 'text-yellow-400', bg: 'bg-yellow-500/10', border: 'border-l-yellow-500' },
  low:      { label: 'Low',       textColor: 'text-accent',     bg: 'bg-accent/10',     border: 'border-l-accent' },
};

function DeltaBadge({ days, isEstablished }: { days?: number; isEstablished: boolean }) {
  if (isEstablished) return <span className="text-accent text-xs">Established wallet</span>;
  if (days === undefined) return <span className="text-muted text-xs">—</span>;
  if (days === 0) return (
    <span className="px-1.5 py-0.5 rounded text-xs font-bold bg-red-500/15 text-red-400 border border-red-500/30">
      Same day ⚠
    </span>
  );
  const color = days <= 3 ? 'text-red-400 bg-red-500/10 border-red-500/20'
    : days <= 7 ? 'text-orange-400 bg-orange-500/10 border-orange-500/20'
    : days <= 30 ? 'text-yellow-400 bg-yellow-500/10 border-yellow-500/20'
    : 'text-muted bg-surface-2 border-border';
  return (
    <span className={`px-1.5 py-0.5 rounded text-xs font-medium border ${color}`}>
      {days}d before buy
    </span>
  );
}

const SCAN_OPTIONS = [
  { value: 'quick',    label: 'Quick',    desc: '~300 txs / wallet' },
  { value: 'standard', label: 'Standard', desc: '~1000 txs / wallet' },
  { value: 'deep',     label: 'Deep',     desc: '~2000 txs / wallet' },
] as const;

type Mode = 'token' | 'manual';

export default function WalletAgePage() {
  const [mode, setMode] = useState<Mode>('token');
  const [tokenMint, setTokenMint] = usePersistedState('wallet-age:tokenMint', '');
  const [walletInputs, setWalletInputs] = usePersistedState<string[]>('wallet-age:wallets', ['', '']);
  const [scanDepth, setScanDepth] = useState<'quick' | 'standard' | 'deep'>('standard');
  const [result, setResult] = usePersistedState<WalletAgeResult | null>('wallet-age:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setWalletInputs(['', '']);
    setResult(null);
    setError('');
  };

  const addWallet = () => { if (walletInputs.length < 30) setWalletInputs((p) => [...p, '']); };
  const removeWallet = (i: number) => setWalletInputs((p) => p.filter((_, j) => j !== i));
  const updateWallet = (i: number, v: string) => setWalletInputs((p) => p.map((w, j) => j === i ? v : w));

  const handleAnalyze = async () => {
    setError('');

    if (mode === 'token') {
      if (!isValidSolanaAddress(tokenMint.trim())) { setError('Invalid token mint address'); return; }
    } else {
      const valid = walletInputs.filter((w) => isValidSolanaAddress(w.trim()));
      if (valid.length < 1) { setError('Enter at least 1 valid wallet address'); return; }
    }

    setLoading(true);
    setResult(null);
    try {
      const params = mode === 'token'
        ? { tokenMint: tokenMint.trim(), scanDepth }
        : { wallets: walletInputs.map((w) => w.trim()).filter((w) => isValidSolanaAddress(w)), scanDepth };

      const res = await walletApi.analyzeWalletAges(params);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const criticalCount = result?.entries.filter((e) => e.riskLevel === 'critical').length ?? 0;
  const highCount = result?.entries.filter((e) => e.riskLevel === 'high').length ?? 0;

  return (
    <>
      <Header
        title="Wallet Age Analysis"
        description="Detect wallets created specifically for a token — new wallets that buy on day 0 are a strong insider signal"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock size={16} className="text-accent" />
              Analysis Mode
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {/* Mode toggle */}
            <div className="flex gap-2">
              {(['token', 'manual'] as Mode[]).map((m) => (
                <button
                  key={m}
                  onClick={() => setMode(m)}
                  className={`px-4 py-2 rounded-lg text-xs font-medium border transition-colors ${
                    mode === m
                      ? 'bg-primary/20 border-primary/40 text-primary-light'
                      : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                  }`}
                >
                  {m === 'token' ? '🪙 By Token Mint' : '✍️ Manual Wallets'}
                </button>
              ))}
            </div>

            {mode === 'token' ? (
              <div className="space-y-3">
                <Input
                  label="Token Mint Address"
                  placeholder="Enter token mint (CA)..."
                  value={tokenMint}
                  onChange={(e) => setTokenMint(e.target.value)}
                />
                <p className="text-xs text-muted flex items-center gap-1">
                  <Info size={11} />
                  Automatically fetches the first 20 buyers of this token and analyzes their wallet ages.
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-muted font-medium">Wallet addresses to analyze</p>
                {walletInputs.map((w, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <span className="text-xs text-muted font-mono w-5 text-right">{idx + 1}</span>
                    <input
                      type="text"
                      placeholder="Solana wallet address..."
                      value={w}
                      onChange={(e) => updateWallet(idx, e.target.value)}
                      className={`flex-1 bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                        w && !isValidSolanaAddress(w.trim()) ? 'border-danger/50' : 'border-border focus:border-primary/50'
                      }`}
                    />
                    {walletInputs.length > 1 && (
                      <button onClick={() => removeWallet(idx)} className="p-1.5 text-muted hover:text-danger transition-colors rounded">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  onClick={addWallet}
                  disabled={walletInputs.length >= 30}
                  className="flex items-center gap-1.5 text-xs text-primary-light hover:text-primary transition-colors disabled:opacity-40 mt-1"
                >
                  <Plus size={13} /> Add wallet
                </button>
              </div>
            )}

            {/* Scan depth */}
            <div>
              <p className="text-xs text-muted mb-2">History scan depth per wallet</p>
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
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading}>
                Analyze Wallet Ages
              </Button>
              {(result || tokenMint || walletInputs.some((w) => w.trim())) && !loading && (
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
                <p className="text-text-secondary text-sm">Fetching transaction histories and wallet ages...</p>
                <p className="text-muted text-xs mt-0.5">May take 30–90s depending on scan depth and wallet count</p>
              </div>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Wallets Analyzed</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.entries.length}</p>
                  {result.tokenSymbol && <p className="text-xs text-muted mt-0.5">${result.tokenSymbol} buyers</p>}
                </CardContent>
              </Card>
              <Card glow={criticalCount > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Critical Risk</p>
                  <p className={`text-2xl font-bold font-mono ${criticalCount > 0 ? 'text-red-400' : 'text-text-primary'}`}>
                    {criticalCount}
                  </p>
                  <p className="text-xs text-muted mt-0.5">New wallet, bought day 0–3</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">High Risk</p>
                  <p className={`text-2xl font-bold font-mono ${highCount > 0 ? 'text-orange-400' : 'text-text-primary'}`}>
                    {highCount}
                  </p>
                  <p className="text-xs text-muted mt-0.5">Activated within 7 days</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Established</p>
                  <p className="text-2xl font-bold font-mono text-accent">
                    {result.entries.filter((e) => e.riskLevel === 'low').length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">Old wallets, lower risk</p>
                </CardContent>
              </Card>
            </div>

            {/* Alert if suspicious */}
            {criticalCount + highCount > 0 && (
              <Card className="border border-red-500/30 bg-red-500/5">
                <CardContent className="flex items-start gap-3 py-4">
                  <ShieldAlert size={16} className="text-red-400 flex-shrink-0 mt-0.5" />
                  <p className="text-sm text-red-400">
                    <span className="font-semibold">{criticalCount + highCount} wallet{criticalCount + highCount > 1 ? 's' : ''}</span>
                    {' '}show signs of being created specifically for this token —
                    new wallets that buy within days of their creation are a key insider signal.
                  </p>
                </CardContent>
              </Card>
            )}

            {/* Table */}
            <Card>
              <CardContent className="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="text-left py-2.5 px-4 text-muted font-medium">Wallet</th>
                        <th className="text-left py-2.5 px-3 text-muted font-medium">Wallet created</th>
                        {result.tokenMint && (
                          <th className="text-left py-2.5 px-3 text-muted font-medium">First token buy</th>
                        )}
                        <th className="text-center py-2.5 px-3 text-muted font-medium">Gap</th>
                        <th className="text-right py-2.5 px-3 text-muted font-medium">Total txs</th>
                        <th className="text-center py-2.5 px-4 text-muted font-medium">Risk</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.entries.map((entry) => {
                        const risk = RISK_CONFIG[entry.riskLevel];
                        return (
                          <tr
                            key={entry.wallet}
                            className={`border-b border-border/40 hover:bg-surface-2/40 transition-colors border-l-2 ${risk.border}`}
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-1">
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
                            <td className="py-3 px-3 text-text-secondary">
                              {entry.isEstablished
                                ? <span className="text-muted">500+ txs ago</span>
                                : entry.firstTxDate
                                ? <div>
                                    <p>{formatDate(entry.firstTxDate)}</p>
                                    {entry.walletAgeDays !== undefined && (
                                      <p className="text-muted mt-0.5">{entry.walletAgeDays}d old today</p>
                                    )}
                                  </div>
                                : <span className="text-muted">—</span>
                              }
                            </td>
                            {result.tokenMint && (
                              <td className="py-3 px-3 text-text-secondary">
                                {entry.tokenFirstBuyDate
                                  ? formatDateTime(entry.tokenFirstBuyDate)
                                  : <span className="text-muted">—</span>
                                }
                              </td>
                            )}
                            <td className="py-3 px-3 text-center">
                              <DeltaBadge days={entry.daysToFirstBuy} isEstablished={entry.isEstablished} />
                            </td>
                            <td className="py-3 px-3 text-right font-mono text-text-secondary">
                              {entry.isEstablished ? '500+' : entry.totalTxCount}
                            </td>
                            <td className="py-3 px-4 text-center">
                              <span className={`px-2 py-0.5 rounded text-xs font-semibold border ${risk.bg} border-current ${risk.textColor}`}>
                                {risk.label}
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

            {result.entries.length === 0 && (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <p className="text-sm text-text-secondary">No wallets to display. Try a deeper scan depth.</p>
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
