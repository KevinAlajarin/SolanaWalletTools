import { Header } from '@/components/layout/Header';
import { Card, CardContent } from '@/components/ui/Card';
import {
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
import Link from 'next/link';

const walletTools = [
  {
    href: '/balance',
    icon: Wallet,
    title: 'Wallet Balance',
    description: 'Full wallet portfolio: SOL balance, token holdings, USD prices and icons.',
    color: 'text-primary-light',
    bg: 'bg-primary/10',
    border: 'border-primary/20',
  },
  {
    href: '/history',
    icon: Activity,
    title: 'Wallet History',
    description: 'Full transaction history for any Solana wallet.',
    color: 'text-accent',
    bg: 'bg-accent/10',
    border: 'border-accent/20',
  },
  {
    href: '/compare',
    icon: GitCompare,
    title: 'Compare Wallets',
    description: 'Analyze direct transactions between two wallets: SOL, tokens, dates and history.',
    color: 'text-blue-400',
    bg: 'bg-blue-500/10',
    border: 'border-blue-500/20',
  },
  {
    href: '/paths',
    icon: Search,
    title: 'Path Finder',
    description: 'Discover indirect connections between wallets through intermediaries via BFS up to 3 hops.',
    color: 'text-violet-400',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/20',
  },
];

const investigationTools = [
  {
    href: '/common-funder',
    icon: Users,
    title: 'Common Funder',
    description: 'Detect if a single wallet funded multiple suspicious addresses with SOL.',
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
    badge: 'Insider',
  },
  {
    href: '/bundle-detect',
    icon: Layers,
    title: 'Bundle Detector',
    description: 'Identify coordinated buys: multiple wallets purchasing the same token within the same slot.',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    badge: 'Coordination',
  },
  {
    href: '/first-buyers',
    icon: Trophy,
    title: 'First Buyers',
    description: 'The earliest buyers of a token sorted by slot. See who is still holding and who already sold.',
    color: 'text-amber-400',
    bg: 'bg-amber-500/10',
    border: 'border-amber-500/20',
    badge: 'Snipers',
  },
  {
    href: '/top-holders',
    icon: PieChart,
    title: 'Top Holders',
    description: 'Top 20 holders of a token with detection of direct connections between them.',
    color: 'text-cyan-400',
    bg: 'bg-cyan-500/10',
    border: 'border-cyan-500/20',
    badge: 'Concentration',
  },
  {
    href: '/wallet-age',
    icon: Clock,
    title: 'Wallet Age',
    description: 'Wallet age and how quickly they bought after launch. Fresh wallets signal higher risk.',
    color: 'text-emerald-400',
    bg: 'bg-emerald-500/10',
    border: 'border-emerald-500/20',
    badge: 'Risk',
  },
  {
    href: '/token-overlap',
    icon: GitMerge,
    title: 'Token Overlap',
    description: 'Shared top holders across multiple tokens. Same insiders appearing in every launch reveal coordinated teams.',
    color: 'text-purple-400',
    bg: 'bg-purple-500/10',
    border: 'border-purple-500/20',
    badge: 'Insiders',
  },
  {
    href: '/cluster-map',
    icon: Network,
    title: 'Wallet Cluster Map',
    description: 'Group wallets connected by shared bundles or common funders. Visualize insider networks in a single graph.',
    color: 'text-teal-400',
    bg: 'bg-teal-500/10',
    border: 'border-teal-500/20',
    badge: 'Network',
  },
  {
    href: '/coord-sell',
    icon: TrendingDown,
    title: 'Coordinated Sells',
    description: 'Detect multiple wallets dumping the same token in the same block — a clear signal of insider coordinated exit.',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    badge: 'Dump',
  },
  {
    href: '/pnl-leaderboard',
    icon: BarChart2,
    title: 'PnL Leaderboard',
    description: 'Rank wallets by profit and loss on a token. See who bought early, sold the top, and who is still holding.',
    color: 'text-green-400',
    bg: 'bg-green-500/10',
    border: 'border-green-500/20',
    badge: 'PnL',
  },
  {
    href: '/fund-flow',
    icon: GitBranch,
    title: 'Fund Flow Tracer',
    description: 'Trace outgoing SOL from a seed wallet across multiple hops to find funded buyer wallets.',
    color: 'text-violet-400',
    bg: 'bg-violet-500/10',
    border: 'border-violet-500/20',
    badge: 'Flow',
  },
  {
    href: '/multi-pnl',
    icon: Users,
    title: 'Multi-Wallet PnL',
    description: 'Aggregate profit and loss for a custom set of wallets on a specific token. Paste any list of wallets and get instant PnL breakdown.',
    color: 'text-indigo-400',
    bg: 'bg-indigo-500/10',
    border: 'border-indigo-500/20',
    badge: 'PnL',
  },
  {
    href: '/wash-trades',
    icon: RefreshCw,
    title: 'Wash Trade Detector',
    description: 'Find wallets artificially inflating volume: same wallet cycling buys and sells, and coordinated pairs trading in opposite directions.',
    color: 'text-orange-400',
    bg: 'bg-orange-500/10',
    border: 'border-orange-500/20',
    badge: 'Volume',
  },
  {
    href: '/snipers',
    icon: Crosshair,
    title: 'Sniper Detection',
    description: 'Wallets that bought within the first slots after launch. Ultra (same slot), Fast (1-2 slots), and bundled snipers.',
    color: 'text-red-400',
    bg: 'bg-red-500/10',
    border: 'border-red-500/20',
    badge: 'Snipers',
  },
  {
    href: '/timeline',
    icon: CalendarClock,
    title: 'Launch Timeline',
    description: 'Chronological story of a token launch: creation, first buys, bundles, and first coordinated dumps.',
    color: 'text-sky-400',
    bg: 'bg-sky-500/10',
    border: 'border-sky-500/20',
    badge: 'Timeline',
  },
  {
    href: '/token',
    icon: Coins,
    title: 'Token Analysis',
    description: 'Buy/sell history for a specific token in any wallet, including realized PnL.',
    color: 'text-yellow-400',
    bg: 'bg-yellow-500/10',
    border: 'border-yellow-500/20',
    badge: 'PnL',
  },
];

function FeatureCard({
  href,
  icon: Icon,
  title,
  description,
  color,
  bg,
  border,
  badge,
}: {
  href: string;
  icon: React.ElementType;
  title: string;
  description: string;
  color: string;
  bg: string;
  border: string;
  badge?: string;
}) {
  return (
    <Link href={href} className="block h-full">
      <Card className={`border ${border} hover:border-opacity-60 transition-all duration-200 hover:shadow-glow cursor-pointer h-full`}>
        <CardContent className="flex gap-3 items-start">
          <div className={`${bg} ${border} border rounded-lg p-2.5 mt-0.5 flex-shrink-0`}>
            <Icon size={18} className={color} />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2 mb-1">
              <h3 className="text-text-primary font-semibold text-sm">{title}</h3>
              {badge && (
                <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${bg} ${color} border ${border} leading-none flex-shrink-0`}>
                  {badge}
                </span>
              )}
            </div>
            <p className="text-text-secondary text-xs leading-relaxed">{description}</p>
          </div>
        </CardContent>
      </Card>
    </Link>
  );
}

export default function DashboardPage() {
  return (
    <>
      <Header
        title="Solana Wallet Intelligence"
        description="On-chain investigation tools to detect insiders, coordinated activity and suspicious patterns"
      />

      <div className="flex-1 p-6 space-y-8 animate-fade-in">

        {/* Stats rápidos */}
        <div className="grid grid-cols-3 gap-4">
          {[
            { label: 'Network', value: 'Mainnet Beta', color: 'text-accent' },
            { label: 'Provider', value: 'Helius API', color: 'text-primary-light' },
            { label: 'Tools', value: `${walletTools.length + investigationTools.length} active`, color: 'text-amber-400' },
          ].map(({ label, value, color }) => (
            <Card key={label}>
              <CardContent>
                <p className="text-xs text-muted mb-1">{label}</p>
                <p className={`text-sm font-semibold font-mono ${color}`}>{value}</p>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* Herramientas de wallet */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-1 h-4 rounded-full bg-primary" />
            <h2 className="text-sm font-semibold text-text-primary">Wallet Tools</h2>
            <span className="text-xs text-muted">{walletTools.length} tools</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {walletTools.map((f) => (
              <FeatureCard key={f.href} {...f} />
            ))}
          </div>
        </div>

        {/* Investigación de tokens */}
        <div>
          <div className="flex items-center gap-2 mb-3">
            <div className="w-1 h-4 rounded-full bg-red-400" />
            <h2 className="text-sm font-semibold text-text-primary">Token Investigation</h2>
            <span className="text-xs text-muted">{investigationTools.length} tools</span>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {investigationTools.map((f) => (
              <FeatureCard key={f.href} {...f} />
            ))}
          </div>
        </div>

      </div>
    </>
  );
}
