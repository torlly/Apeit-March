'use client'

import { useEffect, useMemo, useState } from 'react'
import Image from 'next/image'
import { Crown, RefreshCw, Plus, Trash } from 'lucide-react'

type Chain = 'SOL' | 'ETH' | 'BNB'

type LeaderboardEntry = {
  rank: number
  participantId: string
  displayName: string
  primaryWallet?: { masked: string | null; chain: Chain | null } | null
  maskedWallets?: Array<{ masked: string; chain: Chain | null }>
  totalVolume: number
  qualified?: boolean
  taxWalletTxCount?: number
  walletCount: number
  chains: Chain[]
  joinedAt: string
  updatedAt: string
}

type LeaderboardResponse = {
  contest: { id: string; name: string } | null
  updatedAt: string
  minQualifiedVolume?: number
  leaderboard: LeaderboardEntry[]
  me: LeaderboardEntry | null
}

function formatCurrency(amount: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(amount || 0)
}

function shortWallet(addr: string) {
  if (!addr) return ''
  if (addr.length <= 14) return addr
  return `${addr.slice(0, 6)}...${addr.slice(-6)}`
}

const STORAGE_KEY = 'apeit_leaderboard_participant_id'

export default function LeaderboardPage() {
  const [participantId, setParticipantId] = useState<string | null>(null)
  const [data, setData] = useState<LeaderboardResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [joining, setJoining] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const [lookupWallet, setLookupWallet] = useState('')
  const [lookingUp, setLookingUp] = useState(false)

  const [displayName, setDisplayName] = useState('')
  const [wallets, setWallets] = useState<Array<{ walletAddress: string; chain: Chain }>>([
    { walletAddress: '', chain: 'ETH' },
  ])

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY)
      if (saved) setParticipantId(saved)
    } catch {
      // ignore
    }
  }, [])

  useEffect(() => {
    if (!participantId) return
    if (!data?.me?.displayName) return
    setDisplayName((prev) => (prev.trim().length > 0 ? prev : data.me!.displayName))
  }, [participantId, data?.me?.displayName])

  const fetchLeaderboard = async (pid?: string | null) => {
    try {
      setError(null)
      const url = pid ? `/api/leaderboard?participantId=${encodeURIComponent(pid)}` : '/api/leaderboard'
      const res = await fetch(url)
      const json = (await res.json()) as LeaderboardResponse
      if (!res.ok) {
        setError((json as any)?.error || 'Failed to fetch leaderboard')
        return
      }
      setData(json)
    } catch (e: any) {
      setError(e?.message || 'Failed to fetch leaderboard')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    setLoading(true)
    fetchLeaderboard(participantId)

    const interval = setInterval(() => {
      fetchLeaderboard(participantId)
    }, 10000)

    return () => clearInterval(interval)
  }, [participantId])

  const myRank = data?.me?.rank ?? null
  const myTxCount = data?.me?.taxWalletTxCount ?? null
  const myWallets = data?.me?.maskedWallets ?? []
  const minQualifiedVolume = data?.minQualifiedVolume ?? 1000
  const maxQualifiedVolume = 1000

  const canSubmit = useMemo(() => {
    if (!participantId) {
      if (!displayName.trim() || displayName.trim().length < 2) return false
    }
    const validWallets = wallets
      .map((w) => ({ walletAddress: w.walletAddress.trim(), chain: w.chain }))
      .filter((w) => w.walletAddress.length > 0)
    return validWallets.length > 0
  }, [displayName, wallets, participantId])

  const onJoin = async () => {
    if (!canSubmit) return

    try {
      setJoining(true)
      setError(null)

      const payload: any = {
        participantId: participantId || undefined,
        wallets: wallets
          .map((w) => ({ walletAddress: w.walletAddress.trim(), chain: w.chain }))
          .filter((w) => w.walletAddress.length > 0),
      }

      if (!participantId) {
        payload.displayName = (displayName.trim() || '').trim()
      }

      const res = await fetch('/api/leaderboard/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })

      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || 'Failed to join')
        return
      }

      const newId = String(json.participantId)
      setParticipantId(newId)
      try {
        window.localStorage.setItem(STORAGE_KEY, newId)
      } catch {
        // ignore
      }

      await fetchLeaderboard(newId)

      // After a successful update, clear the add-wallet inputs.
      setWallets([{ walletAddress: '', chain: 'ETH' }])
    } catch (e: any) {
      setError(e?.message || 'Failed to join')
    } finally {
      setJoining(false)
    }
  }

  const onResetMe = () => {
    setParticipantId(null)
    try {
      window.localStorage.removeItem(STORAGE_KEY)
    } catch {
      // ignore
    }
  }

  const onLookup = async () => {
    const addr = lookupWallet.trim()
    if (!addr) return

    try {
      setLookingUp(true)
      setError(null)

      const res = await fetch('/api/leaderboard/lookup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: addr }),
      })

      const json = await res.json()
      if (!res.ok) {
        setError(json?.error || 'Failed to find entry')
        return
      }

      const newId = String(json.participantId)
      setParticipantId(newId)
      try {
        window.localStorage.setItem(STORAGE_KEY, newId)
      } catch {
        // ignore
      }

      await fetchLeaderboard(newId)
    } catch (e: any) {
      setError(e?.message || 'Failed to find entry')
    } finally {
      setLookingUp(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900">
      <div className="max-w-6xl mx-auto px-4 lg:px-6 py-8 space-y-6">
        <div className="bg-primary-800 rounded-xl border border-primary-700 overflow-hidden">
          <div className="relative w-full h-40 sm:h-56">
            <Image
              src="/leaderboard-banner.png"
              alt="Leaderboard Banner"
              fill
              className="object-cover"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />
            <div className="absolute inset-0 flex items-end">
              <div className="p-5 sm:p-6">
                <h1 className="text-2xl sm:text-3xl font-bold text-white">Trading Volume Leaderboard</h1>
                <p className="text-gray-300 text-sm sm:text-base mt-1">
                  Join the contest, track your position, and climb to the top.
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <div>
            <p className="text-gray-400 text-sm">Contest</p>
            <p className="text-white font-semibold">
              {data?.contest?.name || 'Trading Volume Contest'}
            </p>
            <p className="text-xs text-gray-400 mt-1">
              Minimum to qualify:{' '}
              <span className="text-gray-200 font-semibold">
                {formatCurrency(minQualifiedVolume)} - {formatCurrency(maxQualifiedVolume)}
              </span>
            </p>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => fetchLeaderboard(participantId)}
              className="inline-flex items-center gap-2 px-3 py-2 bg-primary-800 border border-primary-700 rounded-lg text-gray-200 hover:bg-primary-700"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/30 text-red-200 rounded-xl p-4">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 bg-primary-800 rounded-xl border border-primary-700 p-5">
            <div className="flex items-center justify-between">
              <h2 className="text-white font-semibold">Join Contest</h2>
              {participantId && (
                <button
                  onClick={onResetMe}
                  className="text-xs text-gray-300 hover:text-white"
                >
                  Reset
                </button>
              )}
            </div>

            <div className="mt-4 space-y-4">
              {!participantId && (
                <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-3">
                  <p className="text-xs text-gray-400">Already joined before?</p>
                  <p className="text-xs text-gray-500 mt-1">
                    Enter your ApeIt wallet address to restore your dashboard on this device.
                  </p>
                  <div className="mt-3 flex gap-2">
                    <input
                      value={lookupWallet}
                      onChange={(e) => setLookupWallet(e.target.value)}
                      placeholder="ApeIt wallet address"
                      className="flex-1 px-3 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white placeholder:text-gray-500"
                    />
                    <button
                      onClick={onLookup}
                      disabled={!lookupWallet.trim() || lookingUp}
                      className="px-3 py-2 rounded-lg font-semibold text-white bg-primary-700 hover:bg-primary-600 disabled:opacity-50 disabled:hover:bg-primary-700"
                      type="button"
                    >
                      {lookingUp ? '...' : 'Find'}
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm text-gray-300 mb-1">Trader Name {participantId ? '(saved)' : '(required)'}</label>
                <input
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. ApeTrader"
                  className="w-full px-3 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white placeholder:text-gray-500"
                  disabled={Boolean(participantId)}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm text-gray-300">
                    {participantId ? 'Add wallet addresses (ETH/BNB/SOL)' : 'Wallet addresses (ETH/BNB/SOL)'}
                  </label>
                  <button
                    onClick={() =>
                      setWallets((prev) =>
                        prev.length >= 3 ? prev : [...prev, { walletAddress: '', chain: 'ETH' }]
                      )
                    }
                    className="inline-flex items-center gap-2 text-sm text-purple-300 hover:text-purple-200"
                    type="button"
                    disabled={wallets.length >= 3}
                  >
                    <Plus className="w-4 h-4" />
                    Add
                  </button>
                </div>

                <div className="mt-2 space-y-2">
                  {wallets.map((w, idx) => (
                    <div key={idx} className="flex gap-2">
                      <select
                        value={w.chain}
                        onChange={(e) => {
                          const chain = e.target.value as Chain
                          setWallets((prev) => prev.map((x, i) => (i === idx ? { ...x, chain } : x)))
                        }}
                        className="px-2 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white"
                      >
                        <option value="ETH">ETH</option>
                        <option value="BNB">BNB</option>
                        <option value="SOL">SOL</option>
                      </select>
                      <input
                        value={w.walletAddress}
                        onChange={(e) => {
                          const v = e.target.value
                          setWallets((prev) => prev.map((x, i) => (i === idx ? { ...x, walletAddress: v } : x)))
                        }}
                        placeholder="ApeIt wallet address"
                        className="flex-1 px-3 py-2 bg-primary-900 border border-primary-700 rounded-lg text-white placeholder:text-gray-500"
                      />
                      <button
                        onClick={() => setWallets((prev) => prev.filter((_, i) => i !== idx))}
                        className="px-3 py-2 rounded-lg border border-primary-700 text-gray-300 hover:text-white"
                        type="button"
                        disabled={wallets.length === 1}
                      >
                        <Trash className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <p className="text-xs text-gray-500 mt-1">
                  You can join before trading. Trading volume will update after you start trading with Apeitwallet.
                </p>
              </div>

              <button
                onClick={onJoin}
                disabled={!canSubmit || joining}
                className="w-full px-4 py-2 rounded-lg font-semibold text-white bg-purple-600 hover:bg-purple-500 disabled:opacity-50 disabled:hover:bg-purple-600"
              >
                {joining ? 'Saving...' : participantId ? 'Update My ApeIt Wallets' : 'Join Contest'}
              </button>

              <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-white font-semibold">Contest Requirements</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Complete all steps to be eligible.</p>
                  </div>
                  <span className="text-[11px] px-2 py-1 rounded-md border border-primary-700 text-gray-300 bg-primary-900/60">
                    Rules
                  </span>
                </div>
                <div className="text-xs text-gray-200 mt-3 space-y-2">
                  <p className="flex gap-2"><span className="text-gray-400">1.</span><span>Join our X and telegram community</span></p>
                  <p className="flex gap-2"><span className="text-gray-400">2.</span><span>Repost our volume trading contest announcement.</span></p>
                  <p className="flex gap-2"><span className="text-gray-400">3.</span><span>Tag three active Degen traders</span></p>
                  <p className="flex gap-2"><span className="text-gray-400">4.</span><span>Start trading with Apeitwallet</span></p>
                </div>
              </div>

              <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm text-white font-semibold">Prize Pool Breakdown</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Based on leaderboard trading volume.</p>
                  </div>
                  <span className="text-[11px] px-2 py-1 rounded-md border border-primary-700 text-gray-300 bg-primary-900/60">
                    Rewards
                  </span>
                </div>
                <div className="text-xs text-gray-200 mt-3 space-y-2">
                  <p>🥇 1st: $1,500</p>
                  <p>🥈 2nd: $800</p>
                  <p>🥉 3rd: $500</p>
                  <p>4th–5th: $400 each</p>
                  <p>6th–10th: $150 each</p>
                  <p>11th–20th: $55 each</p>
                  <p>$100 for the 3 best losers.</p>
                </div>
              </div>

              <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-3">
                <p className="text-xs text-gray-400">Your position</p>
                <p className="text-white font-semibold">
                  {myRank ? `#${myRank}` : 'Not ranked yet'}
                </p>
                {participantId && data?.me && (
                  <p className="text-xs mt-1">
                    {data.me.qualified ? (
                      <span className="text-green-300">Qualified</span>
                    ) : (
                      <span className="text-yellow-300">
                        Not qualified yet (need {formatCurrency(minQualifiedVolume)} - {formatCurrency(maxQualifiedVolume)})
                      </span>
                    )}
                  </p>
                )}
                <p className="text-xs text-gray-500 mt-1">
                  Tip: volume updates when your wallet data is refreshed in the system.
                </p>
              </div>
            </div>
          </div>

          <div className="lg:col-span-2 bg-primary-800 rounded-xl border border-primary-700 overflow-hidden">
            {participantId && data?.me && (
              <div className="p-5 border-b border-primary-700">
                <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="text-xs text-gray-400">My Stats</p>
                      <p className="text-white font-semibold text-lg">
                        {data.me.displayName}
                      </p>
                      <div className="mt-2 space-y-1">
                        <p className="text-sm text-gray-300">
                          Rank: <span className="text-white font-semibold">#{data.me.rank}</span>
                        </p>
                        <p className="text-sm text-gray-300">
                          Status:{' '}
                          {data.me.qualified ? (
                            <span className="text-green-300 font-semibold">Qualified</span>
                          ) : (
                            <span className="text-yellow-300 font-semibold">Not qualified yet</span>
                          )}
                        </p>
                        <p className="text-sm text-gray-300">
                          Trading volume: <span className="text-white font-semibold">{formatCurrency(data.me.totalVolume)}</span>
                        </p>
                        <p className="text-sm text-gray-300">
                          Wallet transactions:{' '}
                          <span className="text-white font-semibold">{myTxCount ?? 0}</span>
                        </p>
                      </div>
                    </div>

                    <div className="text-right">
                      <p className="text-xs text-gray-400">Wallets</p>
                      <div className="mt-2 space-y-1">
                        {(myWallets.length ? myWallets : data.me.primaryWallet?.masked ? [data.me.primaryWallet as any] : []).slice(0, 4).map((w: any, idx: number) => (
                          <p key={idx} className="text-sm text-gray-200">
                            {w.chain ? `${w.chain} ` : ''}{w.masked}
                          </p>
                        ))}
                        {myWallets.length > 4 && (
                          <p className="text-xs text-gray-500">+{myWallets.length - 4} more</p>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}

            <div className="flex items-center justify-between p-5 border-b border-primary-700">
              <div>
                <h2 className="text-white font-semibold">Leaderboard</h2>
                <p className="text-xs text-gray-400 mt-1">Auto-updates every 10 seconds</p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400">Last update</p>
                <p className="text-sm text-gray-200">
                  {data?.updatedAt ? new Date(data.updatedAt).toLocaleString() : '-'}
                </p>
              </div>
            </div>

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
                        No participants yet. Be the first to join.
                      </td>
                    </tr>
                  ) : (
                    data!.leaderboard.slice(0, 100).map((row) => {
                      const isMe = participantId && row.participantId === participantId
                      return (
                        <tr key={row.participantId} className={isMe ? 'bg-purple-600/15' : 'hover:bg-primary-700/50'}>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="flex items-center gap-2 text-white font-semibold">
                              {row.rank === 1 && <Crown className="w-4 h-4 text-yellow-400" />}
                              <span>#{row.rank}</span>
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            <div className="text-white font-medium">
                              {row.displayName} {isMe ? <span className="text-purple-300">(You)</span> : null}
                            </div>
                            <div className="text-xs text-gray-400">
                              {row.primaryWallet?.masked ? (
                                <span>
                                  {row.primaryWallet.chain ? `${row.primaryWallet.chain} ` : ''}
                                  {row.primaryWallet.masked}
                                </span>
                              ) : (
                                <span>{row.chains.join(', ')}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-5 py-4 whitespace-nowrap">
                            {row.qualified ? (
                              <span className="text-xs font-semibold text-green-300">Qualified</span>
                            ) : (
                              <span className="text-xs font-semibold text-yellow-300">Not yet</span>
                            )}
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

            {participantId && data?.me && (
              <div className="p-5 border-t border-primary-700">
                <div className="bg-primary-900/40 border border-primary-700 rounded-lg p-4 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-gray-400">Your position</p>
                    <p className="text-white font-semibold">#{data.me.rank} of {data.leaderboard.length}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-gray-400">Your volume</p>
                    <p className="text-white font-semibold">{formatCurrency(data.me.totalVolume)}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
