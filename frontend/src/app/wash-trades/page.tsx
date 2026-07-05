'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { WashTradeResult, WashCycle, WashPair } from '@/types';
import { RefreshCw, Copy, Check, ExternalLink, ShieldCheck, AlertTriangle, X } from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handle = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handle} className="p-0.5 rounded text-muted hover:text-primary transition-colors">
      {copied ? <Check size={11} className="text-accent" /> : <Copy size={11} />}
    </button>
  );
}

function WalletChip({ address }: { address: string }) {
  return (
    <div className="flex items-center gap-1 bg-surface-2 border border-border rounded px-1.5 py-0.5">
      <span className="font-mono text-[10px] text-text-secondary">{truncateAddress(address, 5)}</span>
      <CopyButton text={address} />
      <a
        href={`https://solscan.io/account/${address}`}
        target="_blank"
        rel="noopener noreferrer"
        className="text-muted hover:text-primary transition-colors"
      >
        <ExternalLink size={9} />
      </a>
    </div>
  );
}

function TxLink({ sig, label }: { sig: string; label: string }) {
  return (
    <a
      href={`https://solscan.io/tx/${sig}`}
      target="_blank"
      rel="noopener noreferrer"
      className="flex items-center gap-1 text-[10px] font-mono text-muted hover:text-primary transition-colors"
    >
      {label}
      <ExternalLink size={9} />
    </a>
  );
}

function CycleRow({ cycle }: { cycle: WashCycle }) {
  const risk = cycle.slotDelta === 0 ? 'text-red-400' : cycle.slotDelta <= 20 ? 'text-amber-400' : 'text-blue-400';
  return (
    <tr className="border-t border-border hover:bg-surface-2/40 transition-colors">
      <td className="px-4 py-3">
        <WalletChip address={cycle.wallet} />
      </td>
      <td className="px-4 py-3 text-xs font-mono">
        <span className={`font-bold ${risk}`}>{cycle.slotDelta}</span>
        <span className="text-muted"> slots</span>
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {formatTokenAmount(cycle.tokenAmount)}
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {cycle.solRoundTrip.toFixed(3)} SOL
      </td>
      <td className="px-4 py-3 text-xs font-mono">
        <span className={cycle.netSolLoss >= 0 ? 'text-danger' : 'text-accent'}>
          {cycle.netSolLoss >= 0 ? '-' : '+'}{Math.abs(cycle.netSolLoss).toFixed(3)} SOL
        </span>
      </td>
      <td className="px-4 py-3">
        <div className="flex flex-col gap-0.5">
          <TxLink sig={cycle.buySignature}  label="Buy tx" />
          <TxLink sig={cycle.sellSignature} label="Sell tx" />
        </div>
      </td>
    </tr>
  );
}

function PairRow({ pair, index }: { pair: WashPair; index: number }) {
  return (
    <tr className="border-t border-border hover:bg-surface-2/40 transition-colors">
      <td className="px-4 py-3 text-sm font-mono text-muted">{index + 1}</td>
      <td className="px-4 py-3">
        <WalletChip address={pair.walletA} />
      </td>
      <td className="px-4 py-3">
        <WalletChip address={pair.walletB} />
      </td>
      <td className="px-4 py-3">
        <span className={`text-sm font-bold font-mono ${pair.interactions >= 5 ? 'text-red-400' : 'text-amber-400'}`}>
          {pair.interactions}
        </span>
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {formatTokenAmount(pair.totalTokenCirculated)}
      </td>
    </tr>
  );
}

