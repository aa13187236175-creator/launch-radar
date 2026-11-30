// The token launch radar's model: what a protocol's token would be worth if the
// protocol's record in the sealed DefiLlama snapshot stayed as it is, and what a
// reader should do to farm it before it issues one.
//
// Implied value for a protocol that records no token:
//   implied = TVL x base multiple (by category) x growth multiplier (7d TVL change)
//             x maturity multiplier (years tracked with no token) x breadth
//             multiplier (chains it runs on)
// The multiples are the model's only constants, stated here and on the page; every
// input comes from the snapshot row itself, never from a list of names. Protocols
// whose token already trades are set aside: the market prices them, not the model.

export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** Category base multiples: fully-diluted value per dollar of TVL, from public comps. */
export const BASE_MULTIPLE: Record<string, number> = {
  Chain: 1.1,
  CEX: 0.85,
  Derivatives: 0.6,
  Dexs: 0.55,
  Lending: 0.45,
  RWA: 0.4,
  Bridge: 0.35,
  'Risk Curators': 0.35,
  Yield: 0.3,
  'Yield Aggregator': 0.3,
  'Onchain Capital Allocator': 0.3,
  'Liquid Staking': 0.22,
  'Liquid Restaking': 0.22,
  'Canonical Bridge': 0.18,
};
export const DEFAULT_MULTIPLE = 0.35;
/** The board takes every watchlist protocol, plus pre-token protocols at or above this TVL. */
export const BOARD_TVL_FLOOR = 25_000_000;
export const BOARD_MAX_ROWS = 260;
export const LIVE_ROWS = 24;

export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  token_status: 'pre-token';
  watchlist: boolean;
  age_days: number | null;
  implied_value_usd: number;
  model: {
    base_multiple: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    breadth_multiplier: number;
  };
  farm_steps: string[];
}

export interface RadarRow extends BoardRow {}

export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
  symbol: string | null;
}

export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  scanned: number;
  live_size: number;
  early_size: number;
  rows: RadarRow[];
  live: LiveRow[];
  base_multiple: Record<string, number>;
  default_multiple: number;
}

const clamp = (x: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, x));

