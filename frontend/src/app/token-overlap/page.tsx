'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { TokenOverlapResult, OverlappingWallet } from '@/types';
import { GitMerge, Copy, Check, ExternalLink, Plus, Trash2, ShieldAlert, ShieldCheck, X } from 'lucide-react';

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

function formatPct(p: number): string {
  if (p < 0.01) return '<0.01%';
  return `${p.toFixed(2)}%`;
}

// Distinct colors for up to 5 tokens
const TOKEN_COLORS = [
  { bg: 'bg-purple-500/15',  text: 'text-purple-300',  border: 'border-purple-500/40'  },
  { bg: 'bg-blue-500/15',    text: 'text-blue-300',    border: 'border-blue-500/40'    },
  { bg: 'bg-emerald-500/15', text: 'text-emerald-300', border: 'border-emerald-500/40' },
  { bg: 'bg-rose-500/15',    text: 'text-rose-300',    border: 'border-rose-500/40'    },
  { bg: 'bg-amber-500/15',   text: 'text-amber-300',   border: 'border-amber-500/40'   },
];

function suspicionLabel(tokenCount: number, total: number): { label: string; color: string } {
  if (tokenCount === total) return { label: 'All tokens', color: 'text-red-400' };
  if (tokenCount >= total - 1 && total > 2) return { label: `${tokenCount}/${total} tokens`, color: 'text-orange-400' };
  return { label: `${tokenCount}/${total} tokens`, color: 'text-yellow-400' };
}