export default function WashTradesPage() {
  const [tokenMint, setTokenMint]       = usePersistedState('wash-trades:tokenMint', '');
  const [maxCycleSlots, setMaxCycleSlots] = usePersistedState('wash-trades:maxCycleSlots', 200);
  const [result, setResult]             = usePersistedState<WashTradeResult | null>('wash-trades:result', null);
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState('');

  const handleClear = () => {
    setTokenMint('');
    setMaxCycleSlots(200);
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
      const res = await walletApi.detectWashTrades(mint, 200, maxCycleSlots);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const isValid = isValidSolanaAddress(tokenMint.trim());

  return (
    <>
      <Header
        title="Wash Trade Detector"
        description="Detect wallets artificially inflating volume by cycling the same token back and forth"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <RefreshCw size={16} className="text-accent" />
              Token to Analyze
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <input
              type="text"
              placeholder="Token mint address..."
              value={tokenMint}
              onChange={(e) => setTokenMint(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && isValid && handleAnalyze()}
              className={`w-full bg-surface-2 border rounded-lg px-3 py-2 text-sm font-mono text-text-primary placeholder-muted focus:outline-none transition-colors ${
                tokenMint && !isValid ? 'border-danger/50' : 'border-border focus:border-primary/50'
              }`}
            />

            <div>
              <p className="text-xs text-muted mb-1.5">Max slot window for cycle detection</p>
              <div className="flex gap-2">
                {[50, 100, 200, 500].map((n) => (
                  <button
                    key={n}
                    onClick={() => setMaxCycleSlots(n)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      maxCycleSlots === n
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    ±{n} slots
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-muted mt-1">~{(maxCycleSlots * 0.4).toFixed(0)} seconds at 400ms/slot</p>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!isValid}>
                Detect Wash Trades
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
              <p className="text-text-secondary text-sm">Scanning buy and sell events for circular patterns...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-4 gap-4">
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Txs scanned</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.totalTransactions}</p>
                  <p className="text-xs text-muted mt-0.5">buy + sell events</p>
                </CardContent>
              </Card>
              <Card glow={result.suspiciousCycles.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Suspicious cycles</p>
                  <p className={`text-2xl font-bold font-mono ${result.suspiciousCycles.length > 0 ? 'text-amber-400' : 'text-text-primary'}`}>
                    {result.suspiciousCycles.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">rapid buy-then-sell</p>
                </CardContent>
              </Card>
              <Card glow={result.suspiciousPairs.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Suspicious pairs</p>
                  <p className={`text-2xl font-bold font-mono ${result.suspiciousPairs.length > 0 ? 'text-red-400' : 'text-text-primary'}`}>
                    {result.suspiciousPairs.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">cross-wallet cycling</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Affected wallets</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">{result.affectedWallets}</p>
                  <p className="text-xs text-muted mt-0.5">
                    vol: {formatTokenAmount(result.totalWashVolume)} tkn
                  </p>
                </CardContent>
              </Card>
            </div>

            {result.suspiciousCycles.length === 0 && result.suspiciousPairs.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No wash trading detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      None of the {result.totalTransactions} scanned events show suspicious buy-sell cycling within ±{maxCycleSlots} slots.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <>
                {/* Suspicious Cycles */}
                {result.suspiciousCycles.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2">
                        <AlertTriangle size={14} className="text-amber-400" />
                        Suspicious Cycles
                        <span className="text-muted font-normal">— same wallet bought and sold within window</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left text-xs text-muted border-b border-border">
                              <th className="px-4 py-3 font-medium">Wallet</th>
                              <th className="px-4 py-3 font-medium">Slot Δ</th>
                              <th className="px-4 py-3 font-medium">Tokens cycled</th>
                              <th className="px-4 py-3 font-medium">SOL round-trip</th>
                              <th className="px-4 py-3 font-medium">Net P/L</th>
                              <th className="px-4 py-3 font-medium">Transactions</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.suspiciousCycles.map((cycle, i) => (
                              <CycleRow key={`${cycle.wallet}-${cycle.buySlot}-${cycle.sellSlot}-${i}`} cycle={cycle} />
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </CardContent>
                  </Card>
                )}

                {/* Suspicious Pairs */}
                {result.suspiciousPairs.length > 0 && (
                  <Card>
                    <CardHeader>
                      <CardTitle className="text-sm flex items-center gap-2">
                        <AlertTriangle size={14} className="text-red-400" />
                        Suspicious Pairs
                        <span className="text-muted font-normal">— two wallets trading in opposite directions</span>
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="overflow-x-auto">
                        <table className="w-full">
                          <thead>
                            <tr className="text-left text-xs text-muted border-b border-border">
                              <th className="px-4 py-3 font-medium">#</th>
                              <th className="px-4 py-3 font-medium">Wallet A</th>
                              <th className="px-4 py-3 font-medium">Wallet B</th>
                              <th className="px-4 py-3 font-medium">Interactions</th>
                              <th className="px-4 py-3 font-medium">Tokens circulated</th>
                            </tr>
                          </thead>
                          <tbody>
                            {result.suspiciousPairs.map((pair, i) => (
                              <PairRow key={`${pair.walletA}:${pair.walletB}`} pair={pair} index={i} />
                            ))}
                          </tbody>
                        </table>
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
