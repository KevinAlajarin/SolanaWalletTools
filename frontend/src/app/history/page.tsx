'use client';

import { useState } from 'react';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { Badge } from '@/components/ui/Badge';
import { walletApi, isValidSolanaAddress, truncateAddress, formatDate, formatSol } from '@/lib/api';
import { usePersistedState } from '@/hooks/usePersistedState';
import type { WalletHistoryResponse } from '@/types';
import { Activity, ExternalLink, X } from 'lucide-react';

export default function HistoryPage() {
  const [address, setAddress] = usePersistedState('history:address', '');
  const [limit, setLimit] = usePersistedState('history:limit', 50);
  const [result, setResult] = usePersistedState<WalletHistoryResponse | null>('history:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleClear = () => {
    setAddress('');
    setLimit(50);
    setResult(null);
    setError('');
  };

  const handleFetch = async () => {
    if (!isValidSolanaAddress(address)) { setError('Invalid Solana address'); return; }
    setError('');
    setLoading(true);
    setResult(null);
    try {
      const res = await walletApi.getHistory(address.trim(), limit);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Failed to fetch history');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const typeColors: Record<string, 'primary' | 'success' | 'warning' | 'danger' | 'default'> = {
    SOL_TRANSFER: 'primary',
    TOKEN_TRANSFER: 'default',
    SWAP: 'warning',
    NFT_MINT: 'success',
    NFT_SALE: 'success',
    UNKNOWN: 'default',
  };

  return (
    <>
      <Header
        title="Wallet History"
        description="Fetch and browse the complete transaction history of any Solana wallet"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="flex items-center gap-2">
                <Activity size={16} className="text-primary-light" />
                Wallet Lookup
              </CardTitle>
              {(address || result) && (
                <Button variant="ghost" size="sm" onClick={handleClear} className="text-muted hover:text-danger">
                  <X size={14} /> Clear
                </Button>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex gap-3 items-end">
              <div className="flex-1">
                <Input
                  label="Wallet Address"
                  placeholder="Enter Solana wallet address..."
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>
              <div className="w-32">
                <Input
                  label="Limit"
                  type="number"
                  min={10}
                  max={100}
                  value={limit}
                  onChange={(e) => setLimit(parseInt(e.target.value) || 50)}
                />
              </div>
            </div>
            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}
            <Button onClick={handleFetch} loading={loading} disabled={!address}>
              Fetch History
            </Button>
          </CardContent>
        </Card>

        {loading && (
          <Card>
            <CardContent className="flex items-center gap-3 py-6">
              <div className="w-5 h-5 border-2 border-primary-light border-t-transparent rounded-full animate-spin" />
              <p className="text-text-secondary text-sm">Loading transaction history...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <Card className="animate-fade-in">
            <CardHeader>
              <div className="flex items-center justify-between">
                <CardTitle className="text-sm">
                  {result.count} transactions for{' '}
                  <span className="font-mono text-primary-light">{truncateAddress(result.address, 6)}</span>
                </CardTitle>
                <a
                  href={`https://solscan.io/account/${result.address}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs text-muted hover:text-primary transition-colors"
                >
                  View on Solscan <ExternalLink size={10} />
                </a>
              </div>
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
                      <th className="text-right py-2 px-3 text-xs text-muted font-medium">Fee</th>
                      <th className="text-left py-2 px-3 text-xs text-muted font-medium">Sig</th>
                    </tr>
                  </thead>
                  <tbody>
                    {result.transactions.map((tx) => (
                      <tr key={tx.signature} className="border-b border-border/50 hover:bg-surface-2/50 transition-colors">
                        <td className="py-2 px-3 text-xs text-text-secondary font-mono whitespace-nowrap">{formatDate(tx.timestamp)}</td>
                        <td className="py-2 px-3">
                          <span className={`text-xs font-mono ${tx.sender === address ? 'text-danger' : 'text-text-secondary'}`}>
                            {truncateAddress(tx.sender)}
                          </span>
                        </td>
                        <td className="py-2 px-3">
                          <span className={`text-xs font-mono ${tx.receiver === address ? 'text-accent' : 'text-text-secondary'}`}>
                            {truncateAddress(tx.receiver)}
                          </span>
                        </td>
                        <td className="py-2 px-3 text-right">
                          {tx.tokenAmount
                            ? <span className="text-xs font-mono text-text-primary">{tx.tokenAmount.toLocaleString()} {tx.tokenSymbol || '?'}</span>
                            : <span className="text-xs font-mono text-text-primary">{formatSol(tx.amount)}</span>
                          }
                        </td>
                        <td className="py-2 px-3">
                          <Badge variant={typeColors[tx.txType] ?? 'default'}>{tx.txType.replace('_', ' ')}</Badge>
                        </td>
                        <td className="py-2 px-3 text-right text-xs font-mono text-muted">{formatSol(tx.fee, 5)}</td>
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
      </div>
    </>
  );
}
