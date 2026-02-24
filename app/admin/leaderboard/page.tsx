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

type AdminContestConfigResponse = {
  contest: { id: string; name: string; startAt: string | null; endAt: string | null } | null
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

  const [contestStartAt, setContestStartAt] = useState('')
  const [contestEndAt, setContestEndAt] = useState('')
  const [savingContest, setSavingContest] = useState(false)
  const [resetting, setResetting] = useState(false)

  const maxQualifiedVolume = 1000

  const minQualifiedVolume = useMemo(() => data?.minQualifiedVolume ?? 1000, [data?.minQualifiedVolume])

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

        const cfgRes = await fetch('/api/admin/contest')
        const cfgJson = (await cfgRes.json()) as AdminContestConfigResponse
        if (cfgRes.ok && cfgJson?.contest) {
          setContestStartAt(cfgJson.contest.startAt ? cfgJson.contest.startAt.slice(0, 16) : '')
          setContestEndAt(cfgJson.contest.endAt ? cfgJson.contest.endAt.slice(0, 16) : '')
        }
      } catch (e: any) {
        setError(e?.message || 'Failed to load leaderboard')
        setData(null)
      } finally {
        setLoading(false)
      }
    }

    load()
  }, [])

  const refreshLeaderboard = async () => {
    const res = await fetch('/api/admin/leaderboard')
    const json = (await res.json()) as AdminLeaderboardResponse
    if (!res.ok) {
      setError(json?.error || 'Failed to load leaderboard')
      setData(null)
      return
    }
    setData(json)
  }

  const saveContestWindow = async () => {
    try {
      setSavingContest(true)
      setError(null)

      const startAtIso = contestStartAt ? new Date(contestStartAt).toISOString() : null
      const endAtIso = contestEndAt ? new Date(contestEndAt).toISOString() : null

      const res = await fetch('/api/admin/contest', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ startAt: startAtIso, endAt: endAtIso }),
      })

      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || 'Failed to save contest window')
        return
      }

      await refreshLeaderboard()
    } catch (e: any) {
      setError(e?.message || 'Failed to save contest window')
    } finally {
      setSavingContest(false)
    }
  }

  const resetContest = async () => {
    try {
      setResetting(true)
      setError(null)

      const startAtIso = contestStartAt ? new Date(contestStartAt).toISOString() : new Date().toISOString()
      const endAtIso = contestEndAt ? new Date(contestEndAt).toISOString() : null

      const res = await fetch('/api/admin/contest', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: data?.contest?.name || 'Trading Volume Contest', startAt: startAtIso, endAt: endAtIso }),
      })

      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || 'Failed to reset contest')
        return
      }

      await refreshLeaderboard()
    } catch (e: any) {
      setError(e?.message || 'Failed to reset contest')
    } finally {
      setResetting(false)
    }
  }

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

            <div className="mt-4 bg-primary-800 border border-primary-700 rounded-xl p-4">
              <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                  <h3 className="text-white font-semibold">Contest Settings</h3>
                  <p className="text-xs text-gray-400 mt-1">Set contest window (not shown to public users). Leaderboard totals will use this window.</p>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-gray-400 mb-1">Start (local time)</label>
                  <input
                    type="datetime-local"
                    value={contestStartAt}
                    onChange={(e) => setContestStartAt(e.target.value)}
                    className="w-full px-3 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white"
                  />
                </div>

                <div>
                  <label className="block text-xs text-gray-400 mb-1">End (optional, local time)</label>
                  <input
                    type="datetime-local"
                    value={contestEndAt}
                    onChange={(e) => setContestEndAt(e.target.value)}
                    className="w-full px-3 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white"
                  />
                </div>

                <div className="flex items-end gap-2">
                  <button
                    onClick={saveContestWindow}
                    disabled={savingContest}
                    className="flex-1 px-4 py-2 rounded-lg font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50"
                    type="button"
                  >
                    {savingContest ? 'Saving...' : 'Save'}
                  </button>
                  <button
                    onClick={resetContest}
                    disabled={resetting}
                    className="px-4 py-2 rounded-lg font-semibold text-white bg-red-600 hover:bg-red-500 disabled:opacity-50"
                    type="button"
                  >
                    {resetting ? 'Resetting...' : 'Reset'}
                  </button>
                </div>
              </div>
            </div>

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
                              <div className="text-[11px] text-gray-400 mt-1">Range: {formatCurrency(minQualifiedVolume)}–{formatCurrency(maxQualifiedVolume)}</div>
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
