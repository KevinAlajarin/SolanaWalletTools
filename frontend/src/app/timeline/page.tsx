'use client';

import { useState, useCallback } from 'react';
import { usePersistedState } from '@/hooks/usePersistedState';
import { Header } from '@/components/layout/Header';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { walletApi, isValidSolanaAddress, truncateAddress, formatDate } from '@/lib/api';
import type { TokenTimelineResult, TimelineEvent } from '@/types';
import {
  CalendarClock,
  Rocket,
  TrendingUp,
  TrendingDown,
  Layers,
  Clock,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  X,
} from 'lucide-react';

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

const EVENT_META: Record<string, {
  icon: React.ElementType;
  color: string;
  bg: string;
  border: string;
  dot: string;
}> = {
  launch: {
    icon: Rocket,
    color: 'text-primary-light',
    bg: 'bg-primary/10',
    border: 'border-primary/30',
    dot: '#9945ff',
  },
  'first-buy': {
    icon: TrendingUp,
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/30',
    dot: '#3b82f6',
  },
  bundle: {
    icon: Layers,
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/30',
    dot: '#f59e0b',
  },
  dump: {
    icon: TrendingDown,
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/30',
    dot: '#ef4444',
  },
};

const SEVERITY_RING: Record<string, string> = {
  info: 'ring-primary/30',
  warning: 'ring-amber-500/40',
  danger: 'ring-red-500/50',
};

