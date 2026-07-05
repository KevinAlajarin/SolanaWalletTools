'use client';

import { useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { WalletGraph } from '@/components/graph/WalletGraph';
import { walletApi, isValidSolanaAddress, truncateAddress, formatDate, formatSol } from '@/lib/api';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { WalletRelationResult } from '@/types';
import { ArrowLeftRight, Clock, TrendingUp, Hash, ExternalLink, X } from 'lucide-react';

export default function ComparePage() {
  const [walletA, setWalletA] = usePersistedState('compare:walletA', '');
  const [walletB, setWalletB] = usePersistedState('compare:walletB', '');
  const [result, setResult] = usePersistedState<WalletRelationResult | null>('compare:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setWalletA('');
    setWalletB('');
    setResult(null);
    setError('');
  };

  const validate = () => {
    if (!isValidSolanaAddress(walletA)) return 'Wallet A is not a valid Solana address';
    if (!isValidSolanaAddress(walletB)) return 'Wallet B is not a valid Solana address';
    if (walletA === walletB) return 'Wallet addresses must be different';
    return '';
  };

  const handleAnalyze = async () => {
    const err = validate();
    if (err) { setError(err); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.compareWallets(walletA.trim(), walletB.trim());
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <Header
        title="Compare Wallets"
        description="Find direct transactions between two Solana wallets"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <ArrowLeftRight size={16} className="text-primary" />
                Wallet Addresses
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
                label="Wallet A"
                placeholder="Enter Solana address..."
                value={walletA}
                onChange={(e) => setWalletA(e.target.value)}
                error={walletA && !isValidSolanaAddress(walletA) ? 'Invalid address' : undefined}
              />
              <Input
                label="Wallet B"
                placeholder="Enter Solana address..."
                value={walletB}
                onChange={(e) => setWalletB(e.target.value)}
                error={walletB && !isValidSolanaAddress(walletB) ? 'Invalid address' : undefined}
              />
            </div>
            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}
            <Button
              onClick={handleAnalyze}
              loading={loading}
              disabled={!walletA || !walletB}
              size="md"
            >
              Analyze Relationship
            </Button>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Fetching transaction history from Helius...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Connection</p>
                  <Badge variant={result.directConnection ? 'success' : 'danger'}>
                    {result.directConnection ? 'Direct' : 'None found'}
                  </Badge>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><Hash size={10} /> Transactions</p>
                  <p className="text-text-primary font-mono font-semibold">{result.totalTransactions}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><TrendingUp size={10} /> Volume</p>
                  <p className="text-text-primary font-mono font-semibold">{formatSol(result.totalVolumeSol)}</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1 flex items-center gap-1"><Clock size={10} /> First Interaction</p>
                  <p className="text-text-primary text-xs font-mono">{formatDate(result.firstInteraction)}</p>
                </CardContent>
              </Card>
            </div>

            <Card className="h-80">
              <CardHeader>
                <CardTitle className="text-sm">Connection Graph</CardTitle>
              </CardHeader>
              <CardContent className="h-56">
                <WalletGraph relation={result} walletA={walletA} walletB={walletB} />
              </CardContent>
            </Card>

            {result.transactions.length > 0 && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">Transaction History</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="overflow-x-auto">
                    <table className="w-full text-sm">
                      <thead>
                        <tr className="border-b border-border">
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">Date</th>
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">From</th>
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">To</th>
                          <th className="text-right py-2 px-3 text-xs text-muted font-medium">Amount</th>
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">Type</th>
                          <th className="text-left py-2 px-3 text-xs text-muted font-medium">Sig</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.transactions.map((tx) => (
                          <tr key={tx.signature} className="border-b border-border/50 hover:bg-surface-2/50 transition-colors">
                            <td className="py-2 px-3 text-xs text-text-secondary font-mono">{formatDate(tx.timestamp)}</td>
                            <td className="py-2 px-3">
                              <span className={`text-xs font-mono ${tx.sender === walletA ? 'text-primary-light' : 'text-text-secondary'}`}>
                                {truncateAddress(tx.sender)}
                              </span>
                            </td>
                            <td className="py-2 px-3">
                              <span className={`text-xs font-mono ${tx.receiver === walletB ? 'text-accent' : 'text-text-secondary'}`}>
                                {truncateAddress(tx.receiver)}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right">
                              {tx.tokenAmount
                                ? <span className="text-xs font-mono text-text-primary">{tx.tokenAmount.toLocaleString()} {tx.tokenSymbol || 'tokens'}</span>
                                : <span className="text-xs font-mono text-text-primary">{formatSol(tx.amount)}</span>
                              }
                            </td>
                            <td className="py-2 px-3">
                              <Badge variant={tx.txType === 'SOL_TRANSFER' ? 'primary' : 'default'}>
                                {tx.txType.replace('_', ' ')}
                              </Badge>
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
            )}

            {!result.directConnection && (
              <Card className="border-warning/20">
                <CardContent className="flex items-start gap-3 py-4">
                  <div className="text-warning mt-0.5">⚠</div>
                  <div>
                    <p className="text-text-primary text-sm font-medium">No direct transactions found</p>
                    <p className="text-text-secondary text-xs mt-1">
                      These wallets haven't transacted directly. Try{' '}
                      <a href="/paths" className="text-primary hover:underline">Path Finder</a>{' '}
                      to detect indirect connections.
                    </p>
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
