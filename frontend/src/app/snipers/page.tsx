'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatTokenAmount } from '@/lib/api';
import type { SniperResult, SniperEntry, SnipeTier } from '@/types';
import { Crosshair, Copy, Check, ExternalLink, ShieldCheck, Layers, X } from 'lucide-react';

function CopyButton({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  const handle = useCallback(() => {
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }, [text]);
  return (
    <button onClick={handle} className="p-1 rounded text-muted hover:text-primary transition-colors flex-shrink-0">
      {copied ? <Check size={12} className="text-accent" /> : <Copy size={12} />}
    </button>
  );
}

const TIER_META: Record<SnipeTier, { label: string; color: string; bg: string; border: string }> = {
  ultra:  { label: 'Ultra',  color: 'text-red-400',    bg: 'bg-red-500/15',    border: 'border-red-500/30' },
  fast:   { label: 'Fast',   color: 'text-amber-400',  bg: 'bg-amber-500/15',  border: 'border-amber-500/30' },
  normal: { label: 'Snipe',  color: 'text-blue-400',   bg: 'bg-blue-500/15',   border: 'border-blue-500/30' },
};

function TierBadge({ tier }: { tier: SnipeTier }) {
  const m = TIER_META[tier];
  return (
    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded border ${m.bg} ${m.color} ${m.border} leading-none`}>
      {m.label}
    </span>
  );
}

function StatusBadge({ status }: { status: 'holding' | 'sold' }) {
  return status === 'holding' ? (
    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-accent/10 text-accent border-accent/30 leading-none">
      Holding
    </span>
  ) : (
    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded border bg-surface-2 text-muted border-border leading-none">
      Sold
    </span>
  );
}

function SniperRow({ entry }: { entry: SniperEntry }) {
  const tier = TIER_META[entry.tier];
  return (
    <tr className="border-t border-border hover:bg-surface-2/50 transition-colors">
      <td className="px-4 py-3 text-sm font-mono text-muted">{entry.rank}</td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <span className="font-mono text-xs text-text-primary">{truncateAddress(entry.wallet, 6)}</span>
          <CopyButton text={entry.wallet} />
          <a
            href={`https://solscan.io/account/${entry.wallet}`}
            target="_blank"
            rel="noopener noreferrer"
            className="text-muted hover:text-primary transition-colors"
          >
            <ExternalLink size={11} />
          </a>
        </div>
      </td>
      <td className="px-4 py-3">
        <div className="flex items-center gap-1.5">
          <TierBadge tier={entry.tier} />
          {entry.isBundled && (
            <span title="Bundled" className="text-orange-400">
              <Layers size={12} />
            </span>
          )}
        </div>
      </td>
      <td className="px-4 py-3 text-sm font-mono">
        <span className={`font-bold ${tier.color}`}>+{entry.slotDelta}</span>
        <span className="text-muted text-xs"> slots</span>
      </td>
      <td className="px-4 py-3 text-xs text-muted font-mono">
        {entry.secondsDelta === 0 ? '<1s' : `${entry.secondsDelta}s`}
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {formatTokenAmount(entry.tokenAmount)}
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {entry.solSpent !== undefined ? `${entry.solSpent.toFixed(3)} SOL` : '—'}
      </td>
      <td className="px-4 py-3 text-xs font-mono text-text-secondary">
        {entry.currentBalance > 0 ? formatTokenAmount(entry.currentBalance) : '0'}
      </td>
      <td className="px-4 py-3">
        <StatusBadge status={entry.status} />
      </td>
      <td className="px-4 py-3">
        <a
          href={`https://solscan.io/tx/${entry.signature}`}
          target="_blank"
          rel="noopener noreferrer"
          className="text-muted hover:text-primary transition-colors"
        >
          <ExternalLink size={12} />
        </a>
      </td>
    </tr>
  );
}

export default function SnipersPage() {
  const [tokenMint, setTokenMint]   = usePersistedState('snipers:tokenMint', '');
  const [maxSlotDelta, setMaxSlotDelta] = usePersistedState('snipers:maxSlotDelta', 10);
  const [result, setResult]         = usePersistedState<SniperResult | null>('snipers:result', null);
  const [loading, setLoading]       = useState(false);
  const [error, setError]           = useState('');

  const handleClear = () => {
    setTokenMint('');
    setMaxSlotDelta(10);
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
      const res = await walletApi.detectSnipers(mint, maxSlotDelta, 50);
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
        title="Sniper Detection"
        description="Identify wallets that bought within the first slots after token launch — the fastest insiders"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Crosshair size={16} className="text-accent" />
              Token to Scan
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
              <p className="text-xs text-muted mb-1.5">Max slot window</p>
              <div className="flex gap-2">
                {[5, 10, 20, 50].map((n) => (
                  <button
                    key={n}
                    onClick={() => setMaxSlotDelta(n)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      maxSlotDelta === n
                        ? 'bg-primary/20 border-primary/40 text-primary-light'
                        : 'bg-surface-2 border-border text-muted hover:text-text-primary'
                    }`}
                  >
                    ±{n} slots
                  </button>
                ))}
              </div>
            </div>

            {/* Tier legend */}
            <div className="flex gap-4 text-xs text-muted">
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-red-400 text-[10px] px-1.5 py-0.5 rounded border bg-red-500/15 border-red-500/30">Ultra</span>
                <span>same slot</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-amber-400 text-[10px] px-1.5 py-0.5 rounded border bg-amber-500/15 border-amber-500/30">Fast</span>
                <span>1-2 slots</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="font-bold text-blue-400 text-[10px] px-1.5 py-0.5 rounded border bg-blue-500/15 border-blue-500/30">Snipe</span>
                <span>3+ slots</span>
              </div>
              <div className="flex items-center gap-1.5">
                <Layers size={12} className="text-orange-400" />
                <span>bundled buy</span>
              </div>
            </div>

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!isValid}>
                Detect Snipers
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
              <p className="text-text-secondary text-sm">Scanning first buyers and bundle data...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary */}
            <div className="grid grid-cols-4 gap-4">
              <Card glow={result.snipers.length > 0}>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Snipers found</p>
                  <p className={`text-2xl font-bold font-mono ${result.snipers.length > 0 ? 'text-accent' : 'text-text-primary'}`}>
                    {result.snipers.length}
                  </p>
                  <p className="text-xs text-muted mt-0.5">of {result.totalScanned} scanned</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Ultra snipers</p>
                  <p className={`text-2xl font-bold font-mono ${result.ultraCount > 0 ? 'text-red-400' : 'text-text-primary'}`}>
                    {result.ultraCount}
                  </p>
                  <p className="text-xs text-muted mt-0.5">same slot as launch</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Bundled snipers</p>
                  <p className={`text-2xl font-bold font-mono ${result.bundledSnipers > 0 ? 'text-orange-400' : 'text-text-primary'}`}>
                    {result.bundledSnipers}
                  </p>
                  <p className="text-xs text-muted mt-0.5">coordinated buys</p>
                </CardContent>
              </Card>
              <Card>
                <CardContent>
                  <p className="text-xs text-muted mb-1">Total SOL sniped</p>
                  <p className="text-2xl font-bold font-mono text-text-primary">
                    {result.totalSolSniped.toFixed(2)}
                  </p>
                  <p className="text-xs text-muted mt-0.5">SOL spent by snipers</p>
                </CardContent>
              </Card>
            </div>

            {result.snipers.length === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No snipers detected</p>
                    <p className="text-xs text-muted mt-0.5">
                      No wallets bought within ±{maxSlotDelta} slots of launch among the {result.totalScanned} earliest buyers.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    {result.tokenSymbol
                      ? `${result.tokenSymbol} — Sniper List`
                      : 'Sniper List'}
                    <span className="text-muted font-normal ml-2">
                      launch slot {result.launchSlot.toLocaleString()}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="text-left text-xs text-muted border-b border-border">
                          <th className="px-4 py-3 font-medium">#</th>
                          <th className="px-4 py-3 font-medium">Wallet</th>
                          <th className="px-4 py-3 font-medium">Tier</th>
                          <th className="px-4 py-3 font-medium">Slot Δ</th>
                          <th className="px-4 py-3 font-medium">Time Δ</th>
                          <th className="px-4 py-3 font-medium">Tokens bought</th>
                          <th className="px-4 py-3 font-medium">SOL spent</th>
                          <th className="px-4 py-3 font-medium">Balance now</th>
                          <th className="px-4 py-3 font-medium">Status</th>
                          <th className="px-4 py-3 font-medium">Tx</th>
                        </tr>
                      </thead>
                      <tbody>
                        {result.snipers.map((entry) => (
                          <SniperRow key={entry.wallet} entry={entry} />
                        ))}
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