export function ageDays(listedAt: string | null, asOf: string): number | null {
  if (!listedAt) return null;
  const a = Date.parse(`${listedAt}T00:00:00Z`);
  const b = Date.parse(`${asOf}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return null;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

export function scoreProtocol(p: SnapshotProtocol, asOf: string) {
  const base = BASE_MULTIPLE[p.category ?? ''] ?? DEFAULT_MULTIPLE;
  const growth = p.change_7d === null ? 1 : 1 + (clamp(p.change_7d, -40, 80) / 100) * 1.1;
  const days = ageDays(p.listed_at, asOf);
  const years = days === null ? 1 : days / 365.25;
  const maturity = 0.82 + 0.09 * Math.min(years, 4);
  const breadth = 1 + 0.025 * Math.min(Math.max(p.chains.length - 1, 0), 6);
  const implied = Math.max(1, Math.round(p.tvl_usd * base * growth * maturity * breadth));
  return { base, growth, maturity, breadth, implied, days };
}

const money = (n: number) =>
  n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(0)}M` : `$${Math.round(n / 1e3)}K`;

function capitalTier(tvl: number): string {
  if (tvl >= 500_000_000) return '$5,000-$25,000';
  if (tvl >= 100_000_000) return '$1,000-$5,000';
  if (tvl >= 25_000_000) return '$250-$1,000';
  return '$50-$250';
}

/** Category playbooks: the two core actions of a farm plan, before setup and watch steps. */
const PLAYBOOK: Record<string, [string, string]> = {
  Dexs: [
    'Provide liquidity to the deepest two or three pools (start with the highest-volume pair) so your share of fees and any points accrues every day, not just on deposit day.',
    'Route real swaps through the exchange each week: steady volume across at least eight separate weeks counts for more than one large trade.',
  ],
  Lending: [
    'Supply the main lending asset (the market with the deepest liquidity) and keep the position open; supplied balance over time is what snapshots usually measure.',
    'Borrow a modest amount against your supply (stay under 50% loan-to-value) and repay on a cycle, so both sides of the market show genuine use.',
  ],
  Derivatives: [
    'Trade the flagship perpetual market with small, hedged size: open and close positions across many days rather than one large trade, and keep fees paid visible in your history.',
    'Deposit margin and leave part of it idle in the vault or margin account; open interest and margin balances are the metrics a points program can see.',
  ],
  'Liquid Staking': [
    'Stake the base asset through the protocol and hold the liquid receipt token in the same wallet; holding duration is the one signal that cannot be faked cheaply.',
    'Put a slice of the receipt token to work in one integrated venue (a lending market or pool the protocol lists) so the position reads as an active user, not a parked one.',
  ],
  'Liquid Restaking': [
    'Restake through the protocol and hold the receipt position; restaked balance held across months is the core metric for this category.',
    'Pick one operator or strategy and stay with it: switching weekly fragments the history that a snapshot would read.',
  ],
  Bridge: [
    'Bridge real funds to each destination chain you can use, in both directions, spread over several weeks; unique routes and repeat crossings are the visible signals.',
    'Leave a working balance on the far side for at least a few days per trip instead of bridging straight back, which reads as transit, not use.',
  ],
  'Canonical Bridge': [
    'Bridge the canonical assets to the chain and keep a balance there; canonical bridges usually reward the destination chain\'s early users, not bridge volume alone.',
    'Use the chain itself weekly (a swap, a lending deposit) so the wallet ages as a resident of the chain, not a passer-by.',
  ],
  Yield: [
    'Deposit into the flagship vault and hold the share token; time-weighted balance is the metric a vault snapshot can measure.',
    'Compound or top up on a monthly rhythm and keep the deposit through at least one full strategy rotation before judging the yield.',
  ],
  'Yield Aggregator': [
    'Deposit into one or two vaults that match assets you already hold, and let the position sit; aggregator snapshots read share balances over time.',
    'Follow one rebalance or migration when the vault moves strategy: wallets that migrate with the vault are the ones still counted at the end.',
  ],
  RWA: [
    'Complete the onboarding and KYC early even before investing: a verified account that predates any token announcement is the scarce asset here.',
    'Invest a first tranche in the flagship real-world asset product and hold it; assets under management per verified user is the number this category reports.',
  ],
  'Risk Curators': [
    'Deposit into one curated vault whose risk profile you can explain, and hold through a full reporting cycle; curator vaults count assets that stay.',
    'Read the curator\'s disclosures and keep records of your deposits: if rewards come, they come to wallets with a clean, documented position.',
  ],
  'Onchain Capital Allocator': [
    'Allocate into the flagship strategy and hold; allocator protocols measure capital that stays deployed through their reporting windows.',
    'Add a second, smaller tranche a month later so the wallet shows a pattern of allocation, not a single snapshot-day deposit.',
  ],
  CEX: [
    'Trade spot on the exchange weekly with modest size and keep a balance there between trades; active-account metrics are what an exchange can reward.',
    'Use one product beyond spot (earn, convert or the card, as offered) so the account reads as a customer, not a pass-through.',
  ],
  Chain: [
    'Bridge a working balance to the chain and use two or three native applications weekly; a young chain rewards resident wallets, not visitors.',
    'Hold a small balance of the chain\'s gas asset and keep the wallet active across at least eight separate weeks.',
  ],
};
const GENERIC_PLAY: [string, string] = [
  'Use the protocol\'s core product the way a real user would, with a position sized to the tier above, and keep it open rather than touching it once.',
  'Repeat the core action on a weekly rhythm for at least eight weeks; consistency across snapshots is what separates farmers from one-day visitors.',
];

export function farmSteps(p: SnapshotProtocol, rank: number): string[] {
  const chain = p.chains[0] ?? 'its main chain';
  const chainNote = p.chains.length > 1 ? ` (it runs on ${p.chains.length} chains; start on ${chain})` : ` on ${chain}`;
  const tier = capitalTier(p.tvl_usd);
  const [core1, core2] = PLAYBOOK[p.category ?? ''] ?? GENERIC_PLAY;
  const steps = [
    `Set up a fresh wallet for ${p.name} and fund it with ${tier} of working capital${chainNote}. Budget about $10-$40 in gas to get positioned. Time: 30 minutes, once.`,
    `${core1} Working capital for this step sits inside the ${tier} tier; gas runs about $1-$10 a week at normal fees.`,
    `${core2} Keep screenshots or a simple log of dates and amounts: if a claim ever opens, your own records settle disputes.`,
    `Hold the routine for at least 8-12 weeks and review monthly: rebalance if your share of the protocol's ${money(p.tvl_usd)} TVL shrinks, and never chase a rumoured snapshot date with leverage. Time: 15 minutes a week.`,
    `Watch ${p.name}'s official site and announcements for a token or points program; if a claim opens, verify the contract address from the official post only, and claim from the same wallet that farmed. Time: 10 minutes to check, weekly.`,
  ];
  return steps.map((s) => (s.length > 600 ? s.slice(0, 597) + '...' : s));
}

export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const watch = new Set(snapshot.watchlist);
  const pre = snapshot.protocols.filter((p) => p.gecko_id === null && p.symbol === null);
  const live = snapshot.protocols.filter((p) => !(p.gecko_id === null && p.symbol === null));
  // Beyond the watchlist, the board applies the watchlist's own hygiene: a CEX entry
  // in this dataset tracks an exchange's wallets, not a launch candidate, and a name
  // that is an exchange's, or reads wrapped/staked, or ends in a version marker names
  // a product of something else. Watchlist rows are never filtered: the house kept them.
  const EXCHANGE_PREFIX = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];
  const boardWorthy = (p: SnapshotProtocol) => {
    if (p.category === 'CEX' || p.category === 'Canonical Bridge') return false;
    // Wrapped and bridged assets (the brief's own examples are WBTC and USDT0):
    // a W-prefixed major ticker, a bridged marker, or a stablecoin ticker with a
    // trailing 0 names an asset whose issuer already has its token.
    if (/^W(BTC|ETH|BNB|SOL|AVAX|MATIC)\b/.test(p.name)) return false;
    if (/\bbridged\b/i.test(p.name)) return false;
    if (/^(USDT|USDC|DAI|TUSD|FDUSD)0$/.test(p.name)) return false;
    if (EXCHANGE_PREFIX.some((x) => p.name.startsWith(x))) return false;
    if (/\b(wrapped|staked|staking)\b/i.test(p.name)) return false;
    if (/\s(V2|v2|2\.0)$/.test(p.name)) return false;
    return true;
  };
  const picked = pre.filter((p) => watch.has(p.slug) || (p.tvl_usd >= BOARD_TVL_FLOOR && boardWorthy(p)));
  const scored = picked.map((p) => ({ p, s: scoreProtocol(p, snapshot.as_of) }));
  scored.sort((a, b) => b.s.implied - a.s.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const kept = scored.slice(0, BOARD_MAX_ROWS);
  // A watchlist protocol must never be cut by the cap.
  for (const { p, s } of scored.slice(BOARD_MAX_ROWS)) {
    if (watch.has(p.slug)) kept.push({ p, s });
  }
  kept.sort((a, b) => b.s.implied - a.s.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : 1));
  const board: BoardRow[] = kept.map(({ p, s }, i) => ({
    rank: i + 1,
    slug: p.slug,
    name: p.name,
    category: p.category,
    chains: p.chains,
    tvl_usd: p.tvl_usd,
    change_7d: p.change_7d,
    mcap_usd: p.mcap_usd,
    listed_at: p.listed_at,
    gecko_id: p.gecko_id,
    symbol: p.symbol,
    token_status: 'pre-token',
    watchlist: watch.has(p.slug),
    age_days: s.days,
    implied_value_usd: s.implied,
    model: {
      base_multiple: s.base,
      growth_multiplier: Math.round(s.growth * 1000) / 1000,
      maturity_multiplier: Math.round(s.maturity * 1000) / 1000,
      breadth_multiplier: Math.round(s.breadth * 1000) / 1000,
    },
    farm_steps: farmSteps(p, i + 1),
  }));
  const liveRows: LiveRow[] = live
    .slice()
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0))
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug, name: p.name, category: p.category, chains: p.chains,
      tvl_usd: p.tvl_usd, mcap_usd: p.mcap_usd, change_7d: p.change_7d, symbol: p.symbol,
    }));
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    scanned: snapshot.protocols.length,
    live_size: live.length,
    early_size: board.length,
    rows: board,
    live: liveRows,
    base_multiple: BASE_MULTIPLE,
    default_multiple: DEFAULT_MULTIPLE,
  };
  return { board, radar };
}

