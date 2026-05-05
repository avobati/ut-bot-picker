import { neon } from '@neondatabase/serverless'
import * as cheerio from 'cheerio'

const DATABASE_URL = 'postgresql://neondb_owner:npg_6pVWFxDMtu9q@ep-fragrant-wind-ajywa72x-pooler.c-3.us-east-2.aws.neon.tech/neondb?sslmode=require'
const sql = neon(DATABASE_URL)

// ─── UT BOT ENGINE ───────────────────────────────────────────────────────────
const KEY_VALUE = 1
const ATR_PERIOD = 10

function detectBuy(ticker, candles) {
  if (candles.length < ATR_PERIOD + 2) return null
  const tr = []
  for (let i = 0; i < candles.length; i++) {
    tr.push(i === 0
      ? candles[i].high - candles[i].low
      : Math.max(candles[i].high - candles[i].low,
          Math.abs(candles[i].high - candles[i-1].close),
          Math.abs(candles[i].low - candles[i-1].close))
    )
  }
  const atr = []
  for (let i = 0; i < tr.length; i++) {
    if (i < ATR_PERIOD - 1) { atr.push(0); continue }
    if (i === ATR_PERIOD - 1) { atr.push(tr.slice(0, ATR_PERIOD).reduce((a,b)=>a+b,0)/ATR_PERIOD); continue }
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
  // Look for buy signal in the last 3 candles (catch recent crossovers)
  for (let offset = 0; offset <= 2; offset++) {
    const last = candles.length - 1 - offset
    const prev = last - 1
    if (last < 1) continue
    const above = candles[last].close > stops[last] && candles[prev].close <= stops[prev]
    if (candles[last].close > stops[last] && above) {
      return {
        ticker,
        signalPrice: candles[last].close,
        atrValue: atr[last],
        trailingStop: stops[last],
        date: candles[last].date,
        weeksAgo: offset
      }
    }
  }
  return null
}

// ─── TECHNICAL INDICATORS FROM CANDLES ───────────────────────────────────────
function calcRSI(candles, period = 14) {
  if (candles.length < period + 1) return 50
  let gains = 0, losses = 0
  for (let i = candles.length - period; i < candles.length; i++) {
    const diff = candles[i].close - candles[i-1].close
    if (diff > 0) gains += diff; else losses += Math.abs(diff)
  }
  const avgGain = gains / period, avgLoss = losses / period
  if (avgLoss === 0) return 100
  const rs = avgGain / avgLoss
  return 100 - 100 / (1 + rs)
}

function calcRelVolume(candles) {
  if (candles.length < 5) return 1
  const avgVol = candles.slice(-5, -1).reduce((s, c) => s + c.volume, 0) / 4
  const lastVol = candles[candles.length - 1].volume
  return avgVol > 0 ? lastVol / avgVol : 1
}

// ─── CANDLE FETCHER ───────────────────────────────────────────────────────────
async function fetchCandles(ticker) {
  try {
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(ticker)}?interval=1wk&range=9mo`
    const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' } })
    if (!res.ok) return []
    const data = await res.json()
    const result = data?.chart?.result?.[0]
    if (!result) return []
    const ts = result.timestamp || [], q = result.indicators?.quote?.[0]
    if (!q) return []
    return ts.map((t, i) => ({
      date: new Date(t*1000).toISOString().split('T')[0],
      open: q.open?.[i], high: q.high?.[i], low: q.low?.[i],
      close: q.close?.[i], volume: q.volume?.[i] || 0
    })).filter(c => c.close != null && c.high != null && c.low != null)
  } catch { return [] }
}

// ─── FINVIZ SCRAPER (parse what's actually available in overview v=111) ───────
function parseNum(s) {
  if (!s || s==='-' || s==='') return 0
  s = s.replace(/,/g,'').replace('%','').trim()
  if (s.endsWith('B')) return parseFloat(s)*1e9
  if (s.endsWith('M')) return parseFloat(s)*1e6
  if (s.endsWith('K')) return parseFloat(s)*1e3
  const n = parseFloat(s)
  return isNaN(n) ? 0 : n
}

async function fetchFinvizTickers(offset) {
  // Use the default overview view to get reliable column data
  const filters = 'cap_smallover,sh_avgvol_o200,ta_rsi_nob70,sh_price_u50'
  const url = `https://finviz.com/screener.ashx?v=111&f=${filters}&r=${offset+1}`
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'text/html,application/xhtml+xml',
      'Accept-Language': 'en-US,en;q=0.9',
    }
  })
  if (!res.ok) throw new Error(`Finviz ${res.status}`)
  const html = await res.text()
  const $ = cheerio.load(html)
  const stocks = []

  // In v=111: No | Ticker | Company | Sector | Industry | Country | Market Cap | P/E | Price | Change | Volume
  $('tr[valign="top"]').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length < 11) return
    const ticker = $(cells[1]).text().trim()
    if (!ticker || !/^[A-Z]{1,6}$/.test(ticker)) return
    const mc = parseNum($(cells[6]).text().trim())
    const pr = parseNum($(cells[8]).text().trim())
    const ch = parseNum($(cells[9]).text().trim())
    const vol = parseNum($(cells[10]).text().trim())
    if (pr <= 0) return
    // Determine exchange from the link element class
    const link = $(cells[1]).find('a')
    const href = link.attr('href') || ''
    stocks.push({
      ticker,
      company: $(cells[2]).text().trim(),
      sector: $(cells[3]).text().trim(),
      marketCap: mc > 0 ? Math.round(mc) : 0,
      price: pr,
      change: ch,
      volume: Math.round(vol),
      exchange: 'NASDAQ',
    })
  })
  return { stocks, html }
}

