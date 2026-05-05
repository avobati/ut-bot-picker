import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'
import { scrapeFinvizScreener } from '@/lib/finviz/scraper'
import { fetchWeeklyCandles } from '@/lib/candles/provider'
import { detectUTBotSignals } from '@/lib/utbot/engine'
import { scoreCandidate, rankCandidates } from '@/lib/scoring/model'

export const maxDuration = 60

function getWeekCode(): string {
  const now = new Date()
  const year = now.getFullYear()
  const startOfYear = new Date(year, 0, 1)
  const days = Math.floor((now.getTime() - startOfYear.getTime()) / 86400000)
  const week = Math.ceil((days + startOfYear.getDay() + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

async function delay(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms))
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  try {
    const sql = getDb()
    const weekCode = getWeekCode()

    const existing = await sql`SELECT id FROM scans WHERE week_code = ${weekCode}`
    if (existing.length > 0) {
      return NextResponse.json({ message: `Scan already exists for ${weekCode}` })
    }

    console.log(`[${weekCode}] Starting weekly scan...`)

    const finvizStocks = await scrapeFinvizScreener()
    console.log(`[${weekCode}] Finviz returned ${finvizStocks.length} candidates`)

    const signals = []
    const batchSize = 10

    for (let i = 0; i < finvizStocks.length; i += batchSize) {
      const batch = finvizStocks.slice(i, i + batchSize)
      const results = await Promise.allSettled(
        batch.map(async (stock) => {
          const candles = await fetchWeeklyCandles(stock.ticker)
          const signal = detectUTBotSignals(stock.ticker, candles)
          if (signal) {
            return scoreCandidate(signal, stock)
          }
          return null
        })
      )

      for (const result of results) {
        if (result.status === 'fulfilled' && result.value) {
          signals.push(result.value)
        }
      }

      if (i + batchSize < finvizStocks.length) {
        await delay(1000)
      }
    }

    console.log(`[${weekCode}] Found ${signals.length} buy signals`)

    const topPicks = rankCandidates(signals, 5)

    const [scan] = await sql`
      INSERT INTO scans (week_code, candidates, top_picks)
      VALUES (${weekCode}, ${signals.length}, ${topPicks.length})
      RETURNING id
    `

    for (const pick of topPicks) {
      await sql`
        INSERT INTO signals (
          scan_id, ticker, company, signal_type, price_at_signal,
          atr_value, trailing_stop, score, score_breakdown, rank,
          market_cap, exchange, sector, rsi, rel_volume, float_short, price
        ) VALUES (
          ${scan.id}, ${pick.ticker}, ${pick.company}, 'BUY', ${pick.signalPrice},
          ${pick.atrValue}, ${pick.trailingStop}, ${pick.score}, ${JSON.stringify(pick.breakdown)}, ${pick.rank},
          ${pick.marketCap}, ${pick.exchange}, ${pick.sector}, ${pick.rsi}, ${pick.relVolume}, ${pick.floatShort}, ${pick.price}
        )
      `
    }

    console.log(`[${weekCode}] Scan complete. Top picks: ${topPicks.map(p => p.ticker).join(', ')}`)

    return NextResponse.json({
      weekCode,
      candidates: signals.length,
      topPicks: topPicks.map(p => ({
        rank: p.rank,
        ticker: p.ticker,
        score: p.score,
        price: p.price,
      })),
    })
  } catch (error) {
    console.error('Weekly scan error:', error)
    return NextResponse.json({ error: 'Scan failed', details: String(error) }, { status: 500 })
  }
}
