'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatSol } from '@/lib/api';
import { FundFlowGraph } from '@/components/graph/FundFlowGraph';
import type { FundFlowResult } from '@/types';
import { GitBranch, Copy, Check, ExternalLink, ArrowRight, X } from 'lucide-react';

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

const DEPTH_COLORS = ['text-purple-400', 'text-blue-400', 'text-cyan-400', 'text-emerald-400'];
const DEPTH_BG    = ['bg-purple-500/10', 'bg-blue-500/10', 'bg-cyan-500/10', 'bg-emerald-500/10'];
const DEPTH_BORDER = ['border-purple-500/30', 'border-blue-500/30', 'border-cyan-500/30', 'border-emerald-500/30'];

const MIN_SOL_OPTIONS = [0.01, 0.05, 0.1, 0.5];

export default function FundFlowPage() {
  const [seedWallet, setSeedWallet] = usePersistedState('fund-flow:seedWallet', '');
  const [maxDepth, setMaxDepth] = usePersistedState('fund-flow:maxDepth', 2);
  const [minAmountSol, setMinAmountSol] = usePersistedState('fund-flow:minAmountSol', 0.05);
  const [result, setResult] = usePersistedState<FundFlowResult | null>('fund-flow:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setSeedWallet('');
    setMaxDepth(2);
    setMinAmountSol(0.05);
    setResult(null);
    setError('');
  };

  const handleTrace = async () => {
    const addr = seedWallet.trim();
    if (!isValidSolanaAddress(addr)) { setError('Enter a valid Solana wallet address'); return; }

    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.traceFundFlow({ seedWallet: addr, maxDepth, minAmountSol, maxNodes: 50 });
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Trace failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const isValid = isValidSolanaAddress(seedWallet.trim());
  const nonSeedNodes = result ? result.nodes.filter((n) => n.depth > 0) : [];

  return (
    <>
      <Header
        title="Fund Flow Tracer"
        description="Trace where SOL flows from a seed wallet across multiple hops — reveals if an insider funded multiple buyer wallets"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitBranch size={16} className="text-accent" />
              Trace Configuration
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <p className="text-xs text-muted mb-1.5">Seed wallet</p>
              <input
                type="text"
                placeholder="Wallet address to start tracing from..."
                value={seedWallet}
                onChange={(e) => setSeedWallet(e.target.value)}
                className={`w-full bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                  seedWallet && !isValid ? 'border-danger/50' : 'border-border focus:border-primary/50'
                }`}
              />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-xs text-muted mb-1.5">Max depth</p>
                <div className="flex gap-2">
                  {[1, 2, 3].map((d) => (
                    <button
                      key={d}
                      onClick={() => setMaxDepth(d)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        maxDepth === d
                          ? 'bg-primary/20 border-primary/40 text-primary-light'
                          : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                      }`}
                    >
                      {d} hop{d > 1 ? 's' : ''}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="text-xs text-muted mb-1.5">Min SOL transfer</p>
                <div className="flex gap-2">
                  {MIN_SOL_OPTIONS.map((v) => (
                    <button
                      key={v}
                      onClick={() => setMinAmountSol(v)}
                      className={`flex-1 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        minAmountSol === v
                          ? 'bg-primary/20 border-primary/40 text-primary-light'
                          : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                      }`}
                    >
                      {v} SOL
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleTrace} loading={loading} disabled={!isValid}>
                Trace Fund Flow
              </Button>
              {(result || seedWallet) && !loading && (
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
              <p className="text-text-secondary text-sm">Tracing SOL transfers across the network — this may take a moment...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Total wallets</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.nodes.length}</p>
                  <p className="text-xs text-muted mt-0.5">Across {result.maxDepth} hop{result.maxDepth > 1 ? 's' : ''}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Funded wallets</p>
                  <p className={`text-2xl font-bold font-mono ${nonSeedNodes.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {nonSeedNodes.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">Receiving ≥{result.minAmountSol} SOL</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Connections</p>
                  <p className="text-2xl font-bold font-mono text-blue-400">{result.edges.length}</p>
                  <p className="text-xs text-muted mt-0.5">SOL transfer edges</p>
                </CardContent>
              </Card>
              <Card glow={result.totalTracked > 1}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Total SOL out</p>
                  <p className="text-2xl font-bold font-mono text-purple-400">{result.totalTracked.toFixed(3)}</p>
                  <p className="text-xs text-muted mt-0.5">From seed wallet</p>
                </CardContent>
              </Card>
            </div>

            {/* Depth legend */}
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set(result.nodes.map((n) => n.depth))).sort().map((d) => {
                const count = result.nodes.filter((n) => n.depth === d).length;
                return (
                  <div
                    key={d}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium ${DEPTH_BG[d]} ${DEPTH_BORDER[d]} ${DEPTH_COLORS[d]}`}
                  >
                    <div className={`w-2 h-2 rounded-full border ${DEPTH_BORDER[d]} ${DEPTH_BG[d]}`} />
                    {d === 0 ? `Seed (1 wallet)` : `Hop ${d} (${count} wallet${count !== 1 ? 's' : ''})`}
                  </div>
                );
              })}
            </div>

            {/* Graph */}
            {result.nodes.length > 1 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Flow Graph</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div style={{ height: 480 }}>
                    <FundFlowGraph result={result} />
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-6 text-center">
                  <p className="text-sm text-muted">No outgoing SOL transfers above {result.minAmountSol} SOL found from this wallet.</p>
                </CardContent>
              </Card>
            )}

            {/* Node table */}
            {nonSeedNodes.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Funded Wallets</CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2.5 px-4 text-muted font-medium">Wallet</th>
                          <th className="text-center py-2.5 px-3 text-muted font-medium">Hop</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Received SOL</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Tx Count</th>
                          <th className="text-right py-2.5 px-3 text-muted font-medium">Funded by</th>
                        </tr>
                      </thead>
                      <tbody>
                        {nonSeedNodes
                          .sort((a, b) => a.depth - b.depth || b.receivedSol - a.receivedSol)
                          .map((node) => {
                            const parentEdge = result.edges.find((e) => e.to === node.address);
                            const parentNode = parentEdge ? result.nodes.find((n) => n.address === parentEdge.from) : null;
                            const colorClass = DEPTH_COLORS[node.depth] ?? DEPTH_COLORS[DEPTH_COLORS.length - 1];
                            return (
                              <tr key={node.address} className="border-b border-border/40 hover:bg-surface-2/50 transition-colors">
                                <td className="py-3 px-4">
                                  <div className="flex items-center gap-1">
                                    <span className="font-mono text-text-primary">{truncateAddress(node.address, 6)}</span>
                                    <CopyButton text={node.address} />
                                    <a
                                      href={`https://solscan.io/account/${node.address}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 text-muted hover:text-primary transition-colors"
                                    >
                                      <ExternalLink size={10} />
                                    </a>
                                  </div>
                                </td>
                                <td className="py-3 px-3 text-center">
                                  <span className={`font-semibold ${colorClass}`}>Hop {node.depth}</span>
                                </td>
                                <td className="py-3 px-3 text-right">
                                  <span className={`font-mono font-semibold ${colorClass}`}>
                                    {formatSol(node.receivedSol, 3)}
                                  </span>
                                </td>
                                <td className="py-3 px-3 text-right text-muted">{node.txCount}</td>
                                <td className="py-3 px-3 text-right">
                                  {parentNode && (
                                    <div className="flex items-center justify-end gap-1">
                                      <ArrowRight size={10} className="text-muted" />
                                      <span className="font-mono text-muted">
                                        {parentNode.depth === 0 ? 'SEED' : truncateAddress(parentNode.address, 4)}
                                      </span>
                                    </div>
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
            )}
          </div>
        )}
      </div>
    </>
  );
}
