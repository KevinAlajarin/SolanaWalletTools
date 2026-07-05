'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress } from '@/lib/api';
import { ClusterGraph } from '@/components/graph/ClusterGraph';
import type { ClusterMapResult, WalletCluster } from '@/types';
import { Network, Copy, Check, ExternalLink, ShieldCheck, X } from 'lucide-react';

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

const CLUSTER_COLORS = [
  { text: 'text-purple-400', bg: 'bg-purple-500/10', border: 'border-purple-500/30', dot: '#9945ff' },
  { text: 'text-emerald-400', bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', dot: '#14f195' },
  { text: 'text-orange-400', bg: 'bg-orange-500/10', border: 'border-orange-500/30', dot: '#f97316' },
  { text: 'text-blue-400', bg: 'bg-blue-500/10', border: 'border-blue-500/30', dot: '#3b82f6' },
  { text: 'text-pink-400', bg: 'bg-pink-500/10', border: 'border-pink-500/30', dot: '#ec4899' },
  { text: 'text-amber-400', bg: 'bg-amber-500/10', border: 'border-amber-500/30', dot: '#f59e0b' },
];

function ClusterCard({ cluster, index }: { cluster: WalletCluster; index: number }) {
  const color = CLUSTER_COLORS[index % CLUSTER_COLORS.length];
  return (
    <Card className={`border ${color.border} ${color.bg}`}>
      <CardHeader>
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2.5 h-2.5 rounded-full flex-shrink-0" style={{ background: color.dot }} />
            <CardTitle className={`text-sm ${color.text}`}>Cluster {index + 1}</CardTitle>
          </div>
          <div className="flex items-center gap-2">
            {cluster.signals.map((s) => (
              <span
                key={s}
                className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${color.bg} ${color.border} ${color.text}`}
              >
                {s === 'bundle' ? 'Bundle' : 'Co-funded'}
              </span>
            ))}
            <span className="text-xs text-muted">{cluster.size} wallets</span>
          </div>
        </div>
      </CardHeader>
      <CardContent className="pt-0">
        <div className="space-y-1">
          {cluster.wallets.map((addr) => (
            <div key={addr} className="flex items-center gap-1">
              <span className="font-mono text-xs text-text-primary">{truncateAddress(addr, 8)}</span>
              <CopyButton text={addr} />
              <a
                href={`https://solscan.io/account/${addr}`}
                target="_blank"
                rel="noopener noreferrer"
                className="p-1 text-muted hover:text-primary transition-colors"
              >
                <ExternalLink size={10} />
              </a>
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}

export default function ClusterMapPage() {
  const [tokenMint, setTokenMint] = usePersistedState('cluster-map:tokenMint', '');
  const [topN, setTopN] = usePersistedState('cluster-map:topN', 20);
  const [result, setResult] = usePersistedState<ClusterMapResult | null>('cluster-map:result', null);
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
      const res = await walletApi.buildClusterMap(mint, topN);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const isValid = isValidSolanaAddress(tokenMint.trim());
  const bundleEdges   = result?.edges.filter((e) => e.type === 'bundle').length ?? 0;
  const coFundedEdges = result?.edges.filter((e) => e.type === 'co-funded').length ?? 0;

  return (
    <>
      <Header
        title="Wallet Cluster Map"
        description="Group wallets connected by shared bundles or common funders — visualize insider networks at a glance"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Network size={16} className="text-accent" />
              Token to Cluster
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
              <p className="text-xs text-muted mb-1.5">Wallets to analyze</p>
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
                Build Cluster Map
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
              <p className="text-text-secondary text-sm">Analyzing first buyers, top holders, bundles and common funders...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Wallets analyzed</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.nodes.length}</p>
                  <p className="text-xs text-muted mt-0.5">first buyers + top holders</p>
                </CardContent>
              </Card>
              <Card glow={result.clusters.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Clusters found</p>
                  <p className={`text-2xl font-bold font-mono ${result.clusters.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.clusters.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">connected groups</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Bundle links</p>
                  <p className={`text-2xl font-bold font-mono ${bundleEdges > 0 ? 'text-orange-400' : 'text-text-primary'}`}>
                    {bundleEdges}
                  </p>
                  <p className="text-xs text-muted mt-0.5">same-slot buy pairs</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Co-funded links</p>
                  <p className={`text-2xl font-bold font-mono ${coFundedEdges > 0 ? 'text-purple-400' : 'text-text-primary'}`}>
                    {coFundedEdges}
                  </p>
                  <p className="text-xs text-muted mt-0.5">shared funder pairs</p>
                </CardContent>
              </Card>
            </div>

            {/* Edge legend */}
            <div className="flex flex-wrap gap-3">
              <div className="flex items-center gap-2 text-xs text-muted">
                <svg width="24" height="8"><line x1="0" y1="4" x2="24" y2="4" stroke="#f97316" strokeWidth="2" strokeDasharray="4 3" /></svg>
                Bundle (same slot buy)
              </div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <svg width="24" height="8"><line x1="0" y1="4" x2="24" y2="4" stroke="#a855f7" strokeWidth="2" /></svg>
                Co-funded (shared funder)
              </div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="text-yellow-400 font-bold">★</span> First buyer
              </div>
              <div className="flex items-center gap-2 text-xs text-muted">
                <span className="text-blue-400 font-bold">◆</span> Top holder
              </div>
            </div>

            {result.clusters.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No wallet clusters detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      None of the {result.nodes.length} analyzed wallets share a common funder or bundle connection.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Graph */}
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Cluster Graph</CardTitle>
                  </CardHeader>
                  <CardContent className="p-0">
                    <div style={{ height: 520 }}>
                      <ClusterGraph result={result} />
                    </div>
                  </CardContent>
                </Card>

                {/* Cluster breakdown */}
                <div>
                  <p className="text-xs text-muted uppercase tracking-wider font-medium mb-3">
                    Cluster Breakdown — ordered by size
                  </p>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {result.clusters.map((cluster, i) => (
                      <ClusterCard key={cluster.id} cluster={cluster} index={i} />
                    ))}
                  </div>
                </div>

                {result.isolated.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm text-muted">Isolated Wallets ({result.isolated.length})</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="flex flex-wrap gap-2">
                        {result.isolated.map((addr) => (
                          <div key={addr} className="flex items-center gap-1 bg-surface-2 border border-border rounded px-2 py-1">
                            <span className="font-mono text-xs text-muted">{truncateAddress(addr, 6)}</span>
                            <CopyButton text={addr} />
                          </div>
                        ))}
                      </div>
                    </CardContent>
                  </Card>
                )}
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
