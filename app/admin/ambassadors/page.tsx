'use client'

import { useState, useEffect } from 'react'
import Sidebar from '@/components/Sidebar'
import Header from '@/components/Header'
import { 
  Users, 
  Plus, 
  Search, 
  Edit, 
  Trash, 
  Eye,
  Check,
  Copy,
  X
} from 'lucide-react'

interface Ambassador {
  id: string
  code: string
  referrerWallet: string
  referrer?: {
    walletAddress: string
    chain: string
  }
  isActive: boolean
  createdAt: string
  stats?: {
    totalReferrals: number
    eligibleReferrals: number
    totalVolume: number
    totalEarnings: number
    totalSwapCount?: number
    totalTaxWalletTxCount?: number
  }
}

export default function AmbassadorsPage() {
  const [ambassadors, setAmbassadors] = useState<Ambassador[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [showCreateModal, setShowCreateModal] = useState(false)
  const [showReferralsModal, setShowReferralsModal] = useState(false)
  const [selectedAmbassador, setSelectedAmbassador] = useState<Ambassador | null>(null)
  const [referrals, setReferrals] = useState<any[]>([])
  const [referralsMonthly, setReferralsMonthly] = useState<Array<{ month: string; count: number }>>([])
  const [taxTxMonthly, setTaxTxMonthly] = useState<Array<{ month: string; count: number }>>([])
  const [copiedCode, setCopiedCode] = useState<string | null>(null)
  
  // Form state
  const [newAmbassadorWallet, setNewAmbassadorWallet] = useState('')
  const [newAmbassadorAccessCode, setNewAmbassadorAccessCode] = useState('')
  const [isCreating, setIsCreating] = useState(false)

  useEffect(() => {
    fetchAmbassadors()
  }, [])

  const fetchAmbassadors = async () => {
    try {
      setLoading(true)
      const response = await fetch('/api/ambassadors')
      if (response.ok) {
        const data = await response.json()
        setAmbassadors(Array.isArray(data) ? data : [])
      } else {
        setError('Failed to fetch ambassadors')
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred')
      console.error('Error fetching ambassadors:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleCreateAmbassador = async () => {
    if (!newAmbassadorWallet.trim()) {
      setError('Wallet address is required')
      return
    }

    setIsCreating(true)
    setError(null)

    try {
      const response = await fetch('/api/ambassadors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress: newAmbassadorWallet.trim(),
          accessCode: newAmbassadorAccessCode.trim() || undefined
        })
      })

      const data = await response.json()

      if (response.ok) {
        setShowCreateModal(false)
        setNewAmbassadorWallet('')
        setNewAmbassadorAccessCode('')
        fetchAmbassadors()
      } else {
        setError(data.error || 'Failed to create ambassador')
      }
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred while creating ambassador')
      console.error('Error creating ambassador:', err)
    } finally {
      setIsCreating(false)
    }
  }

  const handleToggleActive = async (ambassador: Ambassador) => {
    try {
      const response = await fetch(`/api/ambassadors?walletAddress=${ambassador.referrerWallet}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isActive: !ambassador.isActive }),
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to update ambassador status')
      }
      fetchAmbassadors()
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred while updating status')
      console.error('Error updating ambassador status:', err)
    }
  }

  const handleDeleteAmbassador = async (ambassador: Ambassador) => {
    if (!confirm(`Are you sure you want to deactivate ambassador ${ambassador.code}? This will prevent new referrals but preserve historical data.`)) {
      return
    }
    try {
      const response = await fetch(`/api/ambassadors?walletAddress=${ambassador.referrerWallet}`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
      })

      if (!response.ok) {
        const errorData = await response.json()
        throw new Error(errorData.error || 'Failed to deactivate ambassador')
      }
      fetchAmbassadors()
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred while deactivating ambassador')
      console.error('Error deactivating ambassador:', err)
    }
  }

  const handleViewReferrals = async (ambassador: Ambassador) => {
    try {
      const response = await fetch(`/api/ambassadors/${ambassador.referrerWallet}/referrals`)
      if (response.ok) {
        const data = await response.json()
        setReferrals(data.referrals || [])
        setReferralsMonthly(data?.monthly?.referrals || [])
        setTaxTxMonthly(data?.monthly?.taxWalletTransactions || [])
        setSelectedAmbassador(ambassador)
        setShowReferralsModal(true)
      } else {
        setError('Failed to fetch referrals')
      }
    } catch (err: any) {
      setError(err.message || 'Failed to fetch referrals')
      console.error('Error fetching referrals:', err)
    }
  }

  const handleCopyCode = (code: string) => {
    navigator.clipboard.writeText(code)
    setCopiedCode(code)
    setTimeout(() => setCopiedCode(null), 2000)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(amount)
  }

  const filteredAmbassadors = ambassadors.filter(ambassador => {
    const query = searchQuery.toLowerCase()
    return (
      ambassador.code.toLowerCase().includes(query) ||
      ambassador.referrerWallet.toLowerCase().includes(query)
    )
  })

  const summaryStats = {
    total: ambassadors.length,
    active: ambassadors.filter(a => a.isActive).length,
    totalReferrals: ambassadors.reduce((sum, a) => sum + (a.stats?.totalReferrals || 0), 0),
    totalSwapCount: ambassadors.reduce((sum, a) => sum + (a.stats?.totalSwapCount || 0), 0),
    totalTaxWalletTxCount: ambassadors.reduce((sum, a) => sum + (a.stats?.totalTaxWalletTxCount || 0), 0),
    totalEarnings: ambassadors.reduce((sum, a) => sum + (a.stats?.totalEarnings || 0), 0)
  }

  return (
    <div className="flex h-screen bg-primary-900">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden lg:ml-0">
        <Header />
        
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6 lg:space-y-8">
          {/* Header */}
          <div className="flex items-center justify-between">
            <div>
              <h1 className="text-2xl lg:text-3xl font-bold text-white">Manage Ambassadors</h1>
              <p className="text-gray-400 mt-1">Manage ambassadors and their referral codes</p>
            </div>
            <button
              onClick={() => setShowCreateModal(true)}
              className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 text-white px-4 py-2 rounded-lg transition-colors"
            >
              <Plus className="w-5 h-5" />
              <span>Create Ambassador</span>
            </button>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-600/20 border border-red-500/30 rounded-lg p-4 text-red-300">
              {error}
              <button
                onClick={() => setError(null)}
                className="float-right text-red-400 hover:text-red-300"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          )}

          {/* Summary Cards */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
              <div className="text-gray-400 text-sm mb-1">Total Ambassadors</div>
              <div className="text-2xl font-bold text-white">{summaryStats.total}</div>
            </div>
            <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
              <div className="text-gray-400 text-sm mb-1">Total Referrals</div>
              <div className="text-2xl font-bold text-blue-400">{summaryStats.totalReferrals}</div>
            </div>
            <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
              <div className="text-gray-400 text-sm mb-1">Total Transactions</div>
              <div className="text-2xl font-bold text-green-400">{summaryStats.totalSwapCount}</div>
            </div>
            <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700">
              <div className="text-gray-400 text-sm mb-1">Total Earnings</div>
              <div className="text-2xl font-bold text-yellow-400">{formatCurrency(summaryStats.totalEarnings)}</div>
            </div>
          </div>

          {/* Search */}
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-4 border border-primary-700">
            <div className="relative">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by referral code or wallet address..."
                className="w-full pl-10 pr-4 py-2 bg-primary-700 border border-primary-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
              />
            </div>
          </div>

          {/* Ambassadors Table */}
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl border border-primary-700 overflow-hidden">
            {loading ? (
              <div className="p-8 text-center">
                <div className="w-8 h-8 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
                <p className="text-gray-400">Loading ambassadors...</p>
              </div>
            ) : filteredAmbassadors.length === 0 ? (
              <div className="p-8 text-center">
                <Users className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                <p className="text-gray-400">No ambassadors found</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead className="bg-primary-700">
                    <tr>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Referral Code</th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                        Eligible
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                        Referrals
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                        Transactions
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                        Earnings
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-400 uppercase tracking-wider">
                        Status
                      </th>
                      <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-primary-700">
                    {filteredAmbassadors.map((ambassador) => (
                      <tr key={ambassador.id} className="hover:bg-primary-700/50">
                        <td className="px-4 py-3">
                          <div className="flex items-center space-x-2">
                            <span className="text-white font-mono">{ambassador.code}</span>
                            <button
                              onClick={() => handleCopyCode(ambassador.code)}
                              className="text-gray-400 hover:text-white transition-colors"
                            >
                              {copiedCode === ambassador.code ? (
                                <Check className="w-4 h-4 text-green-400" />
                              ) : (
                                <Copy className="w-4 h-4" />
                              )}
                            </button>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-gray-300 font-mono text-sm">
                            {ambassador.referrerWallet.slice(0, 8)}...{ambassador.referrerWallet.slice(-6)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="text-white">
                            {ambassador.stats?.totalReferrals || 0}
                            {ambassador.stats && ambassador.stats.eligibleReferrals > 0 && (
                              <span className="text-green-400 ml-2">
                                ({ambassador.stats.eligibleReferrals} eligible)
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-green-400 font-semibold">
                            {ambassador.stats?.totalSwapCount || 0}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className="text-purple-400 font-semibold">
                            {formatCurrency(ambassador.stats?.totalEarnings || 0)}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                            ambassador.isActive
                              ? 'bg-green-900/30 text-green-400 border border-green-500/30'
                              : 'bg-gray-900/30 text-gray-400 border border-gray-500/30'
                          }`}>
                            {ambassador.isActive ? 'Active' : 'Inactive'}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center space-x-2">
                            <button
                              onClick={() => handleViewReferrals(ambassador)}
                              className="text-blue-400 hover:text-blue-300 transition-colors"
                              title="View Referrals"
                            >
                              <Eye className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleToggleActive(ambassador)}
                              className="text-yellow-400 hover:text-yellow-300 transition-colors"
                              title={ambassador.isActive ? 'Deactivate' : 'Activate'}
                            >
                              <Edit className="w-4 h-4" />
                            </button>
                            <button
                              onClick={() => handleDeleteAmbassador(ambassador)}
                              className="text-red-400 hover:text-red-300 transition-colors"
                              title="Deactivate"
                            >
                              <Trash className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </main>
      </div>

      {/* Create Ambassador Modal */}
      {showCreateModal && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-primary-800 rounded-xl border border-primary-700 max-w-md w-full p-6">
            <div className="flex items-center justify-between mb-6">
              <h2 className="text-xl font-bold text-white">Create New Ambassador</h2>
              <button
                onClick={() => {
                  setShowCreateModal(false)
                  setNewAmbassadorWallet('')
                  setNewAmbassadorAccessCode('')
                  setError(null)
                }}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Wallet Address *
                </label>
                <input
                  type="text"
                  value={newAmbassadorWallet}
                  onChange={(e) => setNewAmbassadorWallet(e.target.value)}
                  placeholder="Enter wallet address"
                  className="w-full px-4 py-2 bg-primary-700 border border-primary-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-300 mb-2">
                  Referral Code (Optional)
                </label>
                <input
                  type="text"
                  value={newAmbassadorAccessCode}
                  onChange={(e) => setNewAmbassadorAccessCode(e.target.value.toUpperCase())}
                  placeholder="Leave blank to auto-generate"
                  className="w-full px-4 py-2 bg-primary-700 border border-primary-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 uppercase"
                />
                <p className="text-xs text-gray-500 mt-1">
                  If left blank, a unique referral code will be auto-generated
                </p>
              </div>

              <div className="flex space-x-3 pt-4">
                <button
                  onClick={handleCreateAmbassador}
                  disabled={isCreating || !newAmbassadorWallet.trim()}
                  className="flex-1 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg transition-colors"
                >
                  {isCreating ? 'Creating...' : 'Create'}
                </button>
                <button
                  onClick={() => {
                    setShowCreateModal(false)
                    setNewAmbassadorWallet('')
                    setNewAmbassadorAccessCode('')
                    setError(null)
                  }}
                  className="flex-1 bg-primary-700 hover:bg-primary-600 text-white px-4 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Referrals Modal */}
      {showReferralsModal && selectedAmbassador && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
          <div className="bg-primary-800 rounded-xl border border-primary-700 max-w-4xl w-full max-h-[80vh] overflow-hidden flex flex-col">
            <div className="flex items-center justify-between p-6 border-b border-primary-700">
              <div>
                <h2 className="text-xl font-bold text-white">Referrals for {selectedAmbassador.code}</h2>
                <p className="text-gray-400 text-sm mt-1">
                  {referrals.length} total referral{referrals.length !== 1 ? 's' : ''}
                </p>
              </div>
              <button
                onClick={() => {
                  setShowReferralsModal(false)
                  setSelectedAmbassador(null)
                  setReferrals([])
                  setReferralsMonthly([])
                  setTaxTxMonthly([])
                }}
                className="text-gray-400 hover:text-white"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-6">
              {(referralsMonthly.length > 0 || taxTxMonthly.length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                  <div className="bg-primary-700/30 rounded-lg p-4 border border-primary-600">
                    <h3 className="text-white font-semibold mb-3">Referrals by Month</h3>
                    {referralsMonthly.length === 0 ? (
                      <p className="text-gray-400 text-sm">No data</p>
                    ) : (
                      <div className="overflow-hidden rounded-md border border-primary-600">
                        <table className="w-full text-sm">
                          <thead className="bg-primary-700">
                            <tr>
                              <th className="px-3 py-2 text-left text-xs font-medium text-gray-300 uppercase">Month</th>
                              <th className="px-3 py-2 text-right text-xs font-medium text-gray-300 uppercase">Count</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-primary-600">
                            {referralsMonthly.map((r) => (
                              <tr key={r.month} className="bg-primary-800/20">
                                <td className="px-3 py-2 text-gray-200">{r.month}</td>
                                <td className="px-3 py-2 text-right text-gray-200">{r.count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>

                  <div className="bg-primary-700/30 rounded-lg p-4 border border-primary-600">
                    <h3 className="text-white font-semibold mb-3">Tax-Wallet Transactions by Month</h3>
                    {taxTxMonthly.length === 0 ? (
                      <p className="text-gray-400 text-sm">No data</p>
                    ) : (
                      <div className="overflow-hidden rounded-md border border-primary-600">
                        <table className="w-full text-sm">
                          <thead className="bg-primary-700">
                            <tr>
                              <th className="px-3 py-2 text-left text-xs font-medium text-gray-300 uppercase">Month</th>
                              <th className="px-3 py-2 text-right text-xs font-medium text-gray-300 uppercase">Count</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-primary-600">
                            {taxTxMonthly.map((r) => (
                              <tr key={r.month} className="bg-primary-800/20">
                                <td className="px-3 py-2 text-gray-200">{r.month}</td>
                                <td className="px-3 py-2 text-right text-gray-200">{r.count}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {referrals.length === 0 ? (
                <div className="text-center py-8">
                  <Users className="w-12 h-12 text-gray-600 mx-auto mb-4" />
                  <p className="text-gray-400">No referrals yet</p>
                </div>
              ) : (
                <div className="space-y-3">
                  {referrals.map((referral) => (
                    <div
                      key={referral.id}
                      className="bg-primary-700/50 rounded-lg p-4 border border-primary-600"
                    >
                      <div className="flex items-center justify-between">
                        <div>
                          <p className="text-white font-mono text-sm">
                            {referral.walletAddress.slice(0, 8)}...{referral.walletAddress.slice(-6)}
                          </p>
                          <p className="text-gray-400 text-xs mt-1">
                            Joined: {new Date(referral.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-gray-400 text-xs mb-1">Volume</p>
                          <p className="text-white font-semibold">
                            {formatCurrency(referral.totalVolume)}
                          </p>
                          {referral.isEligible && (
                            <>
                              <p className="text-gray-400 text-xs mb-1 mt-2">Their AirDrop</p>
                              <p className="text-white font-semibold">
                                {formatCurrency(referral.airdropAmount)}
                              </p>
                              <p className="text-yellow-400 text-xs mt-2">Your Earnings</p>
                              <p className="text-yellow-400 font-semibold">
                                {formatCurrency(referral.totalEarnings)}
                              </p>
                            </>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
