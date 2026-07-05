'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress } from '@/lib/api';
import type { CommonFunderResult, FunderCluster } from '@/types';
import {
  Users,
  Copy,
  Check,
  ExternalLink,
  Plus,
  Trash2,
  AlertTriangle,
  ShieldAlert,
  ShieldCheck,
  Link2,
  X,
} from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handleCopy} className="p-1 rounded transition-colors text-muted hover:text-primary">
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

function SolscanLink({ address }: { address: string }) {
  return (
    <a
      href={`https://solscan.io/account/${address}`}
      target="_blank"
      rel="noopener noreferrer"
      className="p-1 text-muted hover:text-primary transition-colors"
    >
      <ExternalLink size={11} />
    </a>
  );
}

function riskLevel(cluster: FunderCluster): { label: string; color: string; bg: string } {
  const n = cluster.connections.length;
  if (n >= 5) return { label: 'Critical', color: 'text-red-400', bg: 'bg-red-500/10 border-red-500/30' };
  if (n >= 3) return { label: 'High', color: 'text-orange-400', bg: 'bg-orange-500/10 border-orange-500/30' };
  return { label: 'Medium', color: 'text-yellow-400', bg: 'bg-yellow-500/10 border-yellow-500/30' };
}

function formatDate(d?: string): string {
  if (!d) return '—';
  return new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

export default function CommonFunderPage() {
  const [walletInputs, setWalletInputs] = usePersistedState<string[]>('common-funder:wallets', ['', '']);
  const [result, setResult] = usePersistedState<CommonFunderResult | null>('common-funder:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setWalletInputs(['', '']);
    setResult(null);
    setError('');
  };

  const addWallet = () => {
    if (walletInputs.length < 20) setWalletInputs((prev) => [...prev, '']);
  };

  const removeWallet = (idx: number) => {
    setWalletInputs((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateWallet = (idx: number, value: string) => {
    setWalletInputs((prev) => prev.map((w, i) => (i === idx ? value : w)));
  };

  const handleAnalyze = async () => {
    const wallets = walletInputs.map((w) => w.trim()).filter(Boolean);
    if (wallets.length < 2) {
      setError('Enter at least 2 wallet addresses');
      return;
    }
    const invalid = wallets.filter((w) => !isValidSolanaAddress(w));
    if (invalid.length > 0) {
      setError(`Invalid address: ${truncateAddress(invalid[0], 8)}`);
      return;
    }

    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.findCommonFunders(wallets);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const validCount = walletInputs.filter((w) => isValidSolanaAddress(w.trim())).length;

  return (
    <>
      <Header
        title="Common Funder Detection"
        description="Detect wallets funded from the same source — a key signal for insider groups and coordinated actors"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        {/* Input */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Users size={16} className="text-accent" />
              Wallets to Analyze
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {walletInputs.map((w, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <span className="text-xs text-muted font-mono w-5 text-right">{idx + 1}</span>
                <input
                  type="text"
                  placeholder="Solana wallet address..."
                  value={w}
                  onChange={(e) => updateWallet(idx, e.target.value)}
                  className={`flex-1 bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                    w && !isValidSolanaAddress(w.trim())
                      ? 'border-danger/50 focus:border-danger'
                      : 'border-border focus:border-primary/50'
                  }`}
                />
                {walletInputs.length > 2 && (
                  <button
                    onClick={() => removeWallet(idx)}
                    className="p-1.5 text-muted hover:text-danger transition-colors rounded"
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            ))}

            <div className="flex items-center justify-between pt-1">
              <button
                onClick={addWallet}
                disabled={walletInputs.length >= 20}
                className="flex items-center gap-1.5 text-xs text-primary-light hover:text-primary transition-colors disabled:opacity-40"
              >
                <Plus size={13} /> Add wallet
              </button>
              <span className="text-xs text-muted">{validCount} valid · {walletInputs.length} total</span>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={validCount < 2}>
                Analyze Common Funders
              </Button>
              {(result || walletInputs.some((w) => w.trim())) && !loading && (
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

        {/* Loading */}
        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Fetching transaction history for each wallet...</p>
            </CardContent>
          </Card>
        )}

        {/* Results */}
        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary bar */}
            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Wallets Analyzed</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.wallets.length}</p>
                </CardContent>
              </Card>
              <Card glow={result.clusters.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Funder Clusters Found</p>
                  <p className={`text-2xl font-bold font-mono ${result.clusters.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.clusters.length}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Isolated Wallets</p>
                  <p className="text-2xl font-bold font-mono text-text-secondary">{result.isolated.length}</p>
                </CardContent>
              </Card>
            </div>

            {/* Clusters */}
            {result.clusters.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No common funders detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      None of the analyzed wallets share a common SOL sender in their recent history.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <div className="space-y-4">
                <p className="text-xs text-muted uppercase tracking-wider font-medium">Detected Clusters</p>
                {result.clusters.map((cluster, i) => {
                  const risk = riskLevel(cluster);
                  return (
                    <Card key={cluster.funder} className={`border ${risk.bg}`}>
                      <CardHeader>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2">
                            <ShieldAlert size={15} className={risk.color} />
                            <div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-semibold text-muted uppercase tracking-wider">
                                  Cluster #{i + 1}
                                </span>
                                <span className={`text-xs font-bold px-1.5 py-0.5 rounded border ${risk.bg} ${risk.color}`}>
                                  {risk.label} Risk
                                </span>
                              </div>
                              <p className="text-xs text-muted mt-0.5">
                                {cluster.connections.length} wallets share this funder
                              </p>
                            </div>
                          </div>
                        </div>

                        {/* Funder address */}
                        <div className="mt-3 bg-surface-2/60 rounded-lg px-3 py-2.5 border border-border/50">
                          <p className="text-xs text-muted mb-1 flex items-center gap-1">
                            <Link2 size={10} /> Common Funder
                          </p>
                          <div className="flex items-center gap-1.5">
                            <AlertTriangle size={12} className={risk.color} />
                            <span className="font-mono text-sm text-text-primary break-all">{cluster.funder}</span>
                            <CopyButton text={cluster.funder} />
                            <SolscanLink address={cluster.funder} />
                          </div>
                        </div>
                      </CardHeader>

                      <CardContent className="pt-0">
                        <p className="text-xs text-muted mb-2">Funded wallets:</p>
                        <div className="space-y-1.5">
                          {cluster.connections.map((conn) => (
                            <div
                              key={conn.wallet}
                              className="flex items-center justify-between bg-surface-2/40 rounded-lg px-3 py-2 border border-border/30"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <div className="w-1.5 h-1.5 rounded-full bg-primary/60 flex-shrink-0" />
                                <span className="font-mono text-xs text-text-primary break-all">{conn.wallet}</span>
                                <CopyButton text={conn.wallet} />
                                <SolscanLink address={conn.wallet} />
                              </div>
                              <div className="flex items-center gap-3 flex-shrink-0 ml-2 text-right">
                                <div>
                                  <p className="text-xs text-muted">SOL txs</p>
                                  <p className="text-xs font-mono font-semibold text-text-primary">{conn.txCount}</p>
                                </div>
                                <div>
                                  <p className="text-xs text-muted">First seen</p>
                                  <p className="text-xs font-mono text-text-secondary">{formatDate(conn.firstSeen)}</p>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}

            {/* Isolated wallets */}
            {result.isolated.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm flex items-center gap-2">
                    <ShieldCheck size={14} className="text-accent" />
                    No Common Funder ({result.isolated.length})
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-1.5">
                  {result.isolated.map((wallet) => (
                    <div key={wallet} className="flex items-center gap-2 bg-surface-2/30 rounded-lg px-3 py-2 border border-border/20">
                      <div className="w-1.5 h-1.5 rounded-full bg-accent/40 flex-shrink-0" />
                      <span className="font-mono text-xs text-text-secondary break-all">{wallet}</span>
                      <CopyButton text={wallet} />
                      <SolscanLink address={wallet} />
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </div>
        )}
      </div>
    </>
  );
}
