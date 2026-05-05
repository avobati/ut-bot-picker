'use client'

interface Pick {
  ticker: string
  company: string
  rank: number
  score: number
  price_at_signal: number
  price: number
  exchange: string
  sector: string
  rsi: number
  rel_volume: number
  float_short: number
  market_cap: number
  score_breakdown: {
    marketCapScore: number
    priceScore: number
    exchangeScore: number
    rsiScore: number
    relVolumeScore: number
    floatShortScore: number
    momentumScore: number
  }
}

function formatMarketCap(cap: number): string {
  if (cap >= 1_000_000_000) return `$${(cap / 1_000_000_000).toFixed(1)}B`
  if (cap >= 1_000_000) return `$${(cap / 1_000_000).toFixed(0)}M`
  return `$${cap}`
}

function ScoreBar({ label, value, max = 10 }: { label: string; value: number; max?: number }) {
  const pct = (value / max) * 100
  return (
    <div className="flex items-center gap-2 text-xs">
      <span className="w-16 text-gray-400">{label}</span>
      <div className="flex-1 h-2 bg-gray-700 rounded-full overflow-hidden">
        <div
          className="h-full bg-emerald-500 rounded-full"
          style={{ width: `${pct}%` }}
        />
      </div>
      <span className="w-6 text-right text-gray-300">{value}</span>
    </div>
  )
}

export function PicksTable({ picks }: { picks: Pick[] }) {
  if (!picks || picks.length === 0) {
    return (
      <div className="text-center py-12 text-gray-500">
        <p className="text-lg">No picks yet</p>
        <p className="text-sm mt-2">Run the weekly scan to generate picks</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {picks.map((pick) => (
        <div
          key={pick.ticker}
          className="bg-gray-900 border border-gray-800 rounded-lg p-5 hover:border-emerald-800 transition-colors"
        >
          <div className="flex items-start justify-between">
            <div className="flex items-center gap-3">
              <span className="flex items-center justify-center w-8 h-8 rounded-full bg-emerald-900 text-emerald-300 font-bold text-sm">
                #{pick.rank}
              </span>
              <div>
                <h3 className="font-bold text-lg">{pick.ticker}</h3>
                <p className="text-sm text-gray-400">{pick.company}</p>
              </div>
            </div>
            <div className="text-right">
              <div className="text-2xl font-bold text-emerald-400">{pick.score}</div>
              <div className="text-xs text-gray-500">score / 100</div>
            </div>
          </div>

          <div className="mt-4 grid grid-cols-2 md:grid-cols-4 gap-3 text-sm">
            <div>
              <span className="text-gray-500">Price</span>
              <p className="font-medium">${pick.price_at_signal?.toFixed(2)}</p>
            </div>
            <div>
              <span className="text-gray-500">Exchange</span>
              <p className="font-medium">{pick.exchange}</p>
            </div>
            <div>
              <span className="text-gray-500">Market Cap</span>
              <p className="font-medium">{formatMarketCap(pick.market_cap)}</p>
            </div>
            <div>
              <span className="text-gray-500">RSI</span>
              <p className="font-medium">{pick.rsi?.toFixed(1)}</p>
            </div>
          </div>

          {pick.score_breakdown && (
            <div className="mt-4 space-y-1.5">
              <ScoreBar label="Mkt Cap" value={pick.score_breakdown.marketCapScore} />
              <ScoreBar label="Price" value={pick.score_breakdown.priceScore} />
              <ScoreBar label="Exchange" value={pick.score_breakdown.exchangeScore} />
              <ScoreBar label="RSI" value={pick.score_breakdown.rsiScore} />
              <ScoreBar label="Rel Vol" value={pick.score_breakdown.relVolumeScore} />
              <ScoreBar label="Short %" value={pick.score_breakdown.floatShortScore} />
              <ScoreBar label="Momentum" value={pick.score_breakdown.momentumScore} />
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
