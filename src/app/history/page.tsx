import { getDb } from '@/lib/db'

export const dynamic = 'force-dynamic'

async function getHistory() {
  try {
    const sql = getDb()
    const history = await sql`
      SELECT
        sc.week_code,
        sc.ran_at,
        sc.candidates,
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
      LIMIT 22
    `
    return history
  } catch {
    return []
  }
}

function calcReturn(entry: number, current: number | null): string {
  if (!current || !entry) return '-'
  const pct = ((current - entry) / entry) * 100
  return `${pct >= 0 ? '+' : ''}${pct.toFixed(1)}%`
}

export default async function HistoryPage() {
  const history = await getHistory()

  return (
    <div className="space-y-8">
      <header>
        <h2 className="text-3xl font-bold">Performance History</h2>
        <p className="text-gray-400 mt-2">Track record of weekly top 5 picks</p>
      </header>

      {history.length === 0 ? (
        <div className="text-center py-12 text-gray-500">
          <p>No history yet. Picks will appear here after the first weekly scan.</p>
        </div>
      ) : (
        <div className="space-y-6">
          {(history as any[]).map((week: any) => (
            <div key={week.week_code} className="bg-gray-900 border border-gray-800 rounded-lg overflow-hidden">
              <div className="px-5 py-3 bg-gray-800/50 flex justify-between items-center">
                <div>
                  <span className="font-bold text-emerald-400">{week.week_code}</span>
                  <span className="text-gray-500 text-sm ml-3">
                    {new Date(week.ran_at).toLocaleDateString()}
                  </span>
                </div>
                <span className="text-xs text-gray-500">{week.candidates} candidates screened</span>
              </div>
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-gray-500 text-xs border-b border-gray-800">
                    <th className="px-5 py-2 text-left">#</th>
                    <th className="px-5 py-2 text-left">Ticker</th>
                    <th className="px-5 py-2 text-right">Score</th>
                    <th className="px-5 py-2 text-right">Entry</th>
                    <th className="px-5 py-2 text-right">4W Return</th>
                    <th className="px-5 py-2 text-right">12W Return</th>
                  </tr>
                </thead>
                <tbody>
                  {(week.picks as any[]).map((pick: any) => (
                    <tr key={pick.ticker} className="border-b border-gray-800/50 hover:bg-gray-800/30">
                      <td className="px-5 py-2 text-gray-500">{pick.rank}</td>
                      <td className="px-5 py-2 font-medium">{pick.ticker}</td>
                      <td className="px-5 py-2 text-right text-emerald-400">{pick.score}</td>
                      <td className="px-5 py-2 text-right">${pick.price_at_signal?.toFixed(2)}</td>
                      <td className="px-5 py-2 text-right">
                        <span className={pick.price_4w && pick.price_4w > pick.price_at_signal ? 'text-emerald-400' : 'text-red-400'}>
                          {calcReturn(pick.price_at_signal, pick.price_4w)}
                        </span>
                      </td>
                      <td className="px-5 py-2 text-right">
                        <span className={pick.price_12w && pick.price_12w > pick.price_at_signal ? 'text-emerald-400' : 'text-red-400'}>
                          {calcReturn(pick.price_at_signal, pick.price_12w)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