export default function TokenOverlapPage() {
  const [mintInputs, setMintInputs] = usePersistedState<string[]>('token-overlap:mints', ['', '']);
  const [minOverlap, setMinOverlap] = useState(2);
  const [result, setResult] = usePersistedState<TokenOverlapResult | null>('token-overlap:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setMintInputs(['', '']);
    setResult(null);
    setError('');
  };

  const addMint = () => { if (mintInputs.length < 5) setMintInputs((p) => [...p, '']); };
  const removeMint = (i: number) => setMintInputs((p) => p.filter((_, j) => j !== i));
  const updateMint = (i: number, v: string) => setMintInputs((p) => p.map((m, j) => j === i ? v : m));

  const handleAnalyze = async () => {
    const mints = mintInputs.map((m) => m.trim()).filter(Boolean);
    if (mints.length < 2) { setError('Enter at least 2 token mint addresses'); return; }
    const invalid = mints.filter((m) => !isValidSolanaAddress(m));
    if (invalid.length > 0) { setError(`Invalid mint: ${truncateAddress(invalid[0], 8)}`); return; }

    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.findTokenHolderOverlap(mints, minOverlap);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const validMints = mintInputs.filter((m) => isValidSolanaAddress(m.trim())).length;
  const allOverlap = result?.overlapping.filter((w) => w.tokenCount === result.inputTokens.length) ?? [];

  return (
    <>
      <Header
        title="Token Holder Overlap"
        description="Find wallets holding multiple tokens from the same team — shared top holders across launches reveal coordinated insiders"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <GitMerge size={16} className="text-accent" />
              Token Mints to Compare
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              {mintInputs.map((m, idx) => {
                const color = TOKEN_COLORS[idx];
                return (
                  <div key={idx} className="flex items-center gap-2">
                    <div className={`w-2.5 h-2.5 rounded-full flex-shrink-0 ${color.bg} border ${color.border}`} />
                    <span className={`text-xs font-bold w-12 flex-shrink-0 ${color.text}`}>Token {idx + 1}</span>
                    <input
                      type="text"
                      placeholder="Token mint address..."
                      value={m}
                      onChange={(e) => updateMint(idx, e.target.value)}
                      className={`flex-1 bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                        m && !isValidSolanaAddress(m.trim()) ? 'border-danger/50' : 'border-border focus:border-primary/50'
                      }`}
                    />
                    {mintInputs.length > 2 && (
                      <button onClick={() => removeMint(idx)} className="p-1.5 text-muted hover:text-danger transition-colors rounded flex-shrink-0">
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                );
              })}
              {mintInputs.length < 5 && (
                <button onClick={addMint} className="flex items-center gap-1.5 text-xs text-primary-light hover:text-primary transition-colors mt-1 ml-10">
                  <Plus size={13} /> Add token
                </button>
              )}
            </div>

            {mintInputs.length > 2 && (
              <div>
                <p className="text-xs text-muted mb-2">Minimum tokens in common to flag wallet</p>
                <div className="flex gap-2">
                  {[2, 3, mintInputs.filter((m) => isValidSolanaAddress(m.trim())).length].filter((v, i, a) => v > 1 && a.indexOf(v) === i).map((v) => (
                    <button
                      key={v}
                      onClick={() => setMinOverlap(v)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                        minOverlap === v
                          ? 'bg-primary/20 border-primary/40 text-primary-light'
                          : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                      }`}
                    >
                      {v === validMints ? `All ${v} tokens` : `${v}+ tokens`}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={validMints < 2}>
                Find Overlapping Holders
              </Button>
              {(result || mintInputs.some((m) => m.trim())) && !loading && (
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
              <p className="text-text-secondary text-sm">Fetching top holders for each token and comparing...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Token legend */}
            <div className="flex flex-wrap gap-2">
              {result.inputTokens.map((t, idx) => {
                const color = TOKEN_COLORS[idx];
                return (
                  <div key={t.mint} className={`flex items-center gap-2 px-3 py-1.5 rounded-lg border ${color.bg} ${color.border}`}>
                    <div className={`w-2 h-2 rounded-full ${color.bg} border ${color.border}`} />
                    <span className={`text-xs font-bold ${color.text}`}>
                      {t.symbol ?? `Token ${idx + 1}`}
                    </span>
                    <span className="text-xs text-muted font-mono">{truncateAddress(t.mint, 4)}</span>
                    <CopyButton text={t.mint} />
                  </div>
                );
              })}
            </div>

            {/* Summary */}
            <div className="grid grid-cols-3 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Tokens analyzed</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.inputTokens.length}</p>
                  <p className="text-xs text-muted mt-0.5">Top 20 holders each</p>
                </CardContent>
              </Card>
              <Card glow={result.overlapping.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Overlapping wallets</p>
                  <p className={`text-2xl font-bold font-mono ${result.overlapping.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.overlapping.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">Holding {minOverlap}+ tokens</p>
                </CardContent>
              </Card>
              <Card glow={allOverlap.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Hold ALL tokens</p>
                  <p className={`text-2xl font-bold font-mono ${allOverlap.length > 0 ? 'text-red-400' : 'text-text-primary'}`}>
                    {allOverlap.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">Highest suspicion</p>
                </CardContent>
              </Card>
            </div>

            {result.overlapping.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No overlapping top holders found</p>
                    <p className="text-xs text-muted mt-0.5">None of the top 20 holders appear across multiple tokens.</p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <div className="flex items-center gap-2">
                    <ShieldAlert size={14} className="text-orange-400" />
                    <CardTitle className="text-sm text-orange-400">
                      {result.overlapping.length} wallet{result.overlapping.length > 1 ? 's' : ''} appear in multiple token holder lists
                    </CardTitle>
                  </div>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2.5 px-4 text-muted font-medium">Wallet</th>
                          <th className="text-center py-2.5 px-3 text-muted font-medium">Overlap</th>
                          {result.inputTokens.map((t, idx) => (
                            <th key={t.mint} className={`text-right py-2.5 px-3 font-medium ${TOKEN_COLORS[idx].text}`}>
                              {t.symbol ?? `T${idx + 1}`}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {result.overlapping.map((w) => {
                          const susp = suspicionLabel(w.tokenCount, result.inputTokens.length);
                          const holdsAll = w.tokenCount === result.inputTokens.length;
                          return (
                            <tr
                              key={w.wallet}
                              className={`border-b border-border/40 hover:bg-surface-2/50 transition-colors ${holdsAll ? 'bg-red-500/5' : ''}`}
                            >
                              <td className="py-3 px-4">
                                <div className="flex items-center gap-1">
                                  <span className="font-mono text-text-primary">{truncateAddress(w.wallet, 6)}</span>
                                  <CopyButton text={w.wallet} />
                                  <a
                                    href={`https://solscan.io/account/${w.wallet}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="p-1 text-muted hover:text-primary transition-colors"
                                  >
                                    <ExternalLink size={10} />
                                  </a>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-center">
                                <span className={`font-semibold ${susp.color}`}>{susp.label}</span>
                              </td>
                              {result.inputTokens.map((t, idx) => {
                                const holding = w.tokens.find((e) => e.tokenMint === t.mint);
                                const color = TOKEN_COLORS[idx];
                                return (
                                  <td key={t.mint} className="py-3 px-3 text-right">
                                    {holding ? (
                                      <div>
                                        <p className={`font-mono font-semibold ${color.text}`}>
                                          {formatPct(holding.percentage)}
                                        </p>
                                        <p className="text-muted mt-0.5">{formatTokenAmount(holding.balance)}</p>
                                      </div>
                                    ) : (
                                      <span className="text-muted">—</span>
                                    )}
                                  </td>
                                );
                              })}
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
