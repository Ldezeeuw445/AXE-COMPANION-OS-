/** Maps human / AXE indicator names to ChartScreen flag keys. */

export const SMC_FLAG_KEYS = [
  "structure",
  "orderBlocks",
  "fvg",
  "ifvg",
  "pdh",
  "pdl",
  "pdq",
  "sessionOpen",
  "swingPoints",
  "supplyDemand",
  "sweeps",
  "equalHL",
  "premiumDiscount",
  "pwhl",
  "pmhl",
  "midnightOpen",
  "sessions",
  "killzones",
  "openingGaps",
  "vwapBands",
  "rsiDivergence",
  "macdDivergence",
  "candlePatterns",
  "chartPatterns",
  "autoTrendlines",
  "trendlineBreaks",
  "ictMacros",
] as const;

export const INDICATOR_FLAG_KEYS = [
  "volume",
  "ma",
  "macd",
  "bollinger",
  "rsi",
  "vwap",
  "poc",
  "stoch",
  "adx",
] as const;

export type SmcFlagKey = (typeof SMC_FLAG_KEYS)[number];
export type IndicatorFlagKey = (typeof INDICATOR_FLAG_KEYS)[number];

const SMC_ALIASES: Record<string, SmcFlagKey> = {
  structure: "structure",
  "market structure": "structure",
  ms: "structure",
  bos: "structure",
  orderblock: "orderBlocks",
  "order block": "orderBlocks",
  "order blocks": "orderBlocks",
  ob: "orderBlocks",
  fvg: "fvg",
  "fair value gap": "fvg",
  ifvg: "ifvg",
  "inverse fvg": "ifvg",
  ifvg_auto: "ifvg",
  pdh: "pdh",
  "previous day high": "pdh",
  pdl: "pdl",
  "previous day low": "pdl",
  pdq: "pdq",
  sessionopen: "sessionOpen",
  "session open": "sessionOpen",
  open: "sessionOpen",
  "day open": "sessionOpen",
  swing: "swingPoints",
  "swing points": "swingPoints",
  "supply demand": "supplyDemand",
  "supply/demand": "supplyDemand",
  sd: "supplyDemand",
  "s/d": "supplyDemand",
  sweeps: "sweeps",
  "liquidity sweeps": "sweeps",
  "liquidity sweep": "sweeps",
  liquidity: "sweeps",
  eqh: "equalHL",
  eql: "equalHL",
  "equal highs": "equalHL",
  "equal lows": "equalHL",
  "equal highs lows": "equalHL",
  "premium discount": "premiumDiscount",
  "premium/discount": "premiumDiscount",
  ote: "premiumDiscount",
  pwh: "pwhl",
  pwl: "pwhl",
  "previous week high": "pwhl",
  "previous week low": "pwhl",
  pmh: "pmhl",
  pml: "pmhl",
  "previous month high": "pmhl",
  "previous month low": "pmhl",
  "midnight open": "midnightOpen",
  "ny midnight open": "midnightOpen",
  sessions: "sessions",
  session: "sessions",
  "trading sessions": "sessions",
  "asia session": "sessions",
  "london session": "sessions",
  "new york session": "sessions",
  killzones: "killzones",
  killzone: "killzones",
  "kill zones": "killzones",
  "ict killzones": "killzones",
  kz: "killzones",
  nwog: "openingGaps",
  ndog: "openingGaps",
  "opening gaps": "openingGaps",
  "new week opening gap": "openingGaps",
  "new day opening gap": "openingGaps",
  "vwap bands": "vwapBands",
  "vwap sigma": "vwapBands",
  "vwap sigma bands": "vwapBands",
  "vwap σ bands": "vwapBands",
  "vwap deviation bands": "vwapBands",
  "rsi divergence": "rsiDivergence",
  "rsi divergences": "rsiDivergence",
  "rsi div": "rsiDivergence",
  "hidden rsi divergence": "rsiDivergence",
  "macd divergence": "macdDivergence",
  "macd divergences": "macdDivergence",
  "macd div": "macdDivergence",
  "hidden macd divergence": "macdDivergence",
  "candlestick patterns": "candlePatterns",
  "candle patterns": "candlePatterns",
  patterns: "candlePatterns",
  engulfing: "candlePatterns",
  hammer: "candlePatterns",
  "pin bar": "candlePatterns",
  "shooting star": "candlePatterns",
  doji: "candlePatterns",
  "inside bar": "candlePatterns",
  "outside bar": "candlePatterns",
  "morning star": "candlePatterns",
  "evening star": "candlePatterns",
  "chart patterns": "chartPatterns",
  "chart pattern": "chartPatterns",
  "classic patterns": "chartPatterns",
  "double top": "chartPatterns",
  "double bottom": "chartPatterns",
  "double top bottom": "chartPatterns",
  "head and shoulders": "chartPatterns",
  "head & shoulders": "chartPatterns",
  "inverse head and shoulders": "chartPatterns",
  "inverse head & shoulders": "chartPatterns",
  "h&s": "chartPatterns",
  triangle: "chartPatterns",
  triangles: "chartPatterns",
  "ascending triangle": "chartPatterns",
  "descending triangle": "chartPatterns",
  "symmetrical triangle": "chartPatterns",
  wedge: "chartPatterns",
  wedges: "chartPatterns",
  "rising wedge": "chartPatterns",
  "falling wedge": "chartPatterns",
  channel: "chartPatterns",
  channels: "chartPatterns",
  "price channel": "chartPatterns",
  flag: "chartPatterns",
  flags: "chartPatterns",
  "bull flag": "chartPatterns",
  "bear flag": "chartPatterns",
  pennant: "chartPatterns",
  pennants: "chartPatterns",
  "flags and pennants": "chartPatterns",
  "auto trendlines": "autoTrendlines",
  "auto trendline": "autoTrendlines",
  "trendlines": "autoTrendlines",
  "trendline": "autoTrendlines",
  "trend lines": "autoTrendlines",
  "trendlines with breaks": "autoTrendlines",
  "luxalgo trendlines": "autoTrendlines",
  "trendline breaks": "trendlineBreaks",
  "trendline break": "trendlineBreaks",
  "trend line breaks": "trendlineBreaks",
  "break tags": "trendlineBreaks",
  "b tags": "trendlineBreaks",
  "ict macros": "ictMacros",
  "ict macro": "ictMacros",
  macros: "ictMacros",
  "macro times": "ictMacros",
  "algo macros": "ictMacros",
};

