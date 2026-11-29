// Token Radar's model, radar-2: one snapshot of the protocol universe in, one ranked board out.
//
// The board ranks every pre-token protocol the house's own watchlist rule keeps: all 40 watchlist
// slugs plus every other pre-token protocol that is not an exchange venue, not a wrapped, staked or
// bridged product of a token that already trades, and not a versioned pool, 198 rows in all. The
// rule is the one RULES.txt states for the watchlist (category, version marker, wrapped/staked
// word, exchange prefix), applied to the whole ranked set, so the board never ranks WBTC, Binance
// staked ETH or USDT0 at the top: each records no token in DefiLlama, but each is a wrapped or
// staked product of a token that already trades, and the board says so. The 144 protocols the rule
// sets aside are shown in the dashboard with the reason each one is set aside, next to the 24
// live-token protocols, which are shown with the market's own values, never mixed into the ranking.
//
// Implied value follows only from the snapshot's own figures. The design, including every constant
// below, was set by the Xingchi model from the snapshot's measured statistics:
//
//   multiple   = clamp((n_c * m_c + 10 * M) / (n_c + 10), 0.05, 0.50)
//                m_c is the median market-cap / TVL of the live-token protocols in the same
//                category, n_c how many there are, M the median over all live-token protocols.
//                The prior weight of 10 pulls small categories toward the global median, so a
//                category with one or two live tokens cannot set its own wild multiple.
//   growth     = 1 + 0.25 * clamp(change_7d / 100, -0.20, +0.20)
//                The clamp holds the measured 5th-95th percentile band and caps the +4448% outlier;
//                the weight limits the adjustment to plus or minus 5%. Missing growth is neutral.
//   maturity   = 0.85 + 0.30 * a / (a + 677), a = age in days, or 677 when unlisted
//                A longer run with no token scores higher, with diminishing returns; the median age
//                677 days is the curve's scale and its neutral point, so missing ages score 1.00.
//   breadth    = 1 + 0.02 * min(5, distinct chains - 1)
//                Each extra chain adds 2%, at most 10% for six or more chains.
//   implied    = TVL * multiple * growth * maturity * breadth, then whole-dollar ordered so
//                ranks are distinct dollars strictly decreasing with rank (an adjustment of at most
//                $299, shown per row).
//
// No protocol name is ever special-cased: the same function scores every row, and the category
// multiples are computed from the snapshot at run time, not carried in as a list.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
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

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, as the dashboard states them. */
export interface ModelConstants {
  prior_weight: number;
  multiple_min: number;
  multiple_max: number;
  growth_weight: number;
  growth_floor: number;
  growth_cap: number;
  maturity_low: number;
  maturity_span: number;
  median_age_days: number;
  chain_step: number;
  chain_max_extra: number;
}

export const MODEL: ModelConstants = {
  prior_weight: 10,
  multiple_min: 0.05,
  multiple_max: 0.5,
  growth_weight: 0.25,
  growth_floor: -0.2,
  growth_cap: 0.2,
  maturity_low: 0.85,
  maturity_span: 0.3,
  median_age_days: 677,
  chain_step: 0.02,
  chain_max_extra: 5,
};

/** The model's version label: the dashboard names it. */
export const MODEL_VERSION = 'radar-2';

/** How many live-token protocols the Live token view carries, by market cap. */
export const LIVE_ROWS = 24;

/** One row of board.json: the ranked board's row. */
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
  age_days: number | null;
  implied_value_usd: number;
  model: {
    category_multiple: number;
    growth_pct: number;
    growth_multiplier: number;
    maturity_multiplier: number;
    chain_multiplier: number;
    unrounded_value_usd: number;
    ordering_adjustment_usd: number;
    age_days: number | null;
  };
  farm_steps: string[];
}

/** The dashboard's compact view of one row, farm plan included. */
export interface RadarRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  listed_at: string | null;
  age_days: number | null;
  implied_value_usd: number;
  category_multiple: number;
  growth_multiplier: number;
  maturity_multiplier: number;
  chain_multiplier: number;
  unrounded_value_usd: number;
  ordering_adjustment_usd: number;
  farm_steps: string[];
}

/** A pre-token protocol the watchlist rule sets aside, with the reason why. */
export interface SetAsideRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  reason: string;
}
export interface LiveRow {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  mcap_usd: number | null;
  change_7d: number | null;
}

/** One category's derived multiple, for the dashboard's model table. */
export interface CategoryMultiple {
  category: string;
  live_count: number;
  live_median: number | null;
  multiple: number;
}

