import { NextRequest, NextResponse } from 'next/server'
import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

export async function GET(req: NextRequest) {
  const sql = getDb()
  const { searchParams } = new URL(req.url)
  const week = searchParams.get('week')

  try {
    if (week) {
      const picks = await sql`
        SELECT s.*, sc.week_code, sc.ran_at
        FROM signals s
        JOIN scans sc ON sc.id = s.scan_id
        WHERE sc.week_code = ${week}
        ORDER BY s.rank ASC
      `
      return NextResponse.json({ week, picks })
    }

    const latestScan = await sql`
      SELECT * FROM scans ORDER BY ran_at DESC LIMIT 1
    `

    if (latestScan.length === 0) {
      return NextResponse.json({ picks: [], message: 'No scans yet' })
    }

    const picks = await sql`
      SELECT * FROM signals
      WHERE scan_id = ${latestScan[0].id}
      ORDER BY rank ASC
    `

    const history = await sql`
      SELECT sc.week_code, sc.ran_at, sc.candidates,
        json_agg(json_build_object(
          'ticker', s.ticker,
          'rank', s.rank,
          'score', s.score,
          'price_at_signal', s.price_at_signal,
          'price_4w', s.price_4w,
          'price_12w', s.price_12w
        ) ORDER BY s.rank) as picks
      FROM scans sc
      JOIN signals s ON s.scan_id = sc.id
      GROUP BY sc.id
      ORDER BY sc.ran_at DESC
      LIMIT 12
    `

    return NextResponse.json({
      currentWeek: latestScan[0].week_code,
      scanDate: latestScan[0].ran_at,
      candidates: latestScan[0].candidates,
      picks,
      history,
    })
  } catch (error) {
    console.error('Picks API error:', error)
    return NextResponse.json({ error: 'Failed to fetch picks' }, { status: 500 })
  }
}
