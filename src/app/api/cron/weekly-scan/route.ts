import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import * as cheerio from 'cheerio'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

const KEY_VALUE = 1
const ATR_PERIOD = 10

// ─── UT BOT ENGINE ───────────────────────────────────────────────────────────
function detectBuy(ticker: string, candles: { date: string; open: number; high: number; low: number; close: number; volume: number }[]) {
  if (candles.length < ATR_PERIOD + 2) return null
  const tr: number[] = []
  for (let i = 0; i < candles.length; i++) {
    tr.push(i === 0
      ? candles[i].high - candles[i].low
      : Math.max(candles[i].high - candles[i].low,
          Math.abs(candles[i].high - candles[i-1].close),
          Math.abs(candles[i].low - candles[i-1].close))
    )
  }
  const atr: number[] = []
  for (let i = 0; i < tr.length; i++) {
    if (i < ATR_PERIOD - 1) { atr.push(0); continue }
    if (i === ATR_PERIOD - 1) { atr.push(tr.slice(0, ATR_PERIOD).reduce((a, b) => a + b, 0) / ATR_PERIOD); continue }
    atr.push((atr[i-1] * (ATR_PERIOD - 1) + tr[i]) / ATR_PERIOD)
  }
  const stops = new Array(candles.length).fill(0)
  for (let i = ATR_PERIOD; i < candles.length; i++) {
    const src = candles[i].close, srcPrev = candles[i-1].close
    const nLoss = KEY_VALUE * atr[i], prev = stops[i-1]
    if (src > prev && srcPrev > prev) stops[i] = Math.max(prev, src - nLoss)
    else if (src < prev && srcPrev < prev) stops[i] = Math.min(prev, src + nLoss)
    else if (src > prev) stops[i] = src - nLoss
    else stops[i] = src + nLoss
  }
  // Check last 3 candles for buy crossover
  for (let offset = 0; offset <= 2; offset++) {
    const last = candles.length - 1 - offset
    const prev = last - 1
    if (last < 1) continue
    const above = candles[last].close > stops[last] && candles[prev].close <= stops[prev]
    if (candles[last].close > stops[last] && above) {
      return { ticker, signalPrice: candles[last].close, atrValue: atr[last], trailingStop: stops[last], date: candles[last].date, weeksAgo: offset }
    }
  }
  return null
}

function calcRSI(candles: { close: number }[], period = 14): number {
  if (candles.length < period + 1) return 50
  let gains = 0, losses = 0
  for (let i = candles.length - period; i < candles.length; i++) {
    const diff = candles[i].close - candles[i-1].close
    if (diff > 0) gains += diff; else losses += Math.abs(diff)
  }
  const avgGain = gains / period, avgLoss = losses / period
  if (avgLoss === 0) return 100
  return 100 - 100 / (1 + avgGain / avgLoss)
}

function calcRelVolume(candles: { volume: number }[]): number {
  if (candles.length < 5) return 1
  const avgVol = candles.slice(-5, -1).reduce((s, c) => s + c.volume, 0) / 4
  return avgVol > 0 ? candles[candles.length - 1].volume / avgVol : 1
}

// ─── CANDLE FETCHER ───────────────────────────────────────────────────────────
async function fetchCandles(ticker: string) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1wk&range=9mo`
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
    if (!res.ok) return []
    const data = await res.json()
    const result = data?.chart?.result?.[0]
    if (!result) return []
    const ts = result.timestamp || [], q = result.indicators?.quote?.[0]
    if (!q) return []
    return (ts as number[]).map((t, i) => ({
      date: new Date(t * 1000).toISOString().split('T')[0],
      open: q.open?.[i] ?? null, high: q.high?.[i] ?? null,
      low: q.low?.[i] ?? null, close: q.close?.[i] ?? null,
      volume: q.volume?.[i] ?? 0,
    })).filter((c): c is typeof c & { close: number; high: number; low: number; open: number } =>
      c.close != null && c.high != null && c.low != null
    )
  } catch { return [] }
}

// ─── FINVIZ SCRAPER ───────────────────────────────────────────────────────────
function parseNum(s: string): number {
  if (!s || s === '-') return 0
  s = s.replace(/,/g, '').replace('%', '').trim()
  if (s.endsWith('B')) return parseFloat(s) * 1e9
  if (s.endsWith('M')) return parseFloat(s) * 1e6
  if (s.endsWith('K')) return parseFloat(s) * 1e3
  return parseFloat(s) || 0
}

async function scrapeFinviz() {
  const all: { ticker: string; company: string; sector: string; marketCap: number; price: number; change: number; volume: number; exchange: string }[] = []
  const filters = 'cap_smallover,sh_avgvol_o200,ta_rsi_nob70,sh_price_u50'

  for (let page = 0; page < 5; page++) {
    try {
      const url = `https://finviz.com/screener.ashx?v=111&f=${filters}&r=${page * 20 + 1}`
      const res = await fetch(url, {
        headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36', 'Accept': 'text/html' },
      })
      if (!res.ok) break
      const html = await res.text()
      const $ = cheerio.load(html)
      const pageStocks: typeof all = []

      $('tr[valign="top"]').each((_, row) => {
        const cells = $(row).find('td')
        if (cells.length < 11) return
        const ticker = $(cells[1]).text().trim()
        if (!ticker || !/^[A-Z]{1,6}$/.test(ticker)) return
        const mc = Math.max(0, Math.round(parseNum($(cells[6]).text().trim())))
        const pr = parseNum($(cells[8]).text().trim())
        if (pr <= 0) return
        pageStocks.push({
          ticker,
          company: $(cells[2]).text().trim(),
          sector: $(cells[3]).text().trim(),
          marketCap: mc,
          price: pr,
          change: parseNum($(cells[9]).text().trim()),
          volume: Math.max(0, Math.round(parseNum($(cells[10]).text().trim()))),
          exchange: 'NASDAQ',
        })
      })

      if (pageStocks.length === 0) break
      all.push(...pageStocks)
      if (pageStocks.length < 20) break
      await new Promise(r => setTimeout(r, 700))
    } catch {
      break
    }
  }
  return all
}

