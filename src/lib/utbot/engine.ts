import { Candle, UTBotSignal } from './types'

const KEY_VALUE = 1
const ATR_PERIOD = 10

function calculateATR(candles: Candle[], period: number): number[] {
  const trueRanges: number[] = []
  for (let i = 0; i < candles.length; i++) {
    if (i === 0) {
      trueRanges.push(candles[i].high - candles[i].low)
    } else {
      const tr = Math.max(
        candles[i].high - candles[i].low,
        Math.abs(candles[i].high - candles[i - 1].close),
        Math.abs(candles[i].low - candles[i - 1].close)
      )
      trueRanges.push(tr)
    }
  }

  const atr: number[] = []
  for (let i = 0; i < trueRanges.length; i++) {
    if (i < period - 1) {
      atr.push(0)
    } else if (i === period - 1) {
      const sum = trueRanges.slice(0, period).reduce((a, b) => a + b, 0)
      atr.push(sum / period)
    } else {
      atr.push((atr[i - 1] * (period - 1) + trueRanges[i]) / period)
    }
  }
  return atr
}

export function detectUTBotSignals(ticker: string, candles: Candle[]): UTBotSignal | null {
  if (candles.length < ATR_PERIOD + 2) return null

  const atr = calculateATR(candles, ATR_PERIOD)
  const trailingStops: number[] = new Array(candles.length).fill(0)
  const positions: number[] = new Array(candles.length).fill(0)

  for (let i = ATR_PERIOD; i < candles.length; i++) {
    const src = candles[i].close
    const srcPrev = candles[i - 1].close
    const nLoss = KEY_VALUE * atr[i]
    const prevStop = trailingStops[i - 1]

    if (src > prevStop && srcPrev > prevStop) {
      trailingStops[i] = Math.max(prevStop, src - nLoss)
    } else if (src < prevStop && srcPrev < prevStop) {
      trailingStops[i] = Math.min(prevStop, src + nLoss)
    } else if (src > prevStop) {
      trailingStops[i] = src - nLoss
    } else {
      trailingStops[i] = src + nLoss
    }

    if (srcPrev < trailingStops[i - 1] && src > trailingStops[i - 1]) {
      positions[i] = 1
    } else if (srcPrev > trailingStops[i - 1] && src < trailingStops[i - 1]) {
      positions[i] = -1
    } else {
      positions[i] = positions[i - 1]
    }
  }

  const lastIdx = candles.length - 1
  const prevIdx = lastIdx - 1

  const ema = candles[lastIdx].close
  const above = ema > trailingStops[lastIdx] && candles[prevIdx].close <= trailingStops[prevIdx]
  const isBuy = candles[lastIdx].close > trailingStops[lastIdx] && above

  if (isBuy) {
    return {
      ticker,
      signalType: 'BUY',
      signalPrice: candles[lastIdx].close,
      atrValue: atr[lastIdx],
      trailingStop: trailingStops[lastIdx],
      date: candles[lastIdx].date,
    }
  }

  return null
}
