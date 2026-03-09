'use client'

import { useState, useEffect } from 'react'
import { useParams } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { 
  Users, 
  DollarSign, 
  TrendingUp, 
  Copy, 
  Check, 
  ExternalLink,
  ArrowLeft,
  Link as LinkIcon,
  UserPlus,
  Calendar,
  Wallet,
  Clock
} from 'lucide-react'

interface AmbassadorStats {
  walletAddress: string
  accessCode: string | null
  chain: string
  totalReferrals: number
  eligibleReferrals: number
  totalVolume: number
  totalEarnings: number
  totalSwapCount?: number
  referrals: Array<{
    id: string
    walletAddress: string
    chain: string
    totalVolume: number
    swapCount?: number
    airdropAmount: number
    isEligible: boolean
    createdAt: string
    totalEarnings: number
  }>
}

export default function AmbassadorDashboard() {
  const params = useParams()
  const walletAddress = params.wallet as string
  
  const [stats, setStats] = useState<AmbassadorStats | null>(null)
  const [loading, setLoading] = useState(true)
  const [copiedCode, setCopiedCode] = useState<string | null>(null)

  useEffect(() => {
    if (walletAddress) {
      fetchStats()
    }
  }, [walletAddress])

  const fetchStats = async () => {
    try {
      setLoading(true)
      const response = await fetch(`/api/ambassadors/${encodeURIComponent(walletAddress)}/referrals`)
      const data = await response.json()
      
      if (data.success) {
        // Get ambassador info
        const ambassadorResponse = await fetch('/api/ambassadors')
        const ambassadorData = await ambassadorResponse.json()
        const ambassador = Array.isArray(ambassadorData) 
          ? ambassadorData.find((a: any) => a.referrerWallet?.toLowerCase() === walletAddress.toLowerCase())
          : null
        
        setStats({
          walletAddress: walletAddress,
          accessCode: ambassador?.code || null,
          chain: ambassador?.referrer?.chain || 'ETH',
          totalReferrals: data.stats.totalReferrals,
          eligibleReferrals: data.stats.eligibleReferrals,
          totalVolume: data.stats.totalVolume,
          totalEarnings: data.stats.totalEarnings,
          totalSwapCount: data.stats.totalSwapCount,
          referrals: data.referrals
        })
      } else {
        // If not found as ambassador, check if they have an access code
        const ambassadorResponse = await fetch('/api/ambassadors')
        const ambassadorData = await ambassadorResponse.json()
        const ambassador = Array.isArray(ambassadorData) 
          ? ambassadorData.find((a: any) => a.referrerWallet?.toLowerCase() === walletAddress.toLowerCase())
          : null
        
        if (ambassador) {
          // They're an ambassador but have no referrals yet
          setStats({
            walletAddress: walletAddress,
            accessCode: ambassador.code,
            chain: ambassador.referrer?.chain || 'ETH',
            totalReferrals: 0,
            eligibleReferrals: 0,
            totalVolume: 0,
            totalEarnings: 0,
            referrals: []
          })
        }
      }
    } catch (error) {
      console.error('Error fetching ambassador stats:', error)
    } finally {
      setLoading(false)
    }
  }

  const copyToClipboard = (text: string, code: string) => {
    navigator.clipboard.writeText(text)
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(null), 2000)
  }

  const getReferralLink = () => {
    if (!stats?.accessCode) return ''
    const baseUrl = window.location.origin
    return `${baseUrl}/ref/${stats.accessCode}`
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
          <p className="text-white text-lg">Loading dashboard...</p>
        </div>
      </div>
    )
  }

  if (!stats) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center p-4">
        <div className="text-center bg-primary-800 rounded-lg border border-primary-700 p-8 max-w-md">
          <Wallet className="w-16 h-16 text-gray-600 mx-auto mb-4" />
          <h2 className="text-2xl font-bold text-white mb-2">Ambassador Not Found</h2>
          <p className="text-gray-400 mb-6">
            This wallet address is not registered as an ambassador.
          </p>
          <Link
            href="/"
            className="inline-flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 text-white px-6 py-3 rounded-lg transition-colors"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Go to Homepage</span>
          </Link>
        </div>
      </div>
    )
  }

  const referralLink = getReferralLink()

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900">
      {/* Header */}
      <div className="bg-primary-800/50 backdrop-blur-sm border-b border-primary-700">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
            <div className="flex items-center space-x-4">
              <Link 
                href="/" 
                className="flex items-center space-x-2 text-purple-400 hover:text-purple-300 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span className="hidden sm:inline">Back to Home</span>
                <span className="sm:hidden">Back</span>
              </Link>
              <div className="w-8 h-8 relative">
                <Image
                  src="/icon.jpg"
                  alt="Apeit Monitor"
                  fill
                  className="object-contain rounded"
                />
              </div>
              <div>
                <h1 className="text-xl lg:text-2xl font-bold text-white">Ambassador Dashboard</h1>
                <p className="text-sm text-gray-400 font-mono">
                  {stats.walletAddress.substring(0, 6)}...{stats.walletAddress.substring(stats.walletAddress.length - 4)}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 lg:px-6 py-6 lg:py-8">
        {/* Access Code & Referral Link Section */}
        {stats.accessCode && (
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 mb-6 border border-primary-700">
            <h2 className="text-lg font-semibold text-white mb-4">Your Referral Information</h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Referral Code</label>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 px-4 py-3 bg-primary-700 border border-primary-600 rounded-lg text-white font-mono">
                    {stats.accessCode}
                  </div>
                  <button
                    onClick={() => copyToClipboard(stats.accessCode!, 'accessCode')}
                    className="px-4 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
                  >
                    {copiedCode === 'accessCode' ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <Copy className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-400 mb-2">Referral Link</label>
                <div className="flex items-center space-x-2">
                  <div className="flex-1 px-4 py-3 bg-primary-700 border border-primary-600 rounded-lg text-white text-sm truncate">
                    {referralLink}
                  </div>
                  <button
                    onClick={() => copyToClipboard(referralLink, 'referralLink')}
                    className="px-4 py-3 bg-purple-600 hover:bg-purple-700 text-white rounded-lg transition-colors"
                  >
                    {copiedCode === 'referralLink' ? (
                      <Check className="w-5 h-5" />
                    ) : (
                      <LinkIcon className="w-5 h-5" />
                    )}
                  </button>
                </div>
              </div>
            </div>
            <p className="text-xs text-gray-500 mt-4">
              Share your referral link or referral code with others. When they use it and become eligible, you'll earn the same airdrop amount they receive.
            </p>
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-6 lg:mb-8">
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-purple-600/20 rounded-lg flex items-center justify-center">
                <Users className="w-6 h-6 text-purple-400" />
              </div>
            </div>
            <p className="text-gray-400 text-sm mb-1">Total Referrals</p>
            <p className="text-3xl font-bold text-white">{stats.totalReferrals}</p>
            <p className="text-xs text-gray-500 mt-2">
              {stats.eligibleReferrals} eligible
            </p>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-green-600/20 rounded-lg flex items-center justify-center">
                <TrendingUp className="w-6 h-6 text-green-400" />
              </div>
            </div>
            <p className="text-gray-400 text-sm mb-1">Total Volume</p>
            <p className="text-3xl font-bold text-white">
              ${stats.totalVolume.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-gray-500 mt-2">From all referrals</p>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-blue-600/20 rounded-lg flex items-center justify-center">
                <Clock className="w-6 h-6 text-blue-400" />
              </div>
            </div>
            <p className="text-gray-400 text-sm mb-1">Total Transactions</p>
            <p className="text-3xl font-bold text-white">
              {Number(stats.totalSwapCount || 0).toLocaleString()}
            </p>
            <p className="text-xs text-gray-500 mt-2">From all referrals</p>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
            <div className="flex items-center justify-between mb-4">
              <div className="w-12 h-12 bg-yellow-600/20 rounded-lg flex items-center justify-center">
                <DollarSign className="w-6 h-6 text-yellow-400" />
              </div>
            </div>
            <p className="text-gray-400 text-sm mb-1">Total Earnings</p>
            <p className="text-3xl font-bold text-yellow-400">
              ${stats.totalEarnings.toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </p>
            <p className="text-xs text-gray-500 mt-2">Sum of referee airdrops</p>
          </div>
        </div>

        {/* Referrals List */}
        <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl border border-primary-700 overflow-hidden">
          <div className="p-6 border-b border-primary-700">
            <h2 className="text-lg font-semibold text-white">Your Referrals</h2>
            <p className="text-sm text-gray-400 mt-1">
              Users who signed up using your referral code
            </p>
          </div>

          {stats.referrals.length === 0 ? (
            <div className="text-center py-12">
              <Users className="w-16 h-16 text-gray-600 mx-auto mb-4" />
              <p className="text-gray-400 text-lg mb-2">No referrals yet</p>
              <p className="text-gray-500 text-sm">
                Share your referral link to start earning!
              </p>
            </div>
          ) : (
            <div className="divide-y divide-primary-700">
              {stats.referrals.map((referral) => (
                <div
                  key={referral.id}
                  className="p-6 hover:bg-primary-700/30 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
                    <div className="flex-1">
                      <div className="flex items-center space-x-3 mb-3">
                        <div className="text-sm font-mono text-white font-medium">
                          {referral.walletAddress.substring(0, 6)}...{referral.walletAddress.substring(referral.walletAddress.length - 4)}
                        </div>
                        <span className={`px-2 py-1 text-xs font-medium rounded-full ${
                          referral.isEligible
                            ? 'bg-green-500/20 text-green-400'
                            : 'bg-gray-500/20 text-gray-400'
                        }`}>
                          {referral.isEligible ? 'Eligible' : 'Not Eligible'}
                        </span>
                        <span className="text-xs text-gray-400">{referral.chain}</span>
                      </div>
                      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
                        <div>
                          <p className="text-gray-400 text-xs mb-1">Trading Volume</p>
                          <p className="text-white font-semibold">
                            ${referral.totalVolume.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 text-xs mb-1">Transactions</p>
                          <p className="text-white font-semibold">
                            {Number(referral.swapCount || 0).toLocaleString()}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 text-xs mb-1">Their AirDrop</p>
                          <p className="text-white font-semibold">
                            ${referral.airdropAmount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 text-xs mb-1">Your Earnings</p>
                          <p className="text-yellow-400 font-semibold">
                            ${referral.totalEarnings.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                          </p>
                        </div>
                        <div>
                          <p className="text-gray-400 text-xs mb-1">Joined</p>
                          <p className="text-white font-semibold flex items-center space-x-1">
                            <Calendar className="w-3 h-3" />
                            <span>{new Date(referral.createdAt).toLocaleDateString()}</span>
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center space-x-2">
                      <a
                        href={`/status/${referral.walletAddress}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center space-x-2 px-4 py-2 bg-primary-700 hover:bg-primary-600 text-white rounded-lg transition-colors text-sm"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>View Status</span>
                      </a>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

