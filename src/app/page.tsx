import { getDb } from '@/lib/db'
import { PicksTable } from '@/components/PicksTable'

export const dynamic = 'force-dynamic'

async function getLatestPicks() {
  try {
    const sql = getDb()
    const latestScan = await sql`SELECT * FROM scans ORDER BY ran_at DESC LIMIT 1`
    if (latestScan.length === 0) return { scan: null, picks: [] }

    const picks = await sql`
      SELECT * FROM signals WHERE scan_id = ${latestScan[0].id} ORDER BY rank ASC
    `
    return { scan: latestScan[0], picks }
  } catch {
    return { scan: null, picks: [] }
  }
}

export default async function Dashboard() {
  const { scan, picks } = await getLatestPicks()

  return (
    <div className="space-y-8">
      <header className="space-y-2">
        <h2 className="text-3xl font-bold">Weekly Top 5 Picks</h2>
        <p className="text-gray-400">
          UT Bot Alert signals scored by market cap, price level, exchange, RSI, volume, and short interest
        </p>
      </header>

      {scan && (
        <div className="flex gap-6 text-sm bg-gray-900 border border-gray-800 rounded-lg p-4">
          <div>
            <span className="text-gray-500">Week</span>
            <p className="font-medium text-emerald-400">{scan.week_code}</p>
          </div>
          <div>
            <span className="text-gray-500">Scanned</span>
            <p className="font-medium">{new Date(scan.ran_at).toLocaleDateString()}</p>
          </div>
          <div>
            <span className="text-gray-500">Candidates</span>
            <p className="font-medium">{scan.candidates} signals</p>
          </div>
        </div>
      )}

      <PicksTable picks={picks as any} />

      <section className="mt-12 bg-gray-900 border border-gray-800 rounded-lg p-6">
        <h3 className="text-lg font-bold mb-4">Scoring Model</h3>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-400">Market Cap (Small cap preferred)</span>
              <span className="text-emerald-400 font-medium">25%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Price Level (Under $10 preferred)</span>
              <span className="text-emerald-400 font-medium">15%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Exchange (NASDAQ preferred)</span>
              <span className="text-emerald-400 font-medium">15%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Relative Volume (High preferred)</span>
              <span className="text-emerald-400 font-medium">15%</span>
            </div>
          </div>
          <div className="space-y-2">
            <div className="flex justify-between">
              <span className="text-gray-400">RSI (40-60 sweet spot)</span>
              <span className="text-emerald-400 font-medium">10%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Float Short (High squeeze potential)</span>
              <span className="text-emerald-400 font-medium">10%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-400">Momentum (Recent performance)</span>
              <span className="text-emerald-400 font-medium">10%</span>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}
