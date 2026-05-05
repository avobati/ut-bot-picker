import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export const maxDuration = 60
export const dynamic = 'force-dynamic'

async function fetchCurrentPrice(ticker: string): Promise<number | null> {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1d&range=5d`
    const res = await fetch(url, {
      headers: { 'User-Agent': 'Mozilla/5.0' },
    })
    if (!res.ok) return null
    const data = await res.json()
    const closes = data?.chart?.result?.[0]?.indicators?.quote?.[0]?.close
    if (!closes) return null
    // Last non-null close
    for (let i = closes.length - 1; i >= 0; i--) {
      if (closes[i] != null) return closes[i]
    }
    return null
  } catch {
    return null
  }
}

function weeksAgoDate(weeks: number): Date {
  const d = new Date()
  d.setDate(d.getDate() - weeks * 7)
  return d
}

export async function GET(req: NextRequest) {
  const authHeader = req.headers.get('authorization')
  if (authHeader !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const sql = getDb()
  const now = new Date()
  const updated: string[] = []

  // Find signals that need price updates (1w, 2w, 4w, 12w)
  const targets = [
    { weeks: 1, col: 'price_1w' },
    { weeks: 2, col: 'price_2w' },
    { weeks: 4, col: 'price_4w' },
    { weeks: 12, col: 'price_12w' },
  ]

  for (const { weeks, col } of targets) {
    const cutoff = weeksAgoDate(weeks)
    // Find signals that are old enough for this update but don't have it yet
    const signals = await sql`
      SELECT s.id, s.ticker
      FROM signals s
      JOIN scans sc ON sc.id = s.scan_id
      WHERE sc.ran_at <= ${cutoff.toISOString()}
        AND s.${sql(col)} IS NULL
        AND s.rank IS NOT NULL
      LIMIT 20
    `

    for (const signal of signals) {
      const price = await fetchCurrentPrice(signal.ticker)
      if (price) {
        await sql`UPDATE signals SET ${sql(col)} = ${price} WHERE id = ${signal.id}`
        updated.push(`${signal.ticker}:${col}=${price}`)
      }
    }
  }

  return NextResponse.json({ updated: updated.length, details: updated })
}