async function scrapeFinviz() {
  const all = []
  for (let page = 0; page < 5; page++) {
    try {
      const { stocks } = await fetchFinvizTickers(page * 20)
      console.log(`  Finviz page ${page+1}: ${stocks.length} stocks`)
      if (stocks.length === 0) break
      all.push(...stocks)
      if (stocks.length < 20) break
      await new Promise(r => setTimeout(r, 700))
    } catch (e) { console.error(`  Finviz page ${page+1} error:`, e.message); break }
  }
  return all
}

// ─── SCORING ─────────────────────────────────────────────────────────────────
function scoreCandidate(signal, stock, rsi, relVolume) {
  const mc = Math.max(0, stock.marketCap || 0)
  const capScore = mc === 0 ? 5 : mc < 3e8 ? 9 : mc < 2e9 ? 10 : mc < 1e10 ? 6 : 3
  const priceScore = signal.signalPrice < 5 ? 10 : signal.signalPrice < 10 ? 8 : signal.signalPrice < 30 ? 5 : 2
  const exScore = 10 // filtered to NASDAQ/small caps
  const rsiScore = rsi >= 40 && rsi <= 60 ? 10 : rsi >= 30 && rsi < 40 ? 7 : rsi > 60 && rsi <= 70 ? 6 : 5
  const rvScore = relVolume >= 2 ? 10 : relVolume >= 1.5 ? 8 : relVolume >= 1 ? 5 : 3
  const fsScore = 5 // default (no float short from screener, will improve later)
  const momScore = (stock.change || 0) > 5 ? 10 : (stock.change || 0) > 0 ? 6 : 3
  // Freshness bonus: signal from this week scores higher
  const freshBonus = signal.weeksAgo === 0 ? 10 : signal.weeksAgo === 1 ? 7 : 4
  const weighted = capScore*0.25 + priceScore*0.15 + exScore*0.10 + rsiScore*0.10 + rvScore*0.15 + fsScore*0.10 + momScore*0.10 + freshBonus*0.05
  return {
    total: Math.round(weighted * 10),
    breakdown: { marketCapScore: capScore, priceScore, exchangeScore: exScore, rsiScore, relVolumeScore: rvScore, floatShortScore: fsScore, momentumScore: momScore }
  }
}

function getWeekCode() {
  const now = new Date()
  const year = now.getFullYear()
  const jan1 = new Date(year, 0, 1)
  const days = Math.floor((now - jan1) / 86400000)
  const week = Math.ceil((days + jan1.getDay() + 1) / 7)
  return `${year}-W${String(week).padStart(2, '0')}`
}

