export interface Candle {
  date: string
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export interface UTBotSignal {
  ticker: string
  signalType: 'BUY' | 'SELL'
  signalPrice: number
  atrValue: number
  trailingStop: number
  date: string
}