/** Everything the dashboard needs: the board, the live set, and the model it runs. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model: ModelConstants;
  model_version: string;
  watchlist_size: number;
  board_size: number;
  early_size: number;
  live_size: number;
  set_aside_size: number;
  global_median_multiple: number;
  category_multiples: CategoryMultiple[];
  rows: RadarRow[];
  live: LiveRow[];
  set_aside: SetAsideRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

/** A finite number, else `fallback`. */
function finite(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/** The median of a non-empty list of numbers; null when the list is empty. */
export function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** A whole day count from `from` to `to`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token at all. */
export function isPreToken(p: SnapshotProtocol): boolean {
  return p.mcap_usd === null && p.gecko_id === null && p.symbol === null;
}

/** The categories the watchlist rule leaves out: wrapped, staked or bridged products. */
const SET_ASIDE_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** A whole word wrapped, staked or staking in the name: a product of a token that trades. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** A name beginning with an exchange's name: the exchange's own product. */
const EXCHANGE_PREFIX = /^(Binance|Coinbase|Bybit|Kraken|Bitget|OKX|Bitfinex|Gemini)\b/;

/**
 * Why a pre-token protocol is set aside instead of ranked, or null when the watchlist rule keeps
 * it. The rule is the house's own: the categories above, a version marker, a wrapped/staked word,
 * or an exchange prefix. Every watchlist slug passes it.
 */
export function setAsideReason(p: SnapshotProtocol): string | null {
  if (p.category !== null && SET_ASIDE_CATEGORIES.has(p.category)) {
    if (p.category === 'CEX') return 'an exchange venue, not a farmable protocol';
    return `a ${p.category.toLowerCase()} product of a token that already trades`;
  }
  if (VERSIONED.test(p.name)) return 'a versioned pool of another protocol';
  if (WRAPPED_WORD.test(p.name)) return 'a wrapped or staked product of a token that already trades';
  if (EXCHANGE_PREFIX.test(p.name)) return 'an exchange\u2019s own product';
  return null;
}

/** Whether a protocol is one the board may rank: pre-token and kept by the watchlist rule. */
export function isRankable(p: SnapshotProtocol): boolean {
  return isPreToken(p) && setAsideReason(p) === null;
}

/**
 * The category multiples, derived from the snapshot's own live-token protocols: for each category,
 * the median market-cap / TVL of its live protocols, shrunk toward the global median by the prior
 * weight, then clamped. Categories with no live protocol take the global median outright.
 */
export function categoryMultiples(snapshot: Snapshot, model: ModelConstants = MODEL): { global: number; byCategory: Map<string, CategoryMultiple> } {
  const live = snapshot.protocols.filter((p) => !isPreToken(p) && p.mcap_usd !== null && p.mcap_usd > 0 && p.tvl_usd > 0);
  const global = median(live.map((p) => p.mcap_usd! / p.tvl_usd)) ?? 0.169;
  const byCat = new Map<string, number[]>();
  for (const p of live) {
    const key = p.category ?? 'Other';
    const list = byCat.get(key);
    if (list) list.push(p.mcap_usd! / p.tvl_usd);
    else byCat.set(key, [p.mcap_usd! / p.tvl_usd]);
  }
  const out = new Map<string, CategoryMultiple>();
  for (const [category, ratios] of byCat) {
    const med = median(ratios)!;
    const multiple = Math.min(model.multiple_max, Math.max(model.multiple_min, (ratios.length * med + model.prior_weight * global) / (ratios.length + model.prior_weight)));
    out.set(category, { category, live_count: ratios.length, live_median: Math.round(med * 1e4) / 1e4, multiple: Math.round(multiple * 1e4) / 1e4 });
  }
  return { global, byCategory: out };
}

/** The multiple one category gets: its derived multiple, or the global median when it has none. */
function multipleFor(category: string | null, multiples: { global: number; byCategory: Map<string, CategoryMultiple> }, model: ModelConstants): number {
  const found = multiples.byCategory.get(category ?? 'Other');
  if (found) return found.multiple;
  return Math.min(model.multiple_max, Math.max(model.multiple_min, multiples.global));
}

/** The factors and the unrounded implied value one protocol gets under `model`. */
export function impliedValue(
  protocol: SnapshotProtocol,
  asOf: string,
  multiples: { global: number; byCategory: Map<string, CategoryMultiple> },
  model: ModelConstants = MODEL,
): { unrounded: number; multiple: number; growthPct: number; growthMult: number; maturityMult: number; chainMult: number; age: number | null } {
  const age = ageDays(asOf, protocol.listed_at);
  const multiple = multipleFor(protocol.category, multiples, model);
  const rawGrowth = finite(protocol.change_7d, 0);
  const growthPct = Math.min(model.growth_cap, Math.max(model.growth_floor, rawGrowth / 100)) * 100;
  const growthMult = 1 + (growthPct / 100) * model.growth_weight;
  const ageForModel = age ?? model.median_age_days;
  const maturityMult = model.maturity_low + (model.maturity_span * Math.max(ageForModel, 0)) / (Math.max(ageForModel, 0) + model.median_age_days);
  const distinctChains = new Set(protocol.chains).size;
  const chainMult = 1 + model.chain_step * Math.min(model.chain_max_extra, Math.max(0, distinctChains - 1));
  const unrounded = protocol.tvl_usd * multiple * growthMult * maturityMult * chainMult;
  return { unrounded, multiple, growthPct, growthMult, maturityMult, chainMult, age };
}

const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;

/**
 * Farm-plan templates, one set per category, written by the Xingchi model (gpt-6.1-sol)
 * for this entry. Each template names a concrete action with a cost and a time, and takes
 * the protocol's own name, chain, capital and hold from the model. No protocol name is
 * special-cased: the category picks the template, the snapshot fills it in.
 */
interface FarmTemplate { primary: string; weekly: string; exit: string; }
const FARM_TEMPLATES: Record<string, FarmTemplate> & { __fallback: FarmTemplate } = {
  "Liquid Staking": {
    primary: "On {chain}, stake ${capital} of the supported native asset through {name} and hold the liquid staking token for {hold} days. Allow 10 minutes; cap transaction fees at $2.",
    weekly: "Once weekly during the {hold}-day hold, check the staking receipt for your ${capital} position in {name} on {chain} and record accrued rewards. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, request redemption of your ${capital} staking position in {name} on {chain}; record the displayed unlock date. Allow 10 minutes; cap request fees at $2.",
  },
  "Risk Curators": {
    primary: "On {chain}, deposit ${capital} into a risk-curated lending vault offered through {name}; hold its shares for {hold} days. Allow 15 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, inspect collateral exposure and redeemable assets for your ${capital} vault position in {name} on {chain}. Record both; allow 10 minutes and spend $0.",
    exit: "After {hold} days, preview redemption of your ${capital} curated vault position in {name} on {chain}; submit a withdrawal or queue request. Allow 10 minutes; cap fees at $3.",
  },
  "Bridge": {
    primary: "Use {name} to bridge ${capital} of a supported asset to {chain}; retain the received asset for {hold} days. Allow 20 minutes; proceed only if total quoted fees are at most $5.",
    weekly: "Once weekly for {hold} days, verify your ${capital} transfer in {name}'s history and its received balance on {chain}; record the transaction hash. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, quote a return bridge for the remaining ${capital} allocation from {chain} through {name}. Allow 20 minutes; execute only if total quoted fees are at most $5.",
  },
  "Dexs": {
    primary: "On {chain}, provide ${capital} of liquidity to {name}'s largest pool by TVL, using its required asset ratio; hold for {hold} days. Allow 20 minutes; cap transaction fees at $3.",
    weekly: "Once weekly for {hold} days, check whether your ${capital} liquidity position in {name} on {chain} is earning fees and record its range and balance. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, collect fees and remove your ${capital} liquidity position from {name} on {chain}; review minimum received before signing. Allow 15 minutes; cap fees at $3.",
  },
  "Onchain Capital Allocator": {
    primary: "On {chain}, deposit ${capital} into {name}'s largest supported allocation vault by TVL and hold its shares for {hold} days. Allow 15 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, record asset allocations and redeemable value for your ${capital} vault position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, redeem or queue redemption of your ${capital} allocation vault shares in {name} on {chain}; record any settlement date. Allow 10 minutes; cap fees at $3.",
  },
  "Yield": {
    primary: "On {chain}, deposit ${capital} into {name}'s largest supported yield pool by TVL and retain the receipt for {hold} days. Allow 15 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, record claimable yield and withdrawal availability for your ${capital} pool position in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, claim available yield and withdraw your ${capital} pool position from {name} on {chain}; check any lock expiry first. Allow 15 minutes; cap fees at $3.",
  },
  "RWA": {
    primary: "On {chain}, subscribe ${capital} to an eligible tokenized asset in {name} and hold for {hold} days; complete required eligibility checks first. Allow 30 minutes; cap entry fees at $3.",
    weekly: "Once weekly for {hold} days, download the latest asset report and record distributions for your ${capital} holding in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, submit a redemption request for your ${capital} asset holding in {name} on {chain}; record its settlement date. Allow 15 minutes; cap redemption fees at $5.",
  },
  "Lending": {
    primary: "On {chain}, supply ${capital} of USDC as collateral in {name}, if supported, and leave it supplied for {hold} days. Allow 10 minutes; cap approval and supply fees at $3.",
    weekly: "Once weekly for {hold} days, record supplied balance and available withdrawal liquidity for your ${capital} lending position in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, claim available rewards and withdraw your ${capital} supplied balance from {name} on {chain}; revoke its token allowance. Allow 15 minutes; cap fees at $3.",
  },
  "Canonical Bridge": {
    primary: "Use {name}'s canonical route to bridge ${capital} onto {chain}; keep the received asset for {hold} days. Allow 20 minutes; execute only if total quoted fees are at most $5.",
    weekly: "Once weekly for {hold} days, verify finalization of your ${capital} canonical deposit through {name} onto {chain}; save the deposit status and hash. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, initiate return of your ${capital} allocation from {chain} through {name}; record the claim date and finalize when eligible. Allow 20 minutes; cap total fees at $5.",
  },
  "Derivatives": {
    primary: "On {chain}, post ${capital} as margin in {name} and open a $10 notional position at no more than 1x leverage; keep the allocation for {hold} days. Allow 15 minutes; cap entry fees at $2.",
    weekly: "Once weekly for {hold} days, inspect funding, margin and liquidation price for your ${capital} account in {name} on {chain}; close the trade if needed. Allow 10 minutes; cap fees at $2.",
    exit: "After {hold} days, close open positions and cancel orders before withdrawing your ${capital} margin allocation from {name} on {chain}. Allow 15 minutes; cap exit fees at $3.",
  },
  "CDP": {
    primary: "On {chain}, deposit ${capital} of supported collateral into {name} and mint $10 of its stablecoin only if health limits permit; hold for {hold} days. Allow 20 minutes; cap fees at $3.",
    weekly: "Once weekly for {hold} days, record debt, accrued interest and liquidation price for your ${capital} CDP in {name} on {chain}. Allow 10 minutes; spend $0 on the inspection.",
    exit: "After {hold} days, obtain a repayment quote, repay the $10 minted debt plus interest, then release your ${capital} collateral in {name} on {chain}. Allow 20 minutes; cap network fees at $3.",
  },
  "Yield Aggregator": {
    primary: "On {chain}, deposit ${capital} into {name}'s largest supported auto-compounding vault by TVL and hold shares for {hold} days. Allow 15 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, record share price and underlying assets for your ${capital} auto-compounding vault in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, preview withdrawal fees and redeem your ${capital} auto-compounding vault position in {name} on {chain}. Allow 10 minutes; cap transaction fees at $3.",
  },
  "Basis Trading": {
    primary: "On {chain}, deposit ${capital} into {name}'s supported basis-trading vault and hold its shares for {hold} days. Allow 15 minutes; cap approval and subscription fees at $3.",
    weekly: "Once weekly for {hold} days, record net yield, funding exposure and redemption status for your ${capital} basis vault in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, request redemption of your ${capital} basis vault shares in {name} on {chain}; record the next settlement window. Allow 10 minutes; cap request fees at $3.",
  },
  "Staking Pool": {
    primary: "On {chain}, stake ${capital} of the supported asset in {name}'s staking pool; select a lock compatible with {hold} days. Allow 15 minutes; cap approval and staking fees at $3.",
    weekly: "Once weekly for {hold} days, record earned rewards and the unlock date for your ${capital} staking pool position in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days and lock expiry, claim rewards and unstake your ${capital} pool position in {name} on {chain}; complete any cooldown. Allow 15 minutes; cap fees at $3.",
  },
  "Chain": {
    primary: "On {chain}, allocate ${capital} to your wallet and swap $10 of its native asset for a supported stablecoin on a deployed DEX; track {name} for {hold} days. Allow 15 minutes; cap fees at $2.",
    weekly: "Once weekly for {hold} days, use $5 of your ${capital} allocation for a native-asset/stablecoin swap on {chain}; log it under {name}. Allow 10 minutes; cap fees and slippage at $1.",
    exit: "After {hold} days, close positions used for {name} on {chain} and transfer the remaining ${capital} allocation, reserving native gas. Allow 15 minutes; cap transfer fees at $3.",
  },
  "Liquidity Manager": {
    primary: "On {chain}, deposit ${capital} into {name}'s managed liquidity vault using its required asset ratio; hold shares for {hold} days. Allow 20 minutes; cap transaction fees at $3.",
    weekly: "Once weekly for {hold} days, record managed range, fees and share value for your ${capital} liquidity vault in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, redeem your ${capital} managed liquidity shares in {name} on {chain}; inspect the output assets and minimum received. Allow 15 minutes; cap fees at $3.",
  },
  "Liquid Restaking": {
    primary: "On {chain}, deposit ${capital} of a supported staking asset into {name} and hold the liquid restaking receipt for {hold} days. Allow 15 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, record receipt balance, rewards and withdrawal queue status for your ${capital} liquid restaking position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, request redemption of your ${capital} liquid restaking receipt in {name} on {chain}; record and complete its cooldown. Allow 15 minutes; cap request fees at $3.",
  },
  "Farm": {
    primary: "On {chain}, supply ${capital} to {name}'s supported liquidity pool and stake its LP receipt in the reward farm for {hold} days. Allow 20 minutes; cap transaction fees at $4.",
    weekly: "Once weekly for {hold} days, record staked LP balance and pending rewards for your ${capital} farm position in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, harvest rewards, unstake LP receipts and remove your ${capital} liquidity allocation from {name} on {chain}. Allow 20 minutes; cap transaction fees at $4.",
  },
  "Leveraged Farming": {
    primary: "On {chain}, open a farming position in {name} with ${capital} equity and the lowest supported leverage up to 1.2x; target {hold} days. Allow 20 minutes; cap entry fees at $4.",
    weekly: "Once weekly for {hold} days, record debt and liquidation buffer for your ${capital} leveraged farm in {name} on {chain}; preview deleveraging. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, unwind farm assets and repay all borrowed principal plus interest before withdrawing your ${capital} equity in {name} on {chain}. Allow 20 minutes; cap network fees at $4.",
  },
  "Restaking": {
    primary: "On {chain}, restake ${capital} of a supported staking asset through {name} and select an available delegation for {hold} days. Allow 20 minutes; cap transaction fees at $3.",
    weekly: "Once weekly for {hold} days, inspect delegation status, rewards and withdrawal delay for your ${capital} restaked position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, undelegate and queue withdrawal of your ${capital} restaked position in {name} on {chain}; record the release date. Allow 15 minutes; cap request fees at $3.",
  },
  "Anchor BTC": {
    primary: "Use {name}'s supported BTC deposit route to mint ${capital} of its BTC receipt on {chain}; hold for {hold} days. Allow 30 minutes; proceed only if quoted entry fees are at most $5.",
    weekly: "Once weekly for {hold} days, record BTC backing and redemption availability for your ${capital} receipt from {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, quote redemption of your ${capital} BTC receipt in {name} on {chain}; submit only if the minimum is met and fees are at most $5. Allow 30 minutes.",
  },
  "Decentralized BTC": {
    primary: "Use {name}'s supported BTC minting route to receive ${capital} of BTC-backed tokens on {chain}; hold for {hold} days. Allow 30 minutes; cap quoted minting costs at $5.",
    weekly: "Once weekly for {hold} days, verify backing and redemption status for your ${capital} BTC-backed token position in {name} on {chain}. Record both; allow 10 minutes and spend $0.",
    exit: "After {hold} days, request BTC redemption of your ${capital} token position through {name} on {chain}, if its minimum is met. Allow 30 minutes; cap quoted redemption costs at $5.",
  },
  "CeDeFi": {
    primary: "On {chain}, deposit ${capital} into an eligible managed yield product from {name}; complete required account checks and hold for {hold} days. Allow 30 minutes; cap entry fees at $3.",
    weekly: "Once weekly for {hold} days, export yield and withdrawal availability for your ${capital} managed position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, request withdrawal of your ${capital} managed position in {name} on {chain}; save its settlement date and receipt. Allow 15 minutes; cap withdrawal fees at $5.",
  },
  "Restaked BTC": {
    primary: "On {chain}, deposit ${capital} of supported BTC collateral into {name}'s restaking product and hold its receipt for {hold} days. Allow 20 minutes; cap transaction fees at $4.",
    weekly: "Once weekly for {hold} days, record delegated BTC, rewards and unlock status for your ${capital} restaked BTC position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, undelegate and request redemption of your ${capital} restaked BTC position in {name} on {chain}; record its release date. Allow 20 minutes; cap request fees at $4.",
  },
  "Dual-Token Stablecoin": {
    primary: "On {chain}, mint ${capital} of {name}'s stable token using supported collateral and the displayed mint ratio; hold for {hold} days. Allow 20 minutes; cap quoted entry fees at $3.",
    weekly: "Once weekly for {hold} days, record peg price and collateral ratio for your ${capital} stable-token holding in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, preview the redemption basket and redeem your ${capital} stable-token allocation through {name} on {chain}. Allow 20 minutes; cap quoted redemption fees at $3.",
  },
  "Prediction Market": {
    primary: "On {chain}, allocate ${capital} to {name} and buy $5 of outcome shares in a market resolving within {hold} days; retain the rest as cash. Allow 15 minutes; cap trade fees at $1.",
    weekly: "Once weekly for {hold} days, check resolution status and open orders for the $5 trade within your ${capital} allocation to {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After resolution or {hold} days, redeem winning shares or sell open shares in {name} on {chain}; withdraw the remaining ${capital} allocation. Allow 15 minutes; cap fees at $2.",
  },
  "Stablecoin Wrapper": {
    primary: "On {chain}, wrap ${capital} of a supported stablecoin through {name} and retain the wrapper token for {hold} days. Allow 10 minutes; cap approval and wrapping fees at $2.",
    weekly: "Once weekly for {hold} days, record wrapper exchange rate and redeemable balance for your ${capital} position in {name} on {chain}. Allow 5 minutes; spend $0.",
    exit: "After {hold} days, unwrap your ${capital} stablecoin position through {name} on {chain}; claim any separately accrued rewards. Allow 15 minutes; cap transaction fees at $3.",
  },
  "Uncollateralized Lending": {
    primary: "On {chain}, lend ${capital} to an eligible borrower pool in {name} with a term compatible with {hold} days. Allow 30 minutes for checks and deposit; cap entry fees at $3.",
    weekly: "Once weekly for {hold} days, record repayment status and outstanding principal for your ${capital} borrower-pool position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days and loan maturity, collect available repayments and redeem your ${capital} lender shares in {name} on {chain}. Allow 15 minutes; cap transaction fees at $3.",
  },
  "Interest Rate Derivatives": {
    primary: "On {chain}, allocate ${capital} to {name} and buy $10 of a supported fixed-rate claim maturing within {hold} days. Allow 20 minutes; cap trading fees and slippage at $2.",
    weekly: "Once weekly for {hold} days, record maturity and quoted redemption value for the $10 rate claim within your ${capital} allocation to {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "At maturity or after {hold} days, redeem or sell the rate claim and withdraw your remaining ${capital} allocation from {name} on {chain}. Allow 15 minutes; cap exit costs at $3.",
  },
  "Cross Chain Bridge": {
    primary: "Use {name} to bridge ${capital} between a supported source chain and {chain}; retain the output for {hold} days. Allow 20 minutes; cap total quoted transfer costs at $5.",
    weekly: "Once weekly for {hold} days, verify source and destination receipts for your ${capital} transfer through {name} to {chain}. Save both hashes; allow 5 minutes and spend $0.",
    exit: "After {hold} days, quote a return transfer of your ${capital} allocation from {chain} through {name}; execute if total quoted costs are at most $5. Allow 20 minutes.",
  },
  "CDP Manager": {
    primary: "On {chain}, open a managed CDP in {name} with ${capital} collateral and $10 debt, if permitted by health limits; target {hold} days. Allow 20 minutes; cap entry fees at $3.",
    weekly: "Once weekly for {hold} days, inspect automation settings, debt and liquidation price for your ${capital} managed CDP in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, repay the $10 debt plus interest, disable CDP automation and release your ${capital} collateral through {name} on {chain}. Allow 20 minutes; cap network fees at $3.",
  },
  "OTC Marketplace": {
    primary: "On {chain}, allocate ${capital} to {name} and fill a $10 supported OTC offer with settlement within {hold} days, if its minimum permits. Allow 20 minutes; cap quoted fees at $2.",
    weekly: "Once weekly for {hold} days, inspect settlement and cancel expired offers tied to your ${capital} allocation in {name} on {chain}. Allow 10 minutes; cap cancellation fees at $1.",
    exit: "After {hold} days, settle completed trades and cancel unfilled offers before withdrawing your remaining ${capital} allocation from {name} on {chain}. Allow 20 minutes; cap fees at $3.",
  },
  "Insurance": {
    primary: "On {chain}, use {name} to buy ${capital} of cover for a supported exposure for {hold} days; proceed only if the total premium is at most $5. Allow 20 minutes; cap network fees at $2.",
    weekly: "Once weekly for {hold} days, check policy validity and covered incidents for your ${capital} insurance policy in {name} on {chain}. Save the policy ID; allow 10 minutes and spend $0.",
    exit: "At the end of {hold} days, check claim deadlines for your ${capital} cover in {name} on {chain}; file only for a covered loss. Allow 20 minutes; cap claim transaction fees at $3.",
  },
  "Payments": {
    primary: "On {chain}, allocate ${capital} to {name} and send a $1 supported stablecoin payment to a second wallet you control; track for {hold} days. Allow 10 minutes; cap payment fees at $1.",
    weekly: "Once weekly for {hold} days, send a $1 payment from your ${capital} allocation through {name} on {chain} to your second wallet and save the receipt. Allow 5 minutes; cap fees at $1.",
    exit: "After {hold} days, reconcile receipts and cancel recurring payment permissions before moving your remaining ${capital} allocation from {name} on {chain}. Allow 15 minutes; cap fees at $2.",
  },
  "Governance Incentives": {
    primary: "On {chain}, deposit ${capital} into {name}'s supported vote-incentive vault, choosing a lock compatible with {hold} days. Allow 20 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, submit an available allocation vote for your ${capital} incentive position in {name} on {chain}; save the receipt. Allow 10 minutes; cap voting fees at $1.",
    exit: "After {hold} days and lock expiry, claim incentives and withdraw your ${capital} voting position from {name} on {chain}. Allow 15 minutes; cap claim and withdrawal fees at $3.",
  },
  "Crypto Card Issuer": {
    primary: "Fund an eligible {name} card with ${capital} from {chain} and make one $5 purchase you already need during {hold} days. Allow 30 minutes for setup; cap funding and issuance fees at $5.",
    weekly: "Once weekly for {hold} days, make one $5 planned purchase from your ${capital} balance on the {name} card funded via {chain}; save its receipt. Allow 5 minutes; cap card fees at $1.",
    exit: "After {hold} days, wait for pending card purchases to settle, then withdraw the unused ${capital} allocation from {name} to {chain}. Allow 15 minutes; cap withdrawal fees at $3.",
  },
  "Privacy": {
    primary: "On {chain}, shield ${capital} of a supported asset through {name} and store its recovery note offline; hold for {hold} days. Allow 20 minutes; cap quoted shielding fees at $3.",
    weekly: "Once weekly for {hold} days, sync your private wallet and record the spendable balance of your ${capital} position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, use the saved recovery note to unshield your ${capital} allocation through {name} on {chain}; verify receipt. Allow 20 minutes; cap quoted withdrawal fees at $3.",
  },
  "Options Vault": {
    primary: "On {chain}, deposit ${capital} into {name}'s supported covered-call or cash-secured-put vault for {hold} days. Allow 20 minutes; cap approval and deposit fees at $3.",
    weekly: "Once weekly for {hold} days, record strike, expiry and settlement asset for your ${capital} options vault position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, queue redemption of your ${capital} options vault position in {name} on {chain} for the next settlement window. Allow 15 minutes; cap request fees at $3.",
  },
  "Indexes": {
    primary: "On {chain}, mint ${capital} of {name}'s supported index token using the quoted asset basket and hold for {hold} days. Allow 20 minutes; cap quoted minting fees at $3.",
    weekly: "Once weekly for {hold} days, record basket weights and redeemable value for your ${capital} index position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, preview the output basket and redeem your ${capital} index-token allocation through {name} on {chain}. Allow 20 minutes; cap quoted redemption fees at $3.",
  },
  "Collateral Markets": {
    primary: "On {chain}, deposit ${capital} of supported collateral into {name}'s collateral market and enable its collateral status for {hold} days. Allow 15 minutes; cap transaction fees at $3.",
    weekly: "Once weekly for {hold} days, record collateral eligibility, balance and withdrawal liquidity for your ${capital} market position in {name} on {chain}. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, check outstanding obligations, disable collateral use and withdraw your ${capital} market position from {name} on {chain}. Allow 15 minutes; cap transaction fees at $3.",
  },
  __fallback: {
    primary: "On {chain}, deposit ${capital} into a documented asset-deposit product in {name}, if offered, and hold for {hold} days. Allow 20 minutes; cap entry fees at $3; skip if no product fits.",
    weekly: "Once weekly for {hold} days, open your ${capital} position in {name} on {chain} and record its balance, claimable rewards and withdrawal status. Allow 10 minutes; spend $0.",
    exit: "After {hold} days, claim available rewards and redeem or queue withdrawal of your ${capital} position in {name} on {chain}. Record any release date; allow 20 minutes and cap fees at $3.",
  },
};

/** The steps every protocol shares: set up a wallet, hold, and keep a log. */
const FARM_SHARED = {
  wallet_setup: "Create a fresh wallet for {name} on {chain}; write its seed offline and fund it with ${capital} plus a $5 gas budget for {hold} days. Allow 15 minutes; cap the funding transfer fee at $2.",
  hold_step: "Keep the ${capital} position in {name} on {chain} for {hold} days, subject to its lock terms; set a calendar reminder for the review date. Allow 2 minutes; spend $0.",
  log_step: "Log your ${capital} allocation to {name} on {chain}, transaction hashes, dollar fees and the {hold}-day review date in a local spreadsheet. Allow 5 minutes after each action; spend $0.",
};

/** Fill a farm template's placeholders with a protocol's own figures. */
function fill(template: string, name: string, chain: string, capital: number, hold: number): string {
  return template.split('{name}').join(name).split('{chain}').join(chain).split('{capital}').join(String(capital)).split('{hold}').join(String(hold));
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 5_000_000_000) return 250;
  if (p.tvl_usd >= 1_000_000_000) return 150;
  if (p.tvl_usd >= 100_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A step as one string, kept inside the gate's 20..600 characters. */
function stepText(s: string): string {
  let out = s.trim();
  if (out.length > 600) out = `${out.slice(0, 596)}...`;
  if (out.length < 20) out = `${out} Hold the position and check the protocol's own page.`;
  return out;
}

/**
 * A protocol's farm plan: six steps, each an action with a cost and a time. The category's
 * templates come from the Xingchi model; the wallet, hold and log steps are the same for every
 * protocol; the capital and the hold come from the protocol's own TVL and age. No protocol name
 * is ever special-cased.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const tpl = FARM_TEMPLATES[p.category ?? ''] ?? FARM_TEMPLATES.__fallback!;
  const fillIt = (t: string): string => fill(t, p.name, chain, capital, hold);
  return [
    fillIt(FARM_SHARED.wallet_setup),
    fillIt(tpl.primary),
    fillIt(tpl.weekly),
    fillIt(FARM_SHARED.hold_step),
    fillIt(tpl.exit),
    fillIt(FARM_SHARED.log_step),
  ].map(stepText);
}

/** The pre-token protocols the watchlist rule sets aside, by TVL, with the reason each one is out. */
export function setAsideRows(snapshot: Snapshot): SetAsideRow[] {
  return snapshot.protocols
    .filter((p) => isPreToken(p) && setAsideReason(p) !== null)
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      reason: setAsideReason(p)!,
    }));
}