// ─── SCORING ─────────────────────────────────────────────────────────────────
function score(signal: { signalPrice: number; weeksAgo: number }, stock: { marketCap: number; change: number }, rsi: number, relVolume: number) {
  const mc = stock.marketCap || 0
  const capScore = mc === 0 ? 5 : mc < 3e8 ? 9 : mc < 2e9 ? 10 : mc < 1e10 ? 6 : 3
  const priceScore = signal.signalPrice < 5 ? 10 : signal.signalPrice < 10 ? 8 : signal.signalPrice < 30 ? 5 : 2
  const rsiScore = rsi >= 40 && rsi <= 60 ? 10 : rsi >= 30 ? 7 : rsi > 60 && rsi <= 70 ? 6 : 5
  const rvScore = relVolume >= 2 ? 10 : relVolume >= 1.5 ? 8 : relVolume >= 1 ? 5 : 3
  const momScore = (stock.change || 0) > 5 ? 10 : (stock.change || 0) > 0 ? 6 : 3
  const freshScore = signal.weeksAgo === 0 ? 10 : signal.weeksAgo === 1 ? 7 : 4
  const weighted = capScore * 0.25 + priceScore * 0.15 + 10 * 0.10 + rsiScore * 0.10 + rvScore * 0.15 + 5 * 0.10 + momScore * 0.10 + freshScore * 0.05
  return {
    total: Math.round(weighted * 10),
    breakdown: { marketCapScore: capScore, priceScore, exchangeScore: 10, rsiScore, relVolumeScore: rvScore, floatShortScore: 5, momentumScore: momScore },
  }
}

function getWeekCode(): string {
  const now = new Date()
  const year = now.getFullYear()
  const jan1 = new Date(year, 0, 1)
  const days = Math.floor((now.getTime() - jan1.getTime()) / 86400000)
  const week = Math.ceil((days + jan1.getDay() + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

// ─── HANDLER ─────────────────────────────────────────────────────────────────
export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const sql = getDb()
  const weekCode = getWeekCode()

  const existing = await sql`SELECT id FROM scans WHERE week_code = ${weekCode}`
  if (existing.length > 0) {
    return NextResponse.json({ message: `Scan already ran for ${weekCode}` })
  }

  const finvizStocks = await scrapeFinviz()
  const candidates: { ticker: string; company: string; sector: string; marketCap: number; change: number; exchange: string; signalPrice: number; atrValue: number; trailingStop: number; date: string; weeksAgo: number; score: number; breakdown: object; rsi: number; relVolume: number }[] = []

  const batchSize = 8
  for (let i = 0; i < finvizStocks.length; i += batchSize) {
    const batch = finvizStocks.slice(i, i + batchSize)
    const results = await Promise.allSettled(
      batch.map(async (stock) => {
        const candles = await fetchCandles(stock.ticker)
        if (candles.length < 15) return null
        const sig = detectBuy(stock.ticker, candles)
        if (!sig) return null
        const rsi = calcRSI(candles)
        const relVolume = calcRelVolume(candles)
        const { total, breakdown } = score(sig, stock, rsi, relVolume)
        return { ...sig, stock, score: total, breakdown, rsi, relVolume }
      })
    )
    for (const r of results) {
      if (r.status === 'fulfilled' && r.value) {
        const v = r.value
        candidates.push({
          ticker: v.ticker,
          company: v.stock.company,
          sector: v.stock.sector,
          marketCap: v.stock.marketCap,
          change: v.stock.change,
          exchange: v.stock.exchange,
          signalPrice: v.signalPrice,
          atrValue: v.atrValue,
          trailingStop: v.trailingStop,
          date: v.date,
          weeksAgo: v.weeksAgo,
          score: v.score,
          breakdown: v.breakdown,
          rsi: v.rsi,
          relVolume: v.relVolume,
        })
      }
    }
    if (i + batchSize < finvizStocks.length) await new Promise(r => setTimeout(r, 700))
  }

  const topPicks = candidates.sort((a, b) => b.score - a.score).slice(0, 5).map((p, i) => ({ ...p, rank: i + 1 }))

  if (topPicks.length === 0) {
    return NextResponse.json({ weekCode, message: 'No signals this week', candidates: 0 })
  }

  const [scan] = await sql`
    INSERT INTO scans (week_code, candidates, top_picks)
    VALUES (${weekCode}, ${candidates.length}, ${topPicks.length})
    RETURNING id
  `

  for (const pick of topPicks) {
    await sql`
      INSERT INTO signals (scan_id, ticker, company, signal_type, price_at_signal, atr_value,
        trailing_stop, score, score_breakdown, rank, market_cap, exchange, sector, rsi,
        rel_volume, float_short, price)
      VALUES (
        ${scan.id}, ${pick.ticker}, ${pick.company}, 'BUY', ${pick.signalPrice}, ${pick.atrValue},
        ${pick.trailingStop}, ${pick.score}, ${JSON.stringify(pick.breakdown)}, ${pick.rank},
        ${pick.marketCap}, ${pick.exchange}, ${pick.sector}, ${pick.rsi},
        ${pick.relVolume}, ${0}, ${pick.signalPrice}
      )
    `
  }

  return NextResponse.json({
    weekCode,
    candidates: candidates.length,
    topPicks: topPicks.map(p => ({ rank: p.rank, ticker: p.ticker, score: p.score, price: p.signalPrice })),
  })
}
