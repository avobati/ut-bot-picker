import { FinvizStock } from '../finviz/types'
import { UTBotSignal } from '../utbot/types'
import { ScoredCandidate, ScoreBreakdown } from './types'
import { WEIGHTS, THRESHOLDS } from './weights'

function scoreMarketCap(marketCap: number): number {
  if (marketCap <= 0) return 5
  if (marketCap < THRESHOLDS.marketCap.micro) return 9
  if (marketCap < THRESHOLDS.marketCap.small) return 10
  if (marketCap < THRESHOLDS.marketCap.mid) return 6
  return 3
}

function scorePriceLevel(price: number): number {
  if (price < THRESHOLDS.price.penny) return 10
  if (price < THRESHOLDS.price.small) return 8
  if (price < THRESHOLDS.price.mid) return 5
  return 2
}

function scoreExchange(exchange: string): number {
  const ex = exchange.toUpperCase()
  if (ex.includes('NASDAQ')) return 10
  if (ex.includes('AMEX')) return 8
  if (ex.includes('NYSE')) return 6
  return 4
}

function scoreRSI(rsi: number): number {
  if (rsi <= 0) return 5
  if (rsi >= THRESHOLDS.rsi.sweet && rsi <= THRESHOLDS.rsi.high) return 10
  if (rsi >= THRESHOLDS.rsi.oversold && rsi < THRESHOLDS.rsi.sweet) return 7
  if (rsi > THRESHOLDS.rsi.high && rsi <= THRESHOLDS.rsi.overbought) return 6
  if (rsi < THRESHOLDS.rsi.oversold) return 5
  return 3
}

function scoreRelVolume(relVolume: number): number {
  if (relVolume <= 0) return 3
  if (relVolume >= THRESHOLDS.relVolume.high) return 10
  if (relVolume >= THRESHOLDS.relVolume.moderate) return 8
  if (relVolume >= THRESHOLDS.relVolume.low) return 5
  return 3
}

function scoreFloatShort(floatShort: number): number {
  if (floatShort >= THRESHOLDS.floatShort.high) return 10
  if (floatShort >= THRESHOLDS.floatShort.moderate) return 7
  if (floatShort >= THRESHOLDS.floatShort.low) return 5
  return 3
}

function scoreMomentum(change: number, perf4w: number): number {
  const combined = (change + perf4w) / 2
  if (combined > 10) return 10
  if (combined > 5) return 8
  if (combined > 0) return 6
  return 3
}

export function scoreCandidate(
  signal: UTBotSignal,
  stock: Partial<FinvizStock>
): ScoredCandidate {
  const breakdown: ScoreBreakdown = {
    marketCapScore: scoreMarketCap(stock.marketCap || 0),
    priceScore: scorePriceLevel(signal.signalPrice),
    exchangeScore: scoreExchange(stock.exchange || ''),
    rsiScore: scoreRSI(stock.rsi || 0),
    relVolumeScore: scoreRelVolume(stock.relVolume || 0),
    floatShortScore: scoreFloatShort(stock.floatShort || 0),
    momentumScore: scoreMomentum(stock.change || 0, stock.perf4w || 0),
    totalWeighted: 0,
  }

  breakdown.totalWeighted =
    breakdown.marketCapScore * WEIGHTS.marketCap +
    breakdown.priceScore * WEIGHTS.priceLevel +
    breakdown.exchangeScore * WEIGHTS.exchange +
    breakdown.rsiScore * WEIGHTS.rsi +
    breakdown.relVolumeScore * WEIGHTS.relVolume +
    breakdown.floatShortScore * WEIGHTS.floatShort +
    breakdown.momentumScore * WEIGHTS.momentum

  const score = Math.round(breakdown.totalWeighted * 10)

  return {
    ticker: signal.ticker,
    company: stock.company || signal.ticker,
    price: signal.signalPrice,
    score,
    rank: 0,
    breakdown,
    signalPrice: signal.signalPrice,
    atrValue: signal.atrValue,
    trailingStop: signal.trailingStop,
    exchange: stock.exchange || '',
    sector: stock.sector || '',
    marketCap: stock.marketCap || 0,
    rsi: stock.rsi || 0,
    relVolume: stock.relVolume || 0,
    floatShort: stock.floatShort || 0,
    signalDate: signal.date,
  }
}

export function rankCandidates(candidates: ScoredCandidate[], topN = 5): ScoredCandidate[] {
  return candidates
    .sort((a, b) => b.score - a.score)
    .slice(0, topN)
    .map((c, i) => ({ ...c, rank: i + 1 }))
}