/** The live-token protocols, by market cap, for the dashboard's Live token view. */
export function liveRows(snapshot: Snapshot): LiveRow[] {
  return snapshot.protocols
    .filter((p) => !isPreToken(p) && p.category !== 'CEX')
    .sort((a, b) => (b.mcap_usd ?? 0) - (a.mcap_usd ?? 0) || b.tvl_usd - a.tvl_usd)
    .slice(0, LIVE_ROWS)
    .map((p) => ({
      slug: p.slug,
      name: p.name,
      category: p.category,
      chains: p.chains,
      tvl_usd: p.tvl_usd,
      mcap_usd: p.mcap_usd,
      change_7d: p.change_7d,
    }));
}

/**
 * The protocols the board ranks, strongest first, with ranks 1..n. The ordering adjustment
 * turns each unrounded value into a distinct whole dollar strictly decreasing with rank: after
 * sorting, rank r takes the largest of floor(S_j) + (j - r) over all j at or below r, which is
 * at least one dollar above the next rank and at most $299 above its own floored value.
 */
export function buildBoard(snapshot: Snapshot, model: ModelConstants = MODEL): BoardRow[] {
  const multiples = categoryMultiples(snapshot, model);
  const ranked = snapshot.protocols.filter(isRankable);
  const scored = ranked.map((p) => {
    const v = impliedValue(p, snapshot.as_of, multiples, model);
    return { p, ...v };
  });
  scored.sort((a, b) => b.unrounded - a.unrounded || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  const floors = scored.map((s) => Math.max(1, Math.floor(s.unrounded)));
  const values: number[] = new Array(scored.length);
  for (let r = 0; r < scored.length; r++) {
    let best = -Infinity;
    for (let j = r; j < scored.length; j++) best = Math.max(best, floors[j]! + (j - r));
    values[r] = best;
  }
  return scored.map((s, i) => {
    const implied = values[i]!;
    const adjustment = implied - floors[i]!;
    return {
      rank: i + 1,
      slug: s.p.slug,
      name: s.p.name,
      category: s.p.category,
      chains: s.p.chains,
      tvl_usd: s.p.tvl_usd,
      change_7d: s.p.change_7d,
      mcap_usd: s.p.mcap_usd,
      listed_at: s.p.listed_at,
      gecko_id: s.p.gecko_id,
      symbol: s.p.symbol,
      token_status: 'pre-token',
      age_days: s.age,
      implied_value_usd: implied,
      model: {
        category_multiple: round4(s.multiple),
        growth_pct: round4(s.growthPct),
        growth_multiplier: round4(s.growthMult),
        maturity_multiplier: round4(s.maturityMult),
        chain_multiplier: round4(s.chainMult),
        unrounded_value_usd: Math.round(s.unrounded),
        ordering_adjustment_usd: adjustment,
        age_days: s.age,
      },
      farm_steps: farmSteps(s.p, s.age),
    };
  });
}

/** A board row's compact form for data.js, farm plan included. */
export function radarRow(row: BoardRow): RadarRow {
  return {
    rank: row.rank,
    slug: row.slug,
    name: row.name,
    category: row.category,
    chains: row.chains,
    tvl_usd: row.tvl_usd,
    change_7d: row.change_7d,
    listed_at: row.listed_at,
    age_days: row.age_days,
    implied_value_usd: row.implied_value_usd,
    category_multiple: row.model.category_multiple,
    growth_multiplier: row.model.growth_multiplier,
    maturity_multiplier: row.model.maturity_multiplier,
    chain_multiplier: row.model.chain_multiplier,
    unrounded_value_usd: row.model.unrounded_value_usd,
    ordering_adjustment_usd: row.model.ordering_adjustment_usd,
    farm_steps: row.farm_steps,
  };
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot, model: ModelConstants = MODEL): { board: BoardRow[]; radar: RadarData } {
  const board = buildBoard(snapshot, model);
  const live = liveRows(snapshot);
  const setAside = setAsideRows(snapshot);
  const multiples = categoryMultiples(snapshot, model);
  const early = board.filter((r) => !snapshot.watchlist.includes(r.slug)).length;
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model,
    model_version: MODEL_VERSION,
    watchlist_size: snapshot.watchlist.length,
    board_size: board.length,
    early_size: early,
    live_size: live.length,
    set_aside_size: setAside.length,
    global_median_multiple: Math.round(multiples.global * 1e4) / 1e4,
    category_multiples: [...multiples.byCategory.values()].sort((a, b) => b.live_count - a.live_count || (a.category < b.category ? -1 : 1)),
    rows: board.map(radarRow),
    live,
    set_aside: setAside,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return {
    as_of: o.as_of,
    source: o.source,
    floor_usd: o.floor_usd,
    protocols,
    watchlist: o.watchlist as string[],
  };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, one shared implied value, and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  const slugs = new Set(board.map((r) => r.slug));
  const missing = snapshot.watchlist.filter((s) => !slugs.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slug${missing.length === 1 ? '' : 's'}: ${missing.slice(0, 5).join(', ')}`;
  const ranks = board.map((r) => r.rank).sort((a, b) => a - b);
  for (let i = 0; i < ranks.length; i++) if (ranks[i] !== i + 1) return `rank ${i + 1} is ${ranks[i]}`;
  for (let i = 1; i < board.length; i++) if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return `all ${board.length} rows share the same implied value $${board[0]!.implied_value_usd}: a board that ranks nothing by value is not a ranking`;
  }
  for (const r of board) {
    const steps = r.farm_steps;
    if (steps.length < 3 || steps.length > 12) return `${r.slug} has ${steps.length} farm steps`;
    for (const s of steps) if (s.length < 20 || s.length > 600) return `${r.slug} has a farm step of ${s.length} characters`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0) return `${r.slug} has implied value ${r.implied_value_usd}`;
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}
