'use client';

import { useState, useCallback, useMemo } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { WalletPortfolio } from '@/types';
import { Wallet, Copy, Check, ExternalLink, Search, RefreshCw, X } from 'lucide-react';

function CopyButton({ text, className = '' }: { text: string; className?: string }) {
  const [copied, setCopied] = useState(false);
  const handleCopy = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handleCopy} className={`p-1 rounded transition-colors text-muted hover:text-primary ${className}`}>
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

function formatUsd(value: number): string {
  if (value === 0) return '$0.00';
  if (value < 0.01) return '<$0.01';
  if (value >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (value >= 1_000) return `$${(value / 1_000).toFixed(2)}K`;
  return `$${value.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function formatPrice(price: number): string {
  if (price === 0) return '—';
  if (price < 0.000001) return `$${price.toExponential(2)}`;
  if (price < 0.01) return `$${price.toFixed(6)}`;
  if (price < 1) return `$${price.toFixed(4)}`;
  return `$${price.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export default function BalancePage() {
  const [address, setAddress] = usePersistedState('balance:address', '');
  const [result, setResult] = usePersistedState<WalletPortfolio | null>('balance:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');

  const handleClear = () => {
    setAddress('');
    setResult(null);
    setError('');
    setFilter('');
  };

  const handleFetch = async (force = false) => {
    if (!isValidSolanaAddress(address)) { setError('Invalid Solana address'); return; }
    setError('');
    setLoading(true);
    if (force) setResult(null);
    try {
      const res = await walletApi.getBalance(address.trim());
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Failed to fetch balance');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

  const usdcToken = useMemo(() => result?.tokens.find((t) => t.mint === USDC_MINT) ?? null, [result]);
  const nonUsdcTokens = useMemo(() => result?.tokens.filter((t) => t.mint !== USDC_MINT) ?? [], [result]);

  const filteredTokens = useMemo(() => {
    const q = filter.toLowerCase();
    if (!q) return nonUsdcTokens;
    return nonUsdcTokens.filter(
      (t) =>
        t.symbol?.toLowerCase().includes(q) ||
        t.name?.toLowerCase().includes(q) ||
        t.mint.toLowerCase().includes(q)
    );
  }, [nonUsdcTokens, filter]);

  const tokensWithValue = useMemo(() => filteredTokens.filter((t) => (t.usdValue ?? 0) > 0), [filteredTokens]);
  const tokensNoValue = useMemo(() => filteredTokens.filter((t) => !((t.usdValue ?? 0) > 0)), [filteredTokens]);

  return (
    <>
      <Header
        title="Wallet Balance"
        description="View the complete token portfolio and USD value of any Solana wallet"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Wallet size={16} className="text-accent" />
                Portfolio Lookup
              </CardTitle>
              {(address || result) && (
                <Button variant="ghost" size="sm" onClick={handleClear} className="text-muted hover:text-danger">
                  <X size={14} /> Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <Input
              label="Wallet Address"
              placeholder="Enter Solana wallet address..."
              value={address}
              onChange={(e) => setAddress(e.target.value)}
            />
            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}
            <div className="flex gap-2">
              <Button onClick={() => handleFetch(false)} loading={loading} disabled={!address}>
                Fetch Portfolio
              </Button>
              {result && (
                <Button variant="ghost" onClick={() => handleFetch(true)} disabled={loading}>
                  <RefreshCw size={14} /> Refresh
                </Button>
              )}
            </div>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-accent border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Fetching balances and prices...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Total value + SOL + USDC */}
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card className="col-span-2 md:col-span-2" glow>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Total Portfolio Value</p>
                  <p className="text-3xl font-bold font-mono text-accent">{formatUsd(result.totalUsdValue)}</p>
                  <p className="text-xs text-muted mt-1 font-mono">{truncateAddress(result.address, 6)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">SOL Balance</p>
                  <p className="text-text-primary font-mono font-semibold">{result.solBalance.toFixed(4)} SOL</p>
                  <p className="text-xs text-muted mt-0.5">
                    {result.solUsdPrice > 0
                      ? <>{formatUsd(result.solUsdValue)} · {formatPrice(result.solUsdPrice)}</>
                      : 'Price unavailable'}
                  </p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">USDC Balance</p>
                  {usdcToken ? (
                    <>
                      <p className="text-text-primary font-mono font-semibold">
                        {usdcToken.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} USDC
                      </p>
                      <p className="text-xs text-muted mt-0.5">{formatUsd(usdcToken.usdValue ?? usdcToken.amount)}</p>
                    </>
                  ) : (
                    <p className="text-text-secondary font-mono font-semibold">0.00 USDC</p>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Token list */}
            <Card>
              <CardHeader>
                <div className="flex items-center justify-between gap-3">
                  <CardTitle className="text-sm">Token Holdings ({nonUsdcTokens.length})</CardTitle>
                  {nonUsdcTokens.length > 5 && (
                    <div className="relative w-48">
                      <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-muted" />
                      <input
                        type="text"
                        placeholder="Filter tokens..."
                        value={filter}
                        onChange={(e) => setFilter(e.target.value)}
                        className="w-full bg-surface-2 border border-border rounded-lg pl-7 pr-3 py-1.5 text-xs text-text-primary placeholder-muted focus:outline-none focus:border-primary/50"
                      />
                    </div>
                  )}
                </div>
              </CardHeader>
              <CardContent className="p-0">
                {filteredTokens.length === 0 ? (
                  <p className="text-muted text-sm text-center py-6">No tokens match your filter.</p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 px-4 text-xs text-muted font-medium">Token</th>
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">Contract Address</th>
                          <th className="text-right py-2 px-3 text-xs text-muted font-medium">Amount</th>
                          <th className="text-right py-2 px-3 text-xs text-muted font-medium">Price</th>
                          <th className="text-right py-2 px-4 text-xs text-muted font-medium">Value</th>
                        </tr>
                      </thead>
                      <tbody>
                        {/* Tokens with USD value */}
                        {tokensWithValue.map((token) => (
                          <tr key={token.mint} className="border-b border-border/50 hover:bg-surface-2/50 transition-colors">
                            <td className="py-2.5 px-4">
                              <div className="flex items-center gap-2.5">
                                <div className="w-7 h-7 rounded-full bg-primary/10 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                  {token.logoUri ? (
                                    <img src={token.logoUri} alt={token.symbol || ''} className="w-7 h-7 rounded-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextSibling as HTMLElement).style.display = 'flex'; }} />
                                  ) : null}
                                  <span className="text-xs font-bold text-primary-light" style={{ display: token.logoUri ? 'none' : 'flex' }}>
                                    {(token.symbol || token.name || '?')[0].toUpperCase()}
                                  </span>
                                </div>
                                <div>
                                  <p className="text-xs font-semibold text-text-primary">{token.symbol || 'Unknown'}</p>
                                  {token.name && token.name !== token.symbol && (
                                    <p className="text-xs text-muted">{token.name}</p>
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1">
                                <span className="text-xs font-mono text-muted">{truncateAddress(token.mint, 6)}</span>
                                <CopyButton text={token.mint} />
                                <a
                                  href={`https://solscan.io/token/${token.mint}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="p-1 text-muted hover:text-primary transition-colors"
                                >
                                  <ExternalLink size={11} />
                                </a>
                              </div>
                            </td>
                            <td className="py-2.5 px-3 text-right text-xs font-mono text-text-primary">
                              {formatTokenAmount(token.amount)}
                            </td>
                            <td className="py-2.5 px-3 text-right text-xs font-mono text-text-secondary">
                              {formatPrice(token.usdPrice ?? 0)}
                            </td>
                            <td className="py-2.5 px-4 text-right text-xs font-mono font-semibold text-text-primary">
                              {formatUsd(token.usdValue ?? 0)}
                            </td>
                          </tr>
                        ))}

                        {/* Tokens without price data */}
                        {tokensNoValue.length > 0 && (
                          <>
                            {tokensWithValue.length > 0 && (
                              <tr>
                                <td colSpan={5} className="py-1.5 px-4 bg-surface-2/30">
                                  <p className="text-xs text-muted">No price data available</p>
                                </td>
                              </tr>
                            )}
                            {tokensNoValue.map((token) => (
                              <tr key={token.mint} className="border-b border-border/30 hover:bg-surface-2/30 transition-colors opacity-60">
                                <td className="py-2 px-4">
                                  <div className="flex items-center gap-2.5">
                                    <div className="w-7 h-7 rounded-full bg-surface-3 flex items-center justify-center flex-shrink-0 overflow-hidden">
                                      {token.logoUri ? (
                                        <img src={token.logoUri} alt={token.symbol || ''} className="w-7 h-7 rounded-full object-cover" onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none'; (e.currentTarget.nextSibling as HTMLElement).style.display = 'flex'; }} />
                                      ) : null}
                                      <span className="text-xs font-bold text-muted" style={{ display: token.logoUri ? 'none' : 'flex' }}>
                                        {(token.symbol || token.name || '?')[0].toUpperCase()}
                                      </span>
                                    </div>
                                    <div>
                                      <p className="text-xs font-semibold text-text-secondary">{token.symbol || 'Unknown'}</p>
                                      {token.name && token.name !== token.symbol && (
                                        <p className="text-xs text-muted">{token.name}</p>
                                      )}
                                    </div>
                                  </div>
                                </td>
                                <td className="py-2 px-3">
                                  <div className="flex items-center gap-1">
                                    <span className="text-xs font-mono text-muted">{truncateAddress(token.mint, 6)}</span>
                                    <CopyButton text={token.mint} />
                                    <a
                                      href={`https://solscan.io/token/${token.mint}`}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="p-1 text-muted hover:text-primary transition-colors"
                                    >
                                      <ExternalLink size={11} />
                                    </a>
                                  </div>
                                </td>
                                <td className="py-2 px-3 text-right text-xs font-mono text-text-secondary">
                                  {formatTokenAmount(token.amount)}
                                </td>
                                <td className="py-2 px-3 text-right text-xs text-muted">—</td>
                                <td className="py-2 px-4 text-right text-xs text-muted">—</td>
                              </tr>
                            ))}
                          </>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </CardContent>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
