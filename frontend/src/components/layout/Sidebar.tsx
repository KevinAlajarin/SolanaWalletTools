'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { clsx } from 'clsx';
import {
  LayoutDashboard,
  GitCompare,
  Search,
  Coins,
  Activity,
  Wallet,
  Users,
  Layers,
  Trophy,
  PieChart,
  Clock,
  GitMerge,
  GitBranch,
  BarChart2,
  TrendingDown,
  Network,
  CalendarClock,
  Crosshair,
  RefreshCw,
} from 'lucide-react';

const navItems = [
  { href: '/', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/balance', label: 'Wallet Balance', icon: Wallet },
  { href: '/compare', label: 'Compare Wallets', icon: GitCompare },
  { href: '/paths', label: 'Path Finder', icon: Search },
  { href: '/common-funder', label: 'Common Funder', icon: Users },
  { href: '/bundle-detect', label: 'Bundle Detector', icon: Layers },
  { href: '/first-buyers', label: 'First Buyers', icon: Trophy },
  { href: '/top-holders', label: 'Top Holders', icon: PieChart },
  { href: '/wallet-age', label: 'Wallet Age', icon: Clock },
  { href: '/token-overlap', label: 'Token Overlap', icon: GitMerge },
  { href: '/fund-flow', label: 'Fund Flow', icon: GitBranch },
  { href: '/pnl-leaderboard', label: 'PnL Leaderboard', icon: BarChart2 },
  { href: '/coord-sell', label: 'Coord. Sells', icon: TrendingDown },
  { href: '/cluster-map', label: 'Cluster Map', icon: Network },
  { href: '/snipers', label: 'Sniper Detection', icon: Crosshair },
  { href: '/wash-trades', label: 'Wash Trades', icon: RefreshCw },
  { href: '/multi-pnl', label: 'Multi-Wallet PnL', icon: Users },
  { href: '/timeline', label: 'Launch Timeline', icon: CalendarClock },
  { href: '/token', label: 'Token Analysis', icon: Coins },
  { href: '/history', label: 'Wallet History', icon: Activity },
];

export function Sidebar() {
  const pathname = usePathname();

  return (
    <aside className="w-56 min-h-screen bg-surface border-r border-border flex flex-col">
      <div className="p-4 border-b border-border">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-primary/20 flex items-center justify-center">
            <svg viewBox="0 0 24 24" className="w-4 h-4 text-primary" fill="currentColor">
              <circle cx="12" cy="12" r="10" />
              <path d="M8 12h8M12 8l4 4-4 4" stroke="white" strokeWidth="2" fill="none" strokeLinecap="round" />
            </svg>
          </div>
          <div>
            <p className="text-text-primary font-semibold text-sm leading-none">SolTracker</p>
            <p className="text-muted text-xs mt-0.5">Wallet Intelligence</p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5">
        {navItems.map(({ href, label, icon: Icon }) => {
          const isActive = pathname === href;
          return (
            <Link
              key={href}
              href={href}
              className={clsx(
                'flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-all duration-150',
                isActive
                  ? 'bg-primary/10 text-primary-light border border-primary/20'
                  : 'text-text-secondary hover:text-text-primary hover:bg-surface-2'
              )}
            >
              <Icon size={16} className={isActive ? 'text-primary' : ''} />
              {label}
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-border">
        <div className="bg-surface-2 rounded-lg p-3">
          <p className="text-xs text-muted">Powered by</p>
          <p className="text-xs font-medium text-primary-light mt-0.5">Helius API</p>
          <div className="flex items-center gap-1.5 mt-2">
            <div className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" />
            <p className="text-xs text-accent">Mainnet</p>
          </div>
        </div>
      </div>
    </aside>
  );
}
