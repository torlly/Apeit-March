'use client'

import { useEffect, useMemo, useState } from 'react'
import Sidebar from '@/components/Sidebar'
import Header from '@/components/Header'

type Chain = 'SOL' | 'ETH' | 'BNB' | null

type LeaderboardRow = {
  participantId: string
  rank: number
  displayName: string
  primaryWallet?: { masked: string; chain: Chain } | null
  maskedWallets?: Array<{ masked: string; chain: Chain }>
  walletCount: number
  taxWalletTxCount?: number
  totalVolume: number
  qualified?: boolean
}

type AdminLeaderboardResponse = {
  contest: { id: string; name: string } | null
  updatedAt: string
  minQualifiedVolume: number
  leaderboard: LeaderboardRow[]
  error?: string
}

function formatCurrency(amount: number): string {
  try {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      maximumFractionDigits: 2,
    }).format(amount)
  } catch {
    return `$${amount.toFixed(2)}`
  }
}

export default function AdminLeaderboardPage() {
  const [data, setData] = useState<AdminLeaderboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const minQualifiedVolume = useMemo(() => data?.minQualifiedVolume ?? 200, [data?.minQualifiedVolume])

  useEffect(() => {
    const load = async () => {
      try {
        setLoading(true)
        setError(null)

        const res = await fetch('/api/admin/leaderboard')
        const json = (await res.json()) as AdminLeaderboardResponse

        if (!res.ok) {
          setError(json?.error || 'Failed to load leaderboard')
          setData(null)
          return
        }

        setData(json)
      } catch (e: any) {
        setError(e?.message || 'Failed to load leaderboard')
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [])

  return (
    <div className="flex h-screen bg-primary-900">
      <Sidebar />

      <div className="flex-1 flex flex-col overflow-hidden lg:ml-0">
        <Header />

        <main className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6 lg:space-y-8">
          <section>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg lg:text-xl font-semibold text-white">Contest Leaderboard</h2>
                <p className="text-xs text-gray-400 mt-1">
                  {data?.contest?.name ? data.contest.name : 'Active contest'}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400">Last update</p>
                <p className="text-sm text-gray-200">
                  {data?.updatedAt ? new Date(data.updatedAt).toLocaleString() : '-'}
                </p>
              </div>
            </div>

            {error && (
              <div className="mt-4 bg-red-900/30 border border-red-700 rounded-lg p-4 text-red-200 text-sm">
                {error}
              </div>
            )}

            <div className="mt-4 bg-primary-800 border border-primary-700 rounded-xl overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-primary-700">
                    <tr>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">Rank</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">User</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">Status</th>
                      <th className="px-5 py-3 text-left text-xs font-medium text-gray-300 uppercase tracking-wider">Wallets</th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-300 uppercase tracking-wider">Transactions</th>
                      <th className="px-5 py-3 text-right text-xs font-medium text-gray-300 uppercase tracking-wider">Volume</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary-700">
                    {loading ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-gray-400">Loading...</td>
                      </tr>
                    ) : (data?.leaderboard?.length || 0) === 0 ? (
                      <tr>
                        <td colSpan={6} className="px-5 py-8 text-center text-gray-400">
                          No participants yet.
                        </td>
                      </tr>
                    ) : (
                      data!.leaderboard.slice(0, 200).map((row) => {
                        return (
                          <tr key={row.participantId} className="hover:bg-primary-700/50">
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="text-white font-semibold">#{row.rank}</div>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="text-white font-medium">{row.displayName}</div>
                              <div className="text-xs text-gray-400">
                                {row.primaryWallet?.masked ? (
                                  <span>
                                    {row.primaryWallet.chain ? `${row.primaryWallet.chain} ` : ''}
                                    {row.primaryWallet.masked}
                                  </span>
                                ) : (
                                  <span>{(row.maskedWallets || []).map((w) => w.masked).join(', ')}</span>
                                )}
                              </div>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap">
                              {row.qualified ? (
                                <span className="text-xs font-semibold text-green-300">Qualified</span>
                              ) : (
                                <span className="text-xs font-semibold text-yellow-300">Not yet</span>
                              )}
                              <div className="text-[11px] text-gray-400 mt-1">Min: {formatCurrency(minQualifiedVolume)}</div>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap">
                              <div className="text-gray-200 text-sm">
                                {row.walletCount} wallet{row.walletCount === 1 ? '' : 's'}
                              </div>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap text-right">
                              <div className="text-gray-200 text-sm">{row.taxWalletTxCount ?? 0}</div>
                            </td>
                            <td className="px-5 py-4 whitespace-nowrap text-right">
                              <div className="text-white font-semibold">{formatCurrency(row.totalVolume)}</div>
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </section>
        </main>
      </div>
    </div>
  )
}
