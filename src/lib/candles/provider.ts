import { Candle } from '../utbot/types'

export async function fetchWeeklyCandles(ticker: string): Promise<Candle[]> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1wk&range=6mo`

  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
    },
  })

  if (!res.ok) return []

  const data = await res.json()
  const result = data?.chart?.result?.[0]
  if (!result) return []

  const timestamps = result.timestamp || []
  const quote = result.indicators?.quote?.[0]
  if (!quote) return []

  const candles: Candle[] = []
  for (let i = 0; i < timestamps.length; i++) {
    const open = quote.open?.[i]
    const high = quote.high?.[i]
    const low = quote.low?.[i]
    const close = quote.close?.[i]
    const volume = quote.volume?.[i]

    if (open == null || high == null || low == null || close == null) continue

    candles.push({
      date: new Date(timestamps[i] * 1000).toISOString().split('T')[0],
      open,
      high,
      low,
      close,
      volume: volume || 0,
    })
  }

  return candles
}
