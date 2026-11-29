// Token launch radar — value model (radar-2).
//
// A protocol's implied value is the value its token would carry if the
// protocol's record stayed as it is: TVL times a category multiple (what the
// market pays per dollar of TVL for tokens that already trade in that
// category), adjusted for seven-day growth, for how long the protocol has
// run, and for how many chains it runs on. No protocol is named anywhere
// below: every number is computed from the snapshot's own figures.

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

export interface BoardRow {
  slug: string;
  name: string;
  category: string;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  age_days: number;
  rank: number;
  implied_value_usd: number;
  multiple: number;
  growth: number;
  maturity: number;
  breadth: number;
  farm_steps: string[];
}

export interface SetAsideRow {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  reason: string;
}

export interface LiveRow {
  slug: string;
  name: string;
  category: string;
  tvl_usd: number;
  mcap_usd: number | null;
}

export interface RadarResult {
  meta: {
    as_of: string;
    floor_usd: number;
    model_version: string;
    global_multiple: number;
    ranked: number;
    set_aside: number;
    live: number;
  };
  rows: BoardRow[];
  setAside: SetAsideRow[];
  live: LiveRow[];
  multiples: { category: string; multiple: number; live_count: number }[];
}

// ---------------------------------------------------------------- constants

export const MODEL_VERSION = 'radar-2';

/** Categories that are a wrapped, staked or bridged product of a token that already trades. */
const OFF_LIST_CATEGORIES = new Set([
  'Bridge',
  'Canonical Bridge',
  'Liquid Staking',
  'Liquid Restaking',
  'Restaked BTC',
  'CEX',
]);

/** Exchange names a protocol name must not start with. */
const EXCHANGE_NAMES = [
  'Binance',
  'Coinbase',
  'Bybit',
  'Kraken',
  'Bitget',
  'OKX',
  'Bitfinex',
  'Gemini',
];

/** A name ending in a version marker (a space then V2, v2, 2.0, and the like). */
const VERSION_TAIL = /\s+(?:v|V)?\d+(?:\.\d+)*$/;

/** A whole word wrapped, staked or staking, in any case. */
const WRAPPED_WORD = /\b(?:wrapped|staked|staking)\b/i;

/** The category multiple is clamped into this range. */
const MULTIPLE_LOW = 0.05;
const MULTIPLE_HIGH = 0.5;

/** Prior weight pulling a category's multiple toward the global median. */
const PRIOR_WEIGHT = 10;

/** Age in days used when a protocol's listing date is unknown. */
const UNKNOWN_AGE_DAYS = 677;

/** Capital a reader puts in, by TVL band (whole dollars). */
const CAPITAL_TIERS: [number, number][] = [
  [1_000_000_000, 250],
  [500_000_000, 150],
  [100_000_000, 100],
  [0, 50],
];

/** Days to hold a position, by age band. */
const HOLD_TIERS: [number, number][] = [
  [730, 60],
  [365, 45],
  [0, 30],
];

// ---------------------------------------------------------------- helpers

