import * as cheerio from 'cheerio'
import { FinvizStock } from './types'

const BASE_URL = 'https://finviz.com/screener.ashx'

const FILTERS = [
  'cap_smallover',
  'sh_avgvol_o200',
  'ta_rsi_nob70',
  'sh_price_u50',
].join(',')

function parseNumber(str: string): number {
  if (!str || str === '-') return 0
  str = str.replace(/,/g, '').replace('%', '')
  if (str.endsWith('B')) return parseFloat(str) * 1_000_000_000
  if (str.endsWith('M')) return parseFloat(str) * 1_000_000
  if (str.endsWith('K')) return parseFloat(str) * 1_000
  return parseFloat(str) || 0
}

function parseExchange(ticker: string, overview: string): string {
  if (overview.includes('NASDAQ')) return 'NASDAQ'
  if (overview.includes('NYSE')) return 'NYSE'
  if (overview.includes('AMEX')) return 'AMEX'
  return 'OTHER'
}

async function fetchPage(offset: number): Promise<string> {
  const url = `${BASE_URL}?v=171&f=${FILTERS}&r=${offset + 1}`
  const res = await fetch(url, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      'Accept': 'text/html,application/xhtml+xml',
    },
  })
  if (!res.ok) throw new Error(`Finviz fetch failed: ${res.status}`)
  return res.text()
}

function parseScreenerPage(html: string): FinvizStock[] {
  const $ = cheerio.load(html)
  const stocks: FinvizStock[] = []

  const rows = $('table.screener_table tr[valign="top"], table[id="screener-views-table"] tr')

  $('tr.styled-row, tr[valign="top"]').each((_, row) => {
    const cells = $(row).find('td')
    if (cells.length < 18) return

    const ticker = $(cells[1]).text().trim()
    if (!ticker || ticker === 'Ticker') return

    const stock: FinvizStock = {
      ticker,
      company: $(cells[2]).text().trim(),
      sector: $(cells[3]).text().trim(),
      industry: $(cells[4]).text().trim(),
      country: $(cells[5]).text().trim(),
      marketCap: parseNumber($(cells[6]).text().trim()),
      price: parseNumber($(cells[8]).text().trim()),
      change: parseNumber($(cells[9]).text().trim()),
      volume: parseNumber($(cells[10]).text().trim()),
      avgVolume: parseNumber($(cells[10]).text().trim()),
      relVolume: parseNumber($(cells[11]).text().trim()),
      rsi: parseNumber($(cells[12]).text().trim()),
      floatShort: parseNumber($(cells[7]).text().trim()),
      exchange: 'NASDAQ',
      perf4w: parseNumber($(cells[13]).text().trim()),
      perfYTD: 0,
    }

    if (stock.ticker && stock.price > 0) {
      stocks.push(stock)
    }
  })

  return stocks
}

export async function scrapeFinvizScreener(): Promise<FinvizStock[]> {
  const allStocks: FinvizStock[] = []

  for (let page = 0; page < 5; page++) {
    try {
      const html = await fetchPage(page * 20)
      const stocks = parseScreenerPage(html)
      if (stocks.length === 0) break
      allStocks.push(...stocks)
      if (stocks.length < 20) break
      await new Promise(r => setTimeout(r, 500))
    } catch (e) {
      console.error(`Finviz page ${page} error:`, e)
      break
    }
  }

  return allStocks
}

export async function getFinvizStockData(ticker: string): Promise<Partial<FinvizStock> | null> {
  try {
    const url = `https://finviz.com/quote.ashx?t=${encodeURIComponent(ticker)}&ty=c&ta=1&p=w`
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
      },
    })
    if (!res.ok) return null

    const html = await res.text()
    const $ = cheerio.load(html)

    const getData = (label: string): string => {
      let value = ''
      $('td.snapshot-td2-cp').each((_, el) => {
        if ($(el).text().trim() === label) {
          value = $(el).next('td').text().trim()
        }
      })
      return value
    }

    return {
      ticker,
      marketCap: parseNumber(getData('Market Cap')),
      price: parseNumber(getData('Price')),
      rsi: parseNumber(getData('RSI (14)')),
      relVolume: parseNumber(getData('Rel Volume')),
      floatShort: parseNumber(getData('Short Float')),
      avgVolume: parseNumber(getData('Avg Volume')),
      volume: parseNumber(getData('Volume')),
      sector: getData('Sector'),
      industry: getData('Industry'),
      exchange: getData('Exchange') || 'NASDAQ',
    }
  } catch {
    return null
  }
}