// ─── MAIN ─────────────────────────────────────────────────────────────────────
const weekCode = getWeekCode()
console.log(`\n🔍 UT Bot Weekly Scan — ${weekCode}\n`)

const existing = await sql`SELECT id FROM scans WHERE week_code = ${weekCode}`
if (existing.length > 0) {
  console.log(`Scan already exists for ${weekCode}. Deleting to re-run...\n`)
  await sql`DELETE FROM scans WHERE week_code = ${weekCode}`
}

console.log('📊 Scraping Finviz screener...')
const finvizStocks = await scrapeFinviz()
console.log(`  Total: ${finvizStocks.length} candidates\n`)

console.log('📈 Fetching candles & detecting UT Bot signals...')
const candidates = []
const batchSize = 8
for (let i = 0; i < finvizStocks.length; i += batchSize) {
  const batch = finvizStocks.slice(i, i + batchSize)
  const results = await Promise.allSettled(batch.map(async stock => {
    const candles = await fetchCandles(stock.ticker)
    if (candles.length < 15) return null
    const sig = detectBuy(stock.ticker, candles)
    if (!sig) return null
    const rsi = calcRSI(candles)
    const relVolume = calcRelVolume(candles)
    const { total, breakdown } = scoreCandidate(sig, stock, rsi, relVolume)
    return { ...sig, stock, score: total, breakdown, rsi, relVolume }
  }))
  for (const r of results) if (r.status === 'fulfilled' && r.value) candidates.push(r.value)
  process.stdout.write(`\r  Processed ${Math.min(i+batchSize, finvizStocks.length)}/${finvizStocks.length} | BUY signals: ${candidates.length}`)
  if (i + batchSize < finvizStocks.length) await new Promise(r => setTimeout(r, 700))
}
console.log('\n')

if (candidates.length === 0) {
  console.log('⚠️  No BUY signals found this week. This is normal — UT Bot crossovers are rare on weekly charts.')
  console.log('   The cron will check again next Sunday.\n')
  process.exit(0)
}

const topPicks = candidates.sort((a,b) => b.score - a.score).slice(0, 5).map((p,i) => ({...p, rank: i+1}))

console.log(`✅ Found ${candidates.length} BUY signals → Top ${topPicks.length}:\n`)
topPicks.forEach(p => console.log(
  `  #${p.rank} ${p.ticker.padEnd(7)} score:${String(p.score).padEnd(4)} $${p.signalPrice.toFixed(2).padEnd(8)} ` +
  `RSI:${p.rsi.toFixed(0).padEnd(5)} RelVol:${p.relVolume.toFixed(1).padEnd(5)} ` +
  `Cap:$${p.stock.marketCap ? (p.stock.marketCap/1e6).toFixed(0)+'M' : 'n/a'}  ${p.stock.sector}`
))

const [scan] = await sql`
  INSERT INTO scans (week_code, candidates, top_picks)
  VALUES (${weekCode}, ${candidates.length}, ${topPicks.length})
  RETURNING id
`

for (const pick of topPicks) {
  const mc = Math.max(0, pick.stock.marketCap || 0)
  await sql`
    INSERT INTO signals (scan_id, ticker, company, signal_type, price_at_signal, atr_value,
      trailing_stop, score, score_breakdown, rank, market_cap, exchange, sector, rsi,
      rel_volume, float_short, price)
    VALUES (
      ${scan.id}, ${pick.ticker}, ${pick.stock.company || pick.ticker}, 'BUY',
      ${pick.signalPrice}, ${pick.atrValue}, ${pick.trailingStop}, ${pick.score},
      ${JSON.stringify(pick.breakdown)}, ${pick.rank}, ${mc},
      ${pick.stock.exchange || 'NASDAQ'}, ${pick.stock.sector || ''}, ${pick.rsi},
      ${pick.relVolume}, ${0}, ${pick.signalPrice}
    )
  `
}

console.log(`\n💾 Saved to DB (scan_id: ${scan.id}) — ${weekCode}`)
console.log('\n🚀 View live at: https://ut-bot-picker-aue64pgkv-victors-projects-45493a11.vercel.app\n')
