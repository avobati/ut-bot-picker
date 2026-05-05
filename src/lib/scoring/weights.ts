export const WEIGHTS = {
  marketCap: 0.25,
  priceLevel: 0.15,
  exchange: 0.15,
  rsi: 0.10,
  relVolume: 0.15,
  floatShort: 0.10,
  momentum: 0.10,
} as const

export const THRESHOLDS = {
  marketCap: {
    micro: 300_000_000,
    small: 2_000_000_000,
    mid: 10_000_000_000,
  },
  price: {
    penny: 5,
    small: 10,
    mid: 30,
  },
  rsi: {
    oversold: 30,
    sweet: 40,
    high: 60,
    overbought: 70,
  },
  relVolume: {
    low: 1.0,
    moderate: 1.5,
    high: 2.0,
  },
  floatShort: {
    low: 5,
    moderate: 10,
    high: 15,
  },
}
