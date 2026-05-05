import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'UT Bot Stock Picker',
  description: 'AI-powered weekly stock picks using UT Bot Alert signals + weighted scoring model',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-950 text-white antialiased">
        <nav className="border-b border-gray-800 px-6 py-4">
          <div className="mx-auto max-w-6xl flex items-center justify-between">
            <h1 className="text-xl font-bold text-emerald-400">UT Bot Picker</h1>
            <div className="flex gap-6 text-sm">
              <a href="/" className="text-gray-300 hover:text-white">Dashboard</a>
              <a href="/history" className="text-gray-300 hover:text-white">History</a>
            </div>
          </div>
        </nav>
        <main className="mx-auto max-w-6xl px-6 py-8">
          {children}
        </main>
      </body>
    </html>
  )
}