/** The median of a non-empty list of numbers. */
export function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid]!;
  return (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A number clamped into [low, high]. */
function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** Whole days between two UTC dates given as YYYY-MM-DD. */
function daysBetween(from: string, to: string): number {
  const a = Date.parse(`${from}T00:00:00Z`);
  const b = Date.parse(`${to}T00:00:00Z`);
  if (Number.isNaN(a) || Number.isNaN(b)) return UNKNOWN_AGE_DAYS;
  return Math.max(0, Math.round((b - a) / 86_400_000));
}

/** A protocol records no token when both its token fields are null. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/** A protocol records a token. */
export function hasToken(p: SnapshotProtocol): boolean {
  return !isPreToken(p);
}

// ---------------------------------------------------------------- exclusion

/**
 * Why a pre-token protocol is set aside (not ranked): it is a wrapped,
 * staked or bridged product of a token that already trades, a versioned
 * deployment, or an exchange product. Null when it passes and may be ranked.
 */
export function exclusionReason(p: SnapshotProtocol): string | null {
  const cat = p.category ?? '';
  if (cat === 'Bridge') return 'Bridge: moves a token that already trades between chains';
  if (cat === 'Canonical Bridge') return 'Canonical bridge: moves a token that already trades between chains';
  if (cat === 'Liquid Staking') return 'Liquid staking: a staked form of a token that already trades';
  if (cat === 'Liquid Restaking') return 'Liquid restaking: a restaked form of a token that already trades';
  if (cat === 'Restaked BTC') return 'Restaked BTC: a restaked form of BTC, which already trades';
  if (cat === 'CEX') return 'Centralised exchange: an exchange, not a protocol awaiting a token';
  if (VERSION_TAIL.test(p.name)) return 'Versioned deployment: a later version of a protocol whose token already trades';
  if (WRAPPED_WORD.test(p.name)) return 'Wrapped or staked product: a form of a token that already trades';
  const lower = p.name.toLowerCase();
  for (const ex of EXCHANGE_NAMES) {
    if (lower.startsWith(ex.toLowerCase())) return `Exchange product: run by ${ex}, whose token already trades`;
  }
  return null;
}

// ---------------------------------------------------------------- multiples

/**
 * The category multiples: for each category, the median market-cap-per-TVL
 * of its live-token protocols, shrunk toward the global median with a prior
 * weight, then clamped. A category with no live-token protocol takes the
 * global median.
 */
export function categoryMultiples(protocols: SnapshotProtocol[]): {
  byCategory: Map<string, number>;
  global: number;
  table: { category: string; multiple: number; live_count: number }[];
} {
  // Only live-token protocols with a positive market-cap-per-TVL count: a
  // zero or negative ratio is a data quirk, not a market price.
  const live = protocols.filter(
    (p) => hasToken(p) && p.mcap_usd !== null && p.tvl_usd > 0 && p.mcap_usd / p.tvl_usd > 0,
  );
  const allRatios = live.map((p) => p.mcap_usd! / p.tvl_usd);
  const global = allRatios.length > 0 ? median(allRatios) : 0.2;

  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Uncategorised';
    const list = byCat.get(key) ?? [];
    list.push(p.mcap_usd! / p.tvl_usd);
    byCat.set(key, list);
  }

  const byCategory = new Map<string, number>();
  const table: { category: string; multiple: number; live_count: number }[] = [];
  for (const [cat, ratios] of [...byCat.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const catMedian = median(ratios);
    const shrunk = (ratios.length * catMedian + PRIOR_WEIGHT * global) / (ratios.length + PRIOR_WEIGHT);
    const multiple = clamp(shrunk, MULTIPLE_LOW, MULTIPLE_HIGH);
    byCategory.set(cat, multiple);
    table.push({ category: cat, multiple, live_count: ratios.length });
  }
  return { byCategory, global, table };
}

/** The multiple for one protocol's category, or the global median. */
function multipleFor(p: SnapshotProtocol, multiples: Map<string, number>, global: number): number {
  if (p.category !== null && multiples.has(p.category)) return multiples.get(p.category)!;
  return global;
}

// ---------------------------------------------------------------- implied value

/** Seven-day growth factor: 1 plus a quarter of the week's move, capped at five percent either way. */
function growthFactor(change7d: number | null): number {
  if (change7d === null) return 1;
  return 1 + 0.25 * clamp(change7d / 100, -0.2, 0.2);
}

/** Maturity factor: older protocols with no token score a little higher, from 0.85 up to 1.15. */
function maturityFactor(ageDays: number): number {
  return 0.85 + (0.3 * ageDays) / (ageDays + UNKNOWN_AGE_DAYS);
}

/** Breadth factor: one chain is neutral, each extra chain (up to five) adds two percent. */
function breadthFactor(chains: string[]): number {
  return 1 + 0.02 * Math.min(5, Math.max(0, chains.length - 1));
}

/** The implied value of one protocol, whole dollars, before ordering. */
export function impliedValue(
  p: SnapshotProtocol,
  multiple: number,
  asOf: string,
): { value: number; growth: number; maturity: number; breadth: number; ageDays: number } {
  const ageDays = p.listed_at === null ? UNKNOWN_AGE_DAYS : daysBetween(p.listed_at, asOf);
  const growth = growthFactor(p.change_7d);
  const maturity = maturityFactor(ageDays);
  const breadth = breadthFactor(p.chains);
  const raw = p.tvl_usd * multiple * growth * maturity * breadth;
  return { value: Math.max(1, Math.floor(raw)), growth, maturity, breadth, ageDays };
}

// ---------------------------------------------------------------- farm plans

/** What a reader does on a protocol of this category, in plain words. */
const CATEGORY_ACTION: Record<string, { verb: string; feature: string }> = {
  Dexs: { verb: 'Swap', feature: 'its pools' },
  Lending: { verb: 'Supply', feature: 'its lending markets' },
  Yield: { verb: 'Deposit', feature: 'its vaults' },
  'Risk Curators': { verb: 'Allocate', feature: 'its curated vaults' },
  CDP: { verb: 'Mint', feature: 'its vaults' },
  'Prediction Market': { verb: 'Trade', feature: 'its markets' },
  Derivatives: { verb: 'Trade', feature: 'its markets' },
  'Liquid Staking': { verb: 'Stake', feature: 'its staking pools' },
  RWA: { verb: 'Deposit', feature: 'its tokenised asset vaults' },
  'Onchain Capital Allocator': { verb: 'Allocate', feature: 'its allocation vaults' },
  'Algo-Stables': { verb: 'Mint', feature: 'its stablecoin vaults' },
  Insurance: { verb: 'Buy cover in', feature: 'its cover pools' },
  'NFT Marketplace': { verb: 'List and trade on', feature: 'its marketplace' },
  Gaming: { verb: 'Play and earn in', feature: 'its game' },
  'Cross Chain': { verb: 'Bridge through', feature: 'its routes' },
  Payments: { verb: 'Pay through', feature: 'its payment rails' },
  'Leveraged Farming': { verb: 'Open a leveraged position in', feature: 'its farms' },
  Farm: { verb: 'Farm in', feature: 'its pools' },
  'Options Vault': { verb: 'Deposit into', feature: 'its option vaults' },
  'Structured Products': { verb: 'Deposit into', feature: 'its structured vaults' },
  'Yield Aggregator': { verb: 'Deposit into', feature: 'its aggregator vaults' },
  'Liquidity manager': { verb: 'Deposit into', feature: 'its managed pools' },
  'Staking Pool': { verb: 'Stake in', feature: 'its pools' },
  'DEX Aggregator': { verb: 'Swap through', feature: 'its router' },
  Perpetuals: { verb: 'Trade', feature: 'its perpetual markets' },
  Launchpad: { verb: 'Join sales on', feature: 'its launchpad' },
  'DAO Tools': { verb: 'Use', feature: 'its governance tools' },
  Oracle: { verb: 'Use', feature: 'its feeds' },
  Wallet: { verb: 'Use', feature: 'its wallet' },
};

/** The capital a reader puts in, from the protocol's TVL band. */
function capitalFor(tvlUsd: number): number {
  for (const [floor, amount] of CAPITAL_TIERS) {
    if (tvlUsd >= floor) return amount;
  }
  return 50;
}

/** The days to hold a position, from the protocol's age band. */
function holdFor(ageDays: number): number {
  for (const [floor, days] of HOLD_TIERS) {
    if (ageDays >= floor) return days;
  }
  return 30;
}

/** A UTC date string N days after a UTC date string. */
function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Six concrete farm steps for one protocol: what to do, what it costs and
 * how long it takes. Capital comes from the protocol's TVL band, the hold
 * from its age band, the action from its category.
 */
export function farmSteps(p: SnapshotProtocol, asOf: string, ageDays: number): string[] {
  const capital = capitalFor(p.tvl_usd);
  const hold = holdFor(ageDays);
  const chain = p.chains.length > 0 ? p.chains[0]! : 'Ethereum';
  const action = CATEGORY_ACTION[p.category ?? ''] ?? { verb: 'Use', feature: 'its app' };
  const until = addDays(asOf, hold);
  const name = p.name;
  return [
    `Open a fresh wallet (Rabby or MetaMask) and fund it with $${capital} in USDC on ${chain} for gas and deposits; store the seed phrase offline. Cost: about $2 in gas. Time: 10 minutes.`,
    `Bridge $${capital} USDC to ${chain} with a low-fee bridge such as Stargate or Across, so the funds land where ${name} runs. Cost: about $3 bridge fee. Time: 15 minutes.`,
    `${action.verb} $${capital} into ${name} ${action.feature} and keep the position open; this is the activity most likely to count toward a future token. Cost: $${capital} capital plus about $4 gas. Time: 20 minutes.`,
    `Repeat one small interaction each week, a swap, a deposit or a vote, to keep the wallet active; budget about $2 gas per week. Cost: about $2 a week. Time: 10 minutes a week for ${hold} days.`,
    `Hold the position for at least ${hold} days, until ${until}, and do not withdraw early; an early exit can reset activity. Cost: $0. Time: ${hold} days.`,
    `After ${hold} days, withdraw or leave a dust position, and save every transaction hash in a log for a future claim. Cost: about $3 gas. Time: 15 minutes.`,
  ];
}

// ---------------------------------------------------------------- the board

/**
 * Build the radar from a snapshot: rank every pre-token protocol that
 * passes the exclusion rule, set the rest aside with reasons, and list the
 * live-token protocols for the dashboard's third tab.
 */
export function buildRadar(snapshot: Snapshot): RadarResult {
  const asOf = snapshot.as_of;
  const { byCategory, global, table } = categoryMultiples(snapshot.protocols);
  const watchlist = new Set(snapshot.watchlist);

  const ranked: BoardRow[] = [];
  const setAside: SetAsideRow[] = [];
  const live: LiveRow[] = [];

  for (const p of snapshot.protocols) {
    if (hasToken(p)) {
      live.push({
        slug: p.slug,
        name: p.name,
        category: p.category ?? 'Uncategorised',
        tvl_usd: p.tvl_usd,
        mcap_usd: p.mcap_usd,
      });
      continue;
    }
    const reason = exclusionReason(p);
    if (reason !== null) {
      setAside.push({
        slug: p.slug,
        name: p.name,
        category: p.category ?? 'Uncategorised',
        tvl_usd: p.tvl_usd,
        reason,
      });
      continue;
    }
    const multiple = multipleFor(p, byCategory, global);
    const { value, growth, maturity, breadth, ageDays } = impliedValue(p, multiple, asOf);
    ranked.push({
      slug: p.slug,
      name: p.name,
      category: p.category ?? 'Uncategorised',
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      change_7d: p.change_7d,
      age_days: ageDays,
      rank: 0,
      implied_value_usd: value,
      multiple,
      growth,
      maturity,
      breadth,
      farm_steps: farmSteps(p, asOf, ageDays),
    });
  }

  // Highest implied value first; ties break by TVL, then by slug, so the
  // order is the same on every run.
  ranked.sort((a, b) => {
    if (b.implied_value_usd !== a.implied_value_usd) return b.implied_value_usd - a.implied_value_usd;
    if (b.tvl_usd !== a.tvl_usd) return b.tvl_usd - a.tvl_usd;
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });

  // Ranks 1..N, each value strictly below the one above it: a row takes its
  // own value unless that would tie or rise above the row before it, in
  // which case it takes one dollar less than that row.
  let previous = Number.POSITIVE_INFINITY;
  for (let i = 0; i < ranked.length; i++) {
    const row = ranked[i]!;
    row.rank = i + 1;
    if (row.implied_value_usd >= previous) row.implied_value_usd = previous - 1;
    previous = row.implied_value_usd;
  }

  setAside.sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  live.sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));

  // The watchlist is the floor: every one of its slugs must be ranked.
  const rankedSlugs = new Set(ranked.map((r) => r.slug));
  for (const slug of watchlist) {
    if (!rankedSlugs.has(slug)) throw new Error(`buildRadar: watchlist slug ${slug} is not ranked`);
  }

  return {
    meta: {
      as_of: asOf,
      floor_usd: snapshot.floor_usd,
      model_version: MODEL_VERSION,
      global_multiple: global,
      ranked: ranked.length,
      set_aside: setAside.length,
      live: live.length,
    },
    rows: ranked,
    setAside,
    live,
    multiples: table,
  };
}
