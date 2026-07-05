'use client';

import { useState, useCallback } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { WalletGraph } from '@/components/graph/WalletGraph';
import { walletApi, isValidSolanaAddress, truncateAddress } from '@/lib/api';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { PathFindingResult } from '@/types';
import { Search, Route, Layers, Network, X, Copy, Check, ChevronDown, ChevronUp, ArrowRight, ExternalLink } from 'lucide-react';

const typeColors: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'default'> = {
  SOL_TRANSFER: 'primary',
  TOKEN_TRANSFER: 'default',
  SWAP: 'warning',
  NFT_MINT: 'success',
  NFT_SALE: 'success',
  UNKNOWN: 'default',
};

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handleCopy} className="p-1 rounded text-muted hover:text-primary transition-colors">
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

export default function PathsPage() {
  const [walletA, setWalletA] = usePersistedState('paths:walletA', '');
  const [walletB, setWalletB] = usePersistedState('paths:walletB', '');
  const [maxDepth, setMaxDepth] = usePersistedState('paths:maxDepth', 2);
  const [result, setResult] = usePersistedState<PathFindingResult | null>('paths:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [expandedPaths, setExpandedPaths] = useState<Set<number>>(new Set([0]));

  const handleClear = () => {
    setWalletA('');
    setWalletB('');
    setMaxDepth(2);
    setResult(null);
    setError('');
  };

  const handleSearch = async () => {
    if (!isValidSolanaAddress(walletA) || !isValidSolanaAddress(walletB)) {
      setError('Both wallet addresses must be valid Solana addresses');
      return;
    }
    if (walletA === walletB) {
      setError('Wallet addresses must be different');
      return;
    }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.findPaths(walletA.trim(), walletB.trim(), maxDepth);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Path search failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header
        title="Path Finder"
        description="Detect indirect connections between wallets using BFS graph traversal"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Search size={16} className="text-accent" />
                Search Parameters
              </CardTitle>
              {(walletA || walletB || result) && (
                <Button variant="ghost" size="sm" onClick={handleClear} className="text-muted hover:text-danger">
                  <X size={14} /> Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Source Wallet (A)"
                placeholder="Enter Solana address..."
                value={walletA}
                onChange={(e) => setWalletA(e.target.value)}
              />
              <Input
                label="Target Wallet (B)"
                placeholder="Enter Solana address..."
                value={walletB}
                onChange={(e) => setWalletB(e.target.value)}
              />
            </div>

            <div>
              <p className="text-xs font-medium text-text-secondary uppercase tracking-wider mb-2">Max Search Depth</p>
              <div className="flex gap-2 flex-wrap">
                {[1, 2, 3, 4, 5].map((d) => (
                  <button
                    key={d}
                    onClick={() => setMaxDepth(d)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium border transition-all ${
                      maxDepth === d
                        ? 'bg-primary/10 text-primary-light border-primary/30'
                        : 'bg-surface-2 text-text-secondary border-border hover:border-border-2'
                    }`}
                  >
                    {d} hop{d > 1 ? 's' : ''}
                    {d >= 4 && <span className="ml-1.5 text-xs text-warning opacity-80">slow</span>}
                  </button>
                ))}
              </div>
              <p className="text-xs text-muted mt-1.5">
                {maxDepth <= 3
                  ? 'More hops = more wallets analyzed = slower but more thorough'
                  : `⚠ ${maxDepth} hops can take 30–80s — explores up to ${maxDepth === 4 ? 250 : 350} wallets`}
              </p>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <Button onClick={handleSearch} loading={loading} disabled={!walletA || !walletB}>
              Find Paths
            </Button>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="py-8 flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Performing BFS traversal across wallet graph...</p>
              <p className="text-muted text-xs">This may take up to {maxDepth >= 4 ? 80 : 40} seconds for deep searches</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><Route size={10} /> Paths Found</p>
                  <p className={`text-lg font-bold font-mono ${result.found ? 'text-accent' : 'text-danger'}`}>
                    {result.paths.length}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><Network size={10} /> Wallets Analyzed</p>
                  <p className="text-text-primary text-lg font-bold font-mono">{result.analyzedWallets}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><Layers size={10} /> Shortest Path</p>
                  <p className="text-text-primary text-lg font-bold font-mono">
                    {result.found ? `${result.paths[0].depth} hop${result.paths[0].depth !== 1 ? 's' : ''}` : 'N/A'}
                  </p>
                </CardContent>
              </Card>
            </div>

            {result.found && (
              <Card className="h-96">
                <CardHeader>
                  <CardTitle className="text-sm">Connection Graph</CardTitle>
                </CardHeader>
                <CardContent className="h-72">
                  <WalletGraph paths={result.paths} walletA={walletA} walletB={walletB} />
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-sm">
                  {result.found ? 'Paths Discovered' : 'No Paths Found'}
                </CardTitle>
              </CardHeader>
              <CardContent>
                {!result.found ? (
                  <div className="space-y-2">
                    <p className="text-text-secondary text-sm">
                      No connection found between these wallets within {maxDepth} hop{maxDepth > 1 ? 's' : ''}.
                    </p>
                    {result.timedOut && (
                      <p className="text-warning text-xs">
                        ⚠ Search timed out after analyzing {result.analyzedWallets} wallets — some paths may not have been explored. Try a lower hop count.
                      </p>
                    )}
                    {!result.timedOut && maxDepth < 5 && (
                      <p className="text-muted text-xs">Try increasing the search depth.</p>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {result.timedOut && (
                      <p className="text-warning text-xs mb-3">
                        ⚠ Search timed out — these are the paths found before the time limit.
                      </p>
                    )}
                    {result.paths.map((path, i) => {
                      const isExpanded = expandedPaths.has(i);
                      return (
                        <div key={i} className="bg-surface-2 border border-border rounded-lg overflow-hidden">
                          {/* Path header */}
                          <button
                            className="w-full flex items-center justify-between p-3 hover:bg-surface-3/50 transition-colors"
                            onClick={() => setExpandedPaths((prev) => {
                              const next = new Set(prev);
                              if (next.has(i)) next.delete(i); else next.add(i);
                              return next;
                            })}
                          >
                            <div className="flex items-center gap-2">
                              <Badge variant="primary">Path {i + 1}</Badge>
                              <Badge variant="default">{path.depth} hop{path.depth !== 1 ? 's' : ''}</Badge>
                              <span className="text-xs text-muted">{path.transactions} txs · {path.volumeDisplay}</span>
                            </div>
                            <div className="flex items-center gap-3">
                              <div className="flex items-center gap-1">
                                {path.path.map((addr, j) => (
                                  <div key={addr} className="flex items-center gap-1">
                                    <span className={`text-xs font-mono px-1.5 py-0.5 rounded ${
                                      j === 0 ? 'bg-primary/10 text-primary-light' : j === path.path.length - 1 ? 'bg-accent/10 text-accent' : 'bg-surface-3 text-text-secondary'
                                    }`}>{truncateAddress(addr)}</span>
                                    {j < path.path.length - 1 && <ArrowRight size={10} className="text-muted" />}
                                  </div>
                                ))}
                              </div>
                              {isExpanded ? <ChevronUp size={14} className="text-muted" /> : <ChevronDown size={14} className="text-muted" />}
                            </div>
                          </button>

                          {/* Expanded hop details */}
                          {isExpanded && path.hops && path.hops.length > 0 && (
                            <div className="border-t border-border divide-y divide-border/50">
                              {path.hops.map((hop, hi) => (
                                <div key={hi} className="px-4 py-3 space-y-2">
                                  <div className="flex items-center gap-2 flex-wrap">
                                    <span className={`text-xs font-mono px-2 py-1 rounded border ${hop.from === walletA ? 'bg-primary/10 text-primary-light border-primary/20' : hop.from === walletB ? 'bg-accent/10 text-accent border-accent/20' : 'bg-surface-3 text-text-secondary border-border'}`}>
                                      {truncateAddress(hop.from, 8)}
                                    </span>
                                    <ArrowRight size={12} className="text-muted flex-shrink-0" />
                                    <span className={`text-xs font-mono px-2 py-1 rounded border ${hop.to === walletB ? 'bg-accent/10 text-accent border-accent/20' : hop.to === walletA ? 'bg-primary/10 text-primary-light border-primary/20' : 'bg-surface-3 text-text-secondary border-border'}`}>
                                      {truncateAddress(hop.to, 8)}
                                    </span>
                                    <span className="text-xs text-muted ml-auto">{hop.transactions} tx{hop.transactions !== 1 ? 's' : ''} · {hop.volumeDisplay}</span>
                                  </div>
                                  <div className="flex items-center gap-2 flex-wrap">
                                    {hop.types.map((t) => (
                                      <Badge key={t} variant={typeColors[t] ?? 'default'}>{t.replace(/_/g, ' ')}</Badge>
                                    ))}
                                    {hop.firstDate && (
                                      <span className="text-xs text-muted ml-auto">
                                        {new Date(hop.firstDate).toLocaleDateString()} – {new Date(hop.lastDate!).toLocaleDateString()}
                                      </span>
                                    )}
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </CardContent>
            </Card>

            {/* All wallets involved */}
            {result.found && (() => {
              const allWallets = new Map<string, 'source' | 'target' | 'intermediate'>();
              for (const path of result.paths) {
                path.path.forEach((addr) => {
                  if (addr === walletA) allWallets.set(addr, 'source');
                  else if (addr === walletB) allWallets.set(addr, 'target');
                  else if (!allWallets.has(addr)) allWallets.set(addr, 'intermediate');
                });
              }
              return (
                <Card>
                  <CardHeader>
                    <CardTitle className="text-sm">Wallets Involved ({allWallets.size})</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {[...allWallets.entries()].map(([addr, role]) => (
                      <div key={addr} className="flex items-center gap-2 bg-surface-2 rounded-lg px-3 py-2">
                        <span className={`text-xs px-1.5 py-0.5 rounded font-medium flex-shrink-0 ${
                          role === 'source' ? 'bg-primary/10 text-primary-light' :
                          role === 'target' ? 'bg-accent/10 text-accent' :
                          'bg-surface-3 text-muted'
                        }`}>
                          {role === 'source' ? 'A' : role === 'target' ? 'B' : 'mid'}
                        </span>
                        <span className="text-xs font-mono text-text-primary flex-1 break-all">{addr}</span>
                        <CopyButton text={addr} />
                        <a
                          href={`https://solscan.io/account/${addr}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-1 text-muted hover:text-primary transition-colors"
                        >
                          <ExternalLink size={12} />
                        </a>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              );
            })()}
          </div>
        )}
      </div>
    </>
  );
}
