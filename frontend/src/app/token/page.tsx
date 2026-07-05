'use client';

import { useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { walletApi, isValidSolanaAddress, formatDate, formatSol, formatTokenAmount } from '@/lib/api';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { TokenAnalysis } from '@/types';
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from 'recharts';
import { Coins, TrendingUp, TrendingDown, ArrowUpDown, ExternalLink, X } from 'lucide-react';

export default function TokenPage() {
  const [wallet, setWallet] = usePersistedState('token:wallet', '');
  const [tokenAddress, setTokenAddress] = usePersistedState('token:tokenAddress', '');
  const [result, setResult] = usePersistedState<TokenAnalysis | null>('token:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setWallet('');
    setTokenAddress('');
    setResult(null);
    setError('');
  };

  const handleAnalyze = async () => {
    if (!isValidSolanaAddress(wallet)) { setError('Invalid wallet address'); return; }
    if (!isValidSolanaAddress(tokenAddress)) { setError('Invalid token contract address'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.analyzeToken(wallet.trim(), tokenAddress.trim());
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Token analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const chartData = result?.transactions.map((tx, i) => ({
    index: i + 1,
    date: formatDate(tx.timestamp).split(',')[0],
    amount: tx.type === 'BUY' ? tx.amount : -tx.amount,
    sol: tx.solAmount ?? 0,
  })) ?? [];

  const pnlPositive = result ? result.netPnl >= 0 : false;

  return (
    <>
      <Header
        title="Token Analysis"
        description="Analyze a wallet's buy/sell activity for a specific token"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Coins size={16} className="text-warning" />
                Analysis Parameters
              </CardTitle>
              {(wallet || tokenAddress || result) && (
                <Button variant="ghost" size="sm" onClick={handleClear} className="text-muted hover:text-danger">
                  <X size={14} /> Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Wallet Address"
                placeholder="Enter Solana wallet address..."
                value={wallet}
                onChange={(e) => setWallet(e.target.value)}
              />
              <Input
                label="Token Contract Address (Mint)"
                placeholder="Enter token mint address..."
                value={tokenAddress}
                onChange={(e) => setTokenAddress(e.target.value)}
              />
            </div>
            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}
            <Button onClick={handleAnalyze} loading={loading} disabled={!wallet || !tokenAddress}>
              Analyze Token Activity
            </Button>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-warning border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Fetching token transfer history...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {result.transactions.length === 0 ? (
              <Card className="border-warning/20">
                <CardContent className="py-6 text-center">
                  <p className="text-text-secondary">This wallet has no recorded interactions with this token.</p>
                </CardContent>
              </Card>
            ) : (
              <>
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                  <Card>
                    <CardContent>
                      <p className="text-xs text-muted mb-1">Current Balance</p>
                      <p className="text-text-primary font-mono font-semibold">{formatTokenAmount(result.currentBalance)}</p>
                      <p className="text-xs text-muted mt-0.5">{result.tokenSymbol || 'tokens'}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent>
                      <p className="text-xs text-muted mb-1 flex items-center gap-1"><TrendingUp size={10} /> Total Bought</p>
                      <p className="text-accent font-mono font-semibold">{formatTokenAmount(result.totalBought)}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent>
                      <p className="text-xs text-muted mb-1 flex items-center gap-1"><TrendingDown size={10} /> Total Sold</p>
                      <p className="text-danger font-mono font-semibold">{formatTokenAmount(result.totalSold)}</p>
                    </CardContent>
                  </Card>
                  <Card glow={pnlPositive}>
                    <CardContent>
                      <p className="text-xs text-muted mb-1">Net PnL (SOL)</p>
                      <p className={`font-mono font-bold text-lg ${pnlPositive ? 'text-accent' : 'text-danger'}`}>
                        {pnlPositive ? '+' : ''}{formatSol(result.netPnl, 3)}
                      </p>
                    </CardContent>
                  </Card>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <Card>
                    <CardContent>
                      <p className="text-xs text-muted mb-1">SOL Spent (buys)</p>
                      <p className="text-text-primary font-mono">{formatSol(result.solSpent)}</p>
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent>
                      <p className="text-xs text-muted mb-1">SOL Received (sells)</p>
                      <p className="text-text-primary font-mono">{formatSol(result.solReceived)}</p>
                    </CardContent>
                  </Card>
                </div>

                {chartData.length > 1 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm">Token Activity Over Time</CardTitle>
                    </CardHeader>
                    <CardContent>
                      <ResponsiveContainer width="100%" height={200}>
                        <AreaChart data={chartData}>
                          <defs>
                            <linearGradient id="amountGrad" x1="0" y1="0" x2="0" y2="1">
                              <stop offset="5%" stopColor="#9945ff" stopOpacity={0.3} />
                              <stop offset="95%" stopColor="#9945ff" stopOpacity={0} />
                            </linearGradient>
                          </defs>
                          <CartesianGrid stroke="#2a2a3f" strokeDasharray="3 3" />
                          <XAxis dataKey="date" tick={{ fill: '#6b7280', fontSize: 10 }} />
                          <YAxis tick={{ fill: '#6b7280', fontSize: 10 }} />
                          <Tooltip contentStyle={{ background: '#111118', border: '1px solid #2a2a3f', borderRadius: 8, color: '#f0f0f5', fontSize: 12 }} />
                          <Area type="monotone" dataKey="amount" stroke="#9945ff" fill="url(#amountGrad)" strokeWidth={2} />
                        </AreaChart>
                      </ResponsiveContainer>
                    </CardContent>
                  </Card>
                )}

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-sm">
                      <ArrowUpDown size={14} />
                      Transaction History ({result.transactions.length})
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead>
                          <tr className="border-b border-border">
                            <th className="text-left py-2 px-3 text-xs text-muted font-medium">Date</th>
                            <th className="text-left py-2 px-3 text-xs text-muted font-medium">Type</th>
                            <th className="text-right py-2 px-3 text-xs text-muted font-medium">Amount</th>
                            <th className="text-right py-2 px-3 text-xs text-muted font-medium">SOL</th>
                            <th className="text-left py-2 px-3 text-xs text-muted font-medium">Sig</th>
                          </tr>
                        </thead>
                        <tbody>
                          {result.transactions.map((tx) => (
                            <tr key={tx.signature} className="border-b border-border/50 hover:bg-surface-2/50">
                              <td className="py-2 px-3 text-xs text-text-secondary font-mono">{formatDate(tx.timestamp)}</td>
                              <td className="py-2 px-3">
                                <Badge variant={tx.type === 'BUY' ? 'success' : tx.type === 'SELL' ? 'danger' : 'default'}>
                                  {tx.type}
                                </Badge>
                              </td>
                              <td className="py-2 px-3 text-right font-mono text-xs text-text-primary">{formatTokenAmount(tx.amount)}</td>
                              <td className="py-2 px-3 text-right font-mono text-xs">
                                <span className={tx.type === 'BUY' ? 'text-danger' : 'text-accent'}>
                                  {tx.solAmount ? formatSol(tx.solAmount) : '—'}
                                </span>
                              </td>
                              <td className="py-2 px-3">
                                <a href={`https://solscan.io/tx/${tx.signature}`} target="_blank" rel="noopener noreferrer" className="text-muted hover:text-primary transition-colors">
                                  <ExternalLink size={12} />
                                </a>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </CardContent>
                </Card>
              </>
            )}
          </div>
        )}
      </div>
    </>
  );
}