function TimelineCard({ event, isLast }: { event: TimelineEvent; isLast: boolean }) {
  const meta = EVENT_META[event.type] ?? EVENT_META['first-buy'];
  const Icon = meta.icon;
  const ring = SEVERITY_RING[event.severity] ?? '';

  return (
    <div className="flex gap-4">
      {/* Time column */}
      <div className="flex flex-col items-center w-20 flex-shrink-0">
        <div className={`w-8 h-8 rounded-full ${meta.bg} border ${meta.border} flex items-center justify-center ring-2 ${ring}`}>
          <Icon size={14} className={meta.color} />
        </div>
        {!isLast && <div className="w-px flex-1 bg-border mt-1" />}
      </div>

      {/* Content */}
      <div className={`flex-1 pb-6 ${isLast ? '' : ''}`}>
        <div className="flex items-start justify-between gap-2 mb-1">
          <p className={`text-sm font-semibold ${meta.color}`}>{event.label}</p>
          {event.minutesFromLaunch !== undefined && event.type !== 'launch' && (
            <span className="text-[10px] text-muted flex items-center gap-1 flex-shrink-0">
              <Clock size={10} />
              {event.minutesFromLaunch === 0 ? 'at launch' : `+${event.minutesFromLaunch}m`}
            </span>
          )}
        </div>

        <p className="text-xs text-muted mb-2">{formatDate(event.timestamp)}</p>

        <div className="flex flex-wrap gap-3 text-xs text-muted">
          {event.tokenAmount !== undefined && event.tokenAmount > 0 && (
            <span>
              Tokens: <span className="text-text-secondary font-mono">
                {event.tokenAmount >= 1_000_000
                  ? `${(event.tokenAmount / 1_000_000).toFixed(2)}M`
                  : event.tokenAmount >= 1_000
                  ? `${(event.tokenAmount / 1_000).toFixed(2)}K`
                  : event.tokenAmount.toLocaleString()}
              </span>
            </span>
          )}
          {event.amountSol !== undefined && event.amountSol > 0 && (
            <span>
              SOL: <span className="text-text-secondary font-mono">{event.amountSol.toFixed(3)}</span>
            </span>
          )}
          {event.wallets.length > 0 && (
            <span>{event.wallets.length} wallet{event.wallets.length !== 1 ? 's' : ''}</span>
          )}
        </div>

        {event.wallets.length > 0 && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {event.wallets.slice(0, 6).map((addr) => (
              <div key={addr} className={`flex items-center gap-1 ${meta.bg} border ${meta.border} rounded px-1.5 py-0.5`}>
                <span className={`font-mono text-[10px] ${meta.color}`}>{truncateAddress(addr, 4)}</span>
                <CopyButton text={addr} />
                <a
                  href={`https://solscan.io/account/${addr}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`${meta.color} opacity-70 hover:opacity-100 transition-opacity`}
                >
                  <ExternalLink size={9} />
                </a>
              </div>
            ))}
            {event.wallets.length > 6 && (
              <span className="text-[10px] text-muted px-1.5 py-0.5">+{event.wallets.length - 6} more</span>
            )}
          </div>
        )}

        {event.signature && (
          <div className="mt-1.5 flex items-center gap-1">
            <span className="text-[10px] text-muted font-mono">{truncateAddress(event.signature, 6)}</span>
            <CopyButton text={event.signature} />
            <a
              href={`https://solscan.io/tx/${event.signature}`}
              target="_blank"
              rel="noopener noreferrer"
              className="text-muted hover:text-primary transition-colors"
            >
              <ExternalLink size={9} />
            </a>
          </div>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, color }: { label: string; value: string; sub: string; color?: string }) {
  return (
    <Card>
      <CardContent>
        <p className="text-xs text-muted mb-1">{label}</p>
        <p className={`text-2xl font-bold font-mono ${color ?? 'text-text-primary'}`}>{value}</p>
        <p className="text-xs text-muted mt-0.5">{sub}</p>
      </CardContent>
    </Card>
  );
}

export default function TimelinePage() {
  const [tokenMint, setTokenMint] = usePersistedState('timeline:tokenMint', '');
  const [result, setResult] = usePersistedState<TokenTimelineResult | null>('timeline:result', null);
  const [loading, setLoading] = useState(false);
  const [error, setError]   = useState('');

  const handleClear = () => {
    setTokenMint('');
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
      const res = await walletApi.getTokenTimeline(mint);
      if (res.success && res.data) setResult(res.data);
      else setError(res.error || 'Analysis failed');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Unknown error');
    } finally {
      setLoading(false);
    }
  };

  const isValid = isValidSolanaAddress(tokenMint.trim());

  const bundleCount = result?.events.filter((e) => e.type === 'bundle').length ?? 0;
  const dumpCount   = result?.events.filter((e) => e.type === 'dump').length ?? 0;
  const buyCount    = result?.events.filter((e) => e.type === 'first-buy').length ?? 0;

  return (
    <>
      <Header
        title="Token Launch Timeline"
        description="Reconstruct the chronological story of a token launch — creation, early buys, bundles, and first dumps"
      />

      <div className="flex-1 p-6 space-y-6 animate-fade-in">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarClock size={16} className="text-accent" />
              Token to Reconstruct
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

            {error && (
              <div className="bg-danger/10 border border-danger/20 text-danger text-sm rounded-lg px-4 py-2">
                {error}
              </div>
            )}

            <div className="flex gap-2">
              <Button onClick={handleAnalyze} loading={loading} disabled={!isValid}>
                Build Timeline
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
              <p className="text-text-secondary text-sm">Scanning first buyers, bundles, and coordinated sells...</p>
            </CardContent>
          </Card>
        )}

        {result && (
          <div className="space-y-4 animate-fade-in">
            {/* Summary cards */}
            <div className="grid grid-cols-4 gap-4">
              <StatCard
                label="Total events"
                value={String(result.totalEvents)}
                sub="in timeline"
                color="text-text-primary"
              />
              <StatCard
                label="Early buyers"
                value={String(buyCount)}
                sub="non-bundled"
                color="text-blue-400"
              />
              <StatCard
                label="Bundle events"
                value={String(bundleCount)}
                sub={result.minutesToFirstBundle !== undefined ? `first at +${result.minutesToFirstBundle}m` : 'none detected'}
                color={bundleCount > 0 ? 'text-amber-400' : 'text-text-primary'}
              />
              <StatCard
                label="Dump events"
                value={String(dumpCount)}
                sub={result.minutesToFirstDump !== undefined ? `first at +${result.minutesToFirstDump}m` : 'none detected'}
                color={dumpCount > 0 ? 'text-red-400' : 'text-text-primary'}
              />
            </div>

            {/* Legend */}
            <div className="flex flex-wrap gap-4 text-xs text-muted">
              {[
                { type: 'launch',    label: 'Launch',     color: 'bg-primary/80' },
                { type: 'first-buy', label: 'Early buy',  color: 'bg-blue-500' },
                { type: 'bundle',    label: 'Bundle',     color: 'bg-amber-500' },
                { type: 'dump',      label: 'Dump',       color: 'bg-red-500' },
              ].map(({ type, label, color }) => (
                <div key={type} className="flex items-center gap-1.5">
                  <div className={`w-2 h-2 rounded-full ${color}`} />
                  {label}
                </div>
              ))}
            </div>

            {result.totalEvents === 0 ? (
              <Card>
                <CardContent className="flex items-center gap-3 py-6">
                  <ShieldCheck size={20} className="text-accent flex-shrink-0" />
                  <div>
                    <p className="text-sm font-medium text-text-primary">No events found</p>
                    <p className="text-xs text-muted mt-0.5">
                      Could not reconstruct a timeline for this token. It may be too old or have too few on-chain interactions.
                    </p>
                  </div>
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader>
                  <CardTitle className="text-sm">
                    {result.tokenSymbol
                      ? `${result.tokenSymbol}${result.tokenName ? ' — ' + result.tokenName : ''}`
                      : 'Timeline'}
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="pt-1">
                    {result.events.map((ev, i) => (
                      <TimelineCard
                        key={`${ev.type}-${ev.slot}-${i}`}
                        event={ev}
                        isLast={i === result.events.length - 1}
                      />
                    ))}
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
