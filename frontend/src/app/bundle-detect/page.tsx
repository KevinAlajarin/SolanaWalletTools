'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { BundleDetectResult, BundleGroup } from '@/types';
import { Layers, Copy, Check, ExternalLink, AlertTriangle, ShieldCheck, ChevronDown, ChevronUp, X } from 'lucide-react';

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

function bundleRisk(walletCount: number): { label: string; textColor: string; borderColor: string; bgColor: string } {
  if (walletCount >= 5) return { label: 'Critical', textColor: 'text-red-400', borderColor: 'border-red-500/40', bgColor: 'bg-red-500/10' };
  if (walletCount >= 3) return { label: 'High',     textColor: 'text-orange-400', borderColor: 'border-orange-500/40', bgColor: 'bg-orange-500/10' };
  return              { label: 'Suspicious', textColor: 'text-yellow-400', borderColor: 'border-yellow-500/40', bgColor: 'bg-yellow-500/10' };
}

function BundleCard({ bundle, index }: { bundle: BundleGroup; index: number }) {
  const [expanded, setExpanded] = useState(index === 0);
  const risk = bundleRisk(bundle.wallets.length);

  return (
    <Card className={`border ${risk.borderColor} ${risk.bgColor}`}>
      <button
        className="w-full text-left"
        onClick={() => setExpanded((p) => !p)}
      >
        <CardHeader>
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <AlertTriangle size={14} className={risk.textColor} />
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted font-medium">Bundle #{index + 1}</span>
                  <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${risk.bgColor} ${risk.borderColor} ${risk.textColor}`}>
                    {risk.label}
                  </span>
                </div>
                <p className="text-xs text-muted mt-0.5">
                  <span className={`font-semibold ${risk.textColor}`}>{bundle.wallets.length} wallets</span>
                  {' '}bought in the same slot · {formatDate(bundle.timestamp)}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-4 text-right">
              <div>
                <p className="text-xs text-muted">Slot</p>
                <p className="text-xs font-mono text-text-secondary">{bundle.slot.toLocaleString()}</p>
              </div>
              <div>
                <p className="text-xs text-muted">Total tokens</p>
                <p className="text-xs font-mono font-semibold text-text-primary">{formatTokenAmount(bundle.totalTokens)}</p>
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
                  <th className="text-right py-2 px-3 text-muted font-medium">Tokens received</th>
                  <th className="text-right py-2 px-3 text-muted font-medium">Tx</th>
                </tr>
              </thead>
              <tbody>
                {bundle.wallets.map((entry, i) => (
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

export default function BundleDetectPage() {
  const [tokenMint, setTokenMint] = usePersistedState('bundle-detect:tokenMint', '');
  const [limit, setLimit] = usePersistedState<50 | 100 | 200>('bundle-detect:limit', 100);
  const [result, setResult] = usePersistedState<BundleDetectResult | null>('bundle-detect:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setTokenMint('');
    setLimit(100);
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
      const res = await walletApi.detectBundles(tokenMint.trim(), limit);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const bundleRate = result
    ? ((result.bundles.reduce((s, b) => s + b.wallets.length, 0) / Math.max(result.totalTransactions, 1)) * 100).toFixed(1)
    : null;

  return (
    <>
      <Header
        title="Bundle Detector"
        description="Detect wallets that bought a token in the same block — a key signal for coordinated insider buying"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Layers size={16} className="text-accent" />
              Token Mint Analysis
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
              <p className="text-xs text-muted mb-2">Transactions to scan</p>
              <div className="flex gap-2">
                {LIMIT_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    onClick={() => setLimit(opt)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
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
              <Button onClick={handleAnalyze} loading={loading} disabled={!tokenMint}>
                Detect Bundles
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
              <p className="text-text-secondary text-sm">
                Fetching recent transactions and grouping by slot...
              </p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Txs Analyzed</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.totalTransactions}</p>
                </CardContent>
              </Card>
              <Card glow={result.bundles.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Bundles Found</p>
                  <p className={`text-2xl font-bold font-mono ${result.bundles.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.bundles.length}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Wallets Bundled</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">
                    {result.bundles.reduce((s, b) => s + b.wallets.length, 0)}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Bundle Rate</p>
                  <p className={`text-2xl font-bold font-mono ${parseFloat(bundleRate ?? '0') > 20 ? 'text-orange-400' : 'text-text-primary'}`}>
                    {bundleRate}%
                  </p>
                </CardContent>
              </Card>
            </div>

            {result.bundles.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No bundles detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      All {result.totalTransactions} scanned transactions were in different slots — no coordinated buying found.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-3">
                <p className="text-xs text-muted uppercase tracking-wider font-medium">
                  Detected Bundles — ordered by wallet count
                </p>
                {result.bundles.map((bundle, i) => (
                  <BundleCard key={bundle.slot} bundle={bundle} index={i} />
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
