export interface ScoredCandidate {
  ticker: string
  company: string
  price: number
  score: number
  rank: number
  breakdown: ScoreBreakdown
  signalPrice: number
  atrValue: number
  trailingStop: number
  exchange: string
  sector: string
  marketCap: number
  rsi: number
  relVolume: number
  floatShort: number
  signalDate: string
}

export interface ScoreBreakdown {
  marketCapScore: number
  priceScore: number
  exchangeScore: number
  rsiScore: number
  relVolumeScore: number
  floatShortScore: number
  momentumScore: number
  totalWeighted: number
}