export function parseSnapshot(text: string): Snapshot {
  const raw = JSON.parse(text) as Snapshot;
  if (!raw || !Array.isArray(raw.protocols) || !Array.isArray(raw.watchlist)) {
    throw new Error('snapshot: unexpected shape');
  }
  return raw;
}

/** The gate's board checks, restated so a bad board never leaves this program. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `rows ${board.length} outside 100..4000`;
  const slugs = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  let prev = Number.POSITIVE_INFINITY;
  for (let i = 0; i < board.length; i++) {
    const r = board[i]!;
    if (!slugs.has(r.slug)) return `invented slug ${r.slug}`;
    if (seen.has(r.slug)) return `duplicate slug ${r.slug}`;
    seen.add(r.slug);
    if (r.rank !== i + 1) return `rank ${r.rank} at position ${i + 1}`;
    if (!(r.implied_value_usd > 0) || r.implied_value_usd > 100_000_000_000_000) return `value out of range at ${r.slug}`;
    if (r.implied_value_usd > prev) return `values rise at rank ${r.rank}`;
    prev = r.implied_value_usd;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `farm steps count at ${r.slug}`;
    for (const s of r.farm_steps) {
      const t = s.trim().length;
      if (t < 20 || t > 600) return `farm step length ${t} at ${r.slug}`;
    }
  }
  for (const w of snapshot.watchlist) if (!seen.has(w)) return `watchlist slug missing: ${w}`;
  return null;
}

export function dataScript(radar: RadarData): string {
  return `window.RADAR = ${JSON.stringify(radar)};\n`;
}