const INDICATOR_ALIASES: Record<string, IndicatorFlagKey> = {
  volume: "volume",
  vol: "volume",
  ma: "ma",
  movingaverage: "ma",
  "moving average": "ma",
  ema: "ma",
  sma: "ma",
  macd: "macd",
  stoch: "stoch",
  stochastic: "stoch",
  "stochastic oscillator": "stoch",
  sto: "stoch",
  "%k": "stoch",
  adx: "adx",
  dmi: "adx",
  "directional movement": "adx",
  "average directional index": "adx",
  "trend strength": "adx",
  bollinger: "bollinger",
  bb: "bollinger",
  rsi: "rsi",
  vwap: "vwap",
  poc: "poc",
};

function normalizeName(raw: string): string {
  return raw.trim().toLowerCase().replace(/[_-]+/g, " ").replace(/\s+/g, " ");
}

export function resolveIndicatorNames(names: string[]): {
  smc: SmcFlagKey[];
  indicators: IndicatorFlagKey[];
  unknown: string[];
} {
  const smc: SmcFlagKey[] = [];
  const indicators: IndicatorFlagKey[] = [];
  const unknown: string[] = [];

  for (const raw of names) {
    const key = normalizeName(raw);
    const smcHit = SMC_ALIASES[key];
    const indHit = INDICATOR_ALIASES[key];
    if (smcHit) {
      if (!smc.includes(smcHit)) smc.push(smcHit);
    } else if (indHit) {
      if (!indicators.includes(indHit)) indicators.push(indHit);
    } else {
      unknown.push(raw);
    }
  }

  return { smc, indicators, unknown };
}

export function describeResolvedLayers(smc: SmcFlagKey[], indicators: IndicatorFlagKey[]): string {
  const parts = [...smc, ...indicators];
  return parts.length > 0 ? parts.join(", ") : "none";
}
