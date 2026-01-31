'use client'

import { useState, useEffect } from 'react'
import Sidebar from '@/components/Sidebar'
import Header from '@/components/Header'
import { 
  Calculator, 
  Download, 
  DollarSign, 
  TrendingUp, 
  Users, 
  FileText,
  AlertCircle,
  CheckCircle
} from 'lucide-react'

interface MonthlyReport {
  id: string
  month: number
  year: number
  totalVolume: number
  totalGasFees: number
  totalCashback: number
  totalRefereeAmount: number
  totalReferrerAmount: number
  transactionCount: number
  eligibleUsersCount: number
  status: string
  calculatedAt: string | null
}

interface AirdropData {
  referees: Array<{ wallet: string; amount: number; chain: string }>
  referrers: Array<{ wallet: string; amount: number; chain: string }>
}

export default function MonthlyCalculationPage() {
  const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1)
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear())
  const [loading, setLoading] = useState(false)
  const [report, setReport] = useState<MonthlyReport | null>(null)
  const [airdropData, setAirdropData] = useState<AirdropData | null>(null)
  const [error, setError] = useState('')

  const monthNames = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ]

  const calculateMonthly = async () => {
    setLoading(true)
    setError('')
    
    try {
      const response = await fetch('/api/monthly-calculation', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          month: selectedMonth,
          year: selectedYear,
        }),
      })

      if (response.ok) {
        const data = await response.json()
        setReport(data.report)
        setAirdropData(data.airdropData)
      } else {
        const errorData = await response.json()
        setError(errorData.error || 'Failed to calculate monthly report')
      }
    } catch (err) {
      setError('Network error. Please try again.')
      console.error('Error calculating monthly report:', err)
    } finally {
      setLoading(false)
    }
  }

  const loadReport = async () => {
    setLoading(true)
    setError('')
    
    try {
      const response = await fetch(
        `/api/monthly-calculation?month=${selectedMonth}&year=${selectedYear}`
      )

      if (response.ok) {
        const data = await response.json()
        setReport(data.report)
        setAirdropData(data.airdropData)
      } else {
        setReport(null)
        setAirdropData(null)
      }
    } catch (err) {
      console.error('Error loading report:', err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReport()
  }, [selectedMonth, selectedYear])

  const exportToCSV = () => {
    if (!airdropData) return

    // Combine referees and referrers
    const allRecipients = [
      ...airdropData.referees.map(r => ({ ...r, type: 'Referee' })),
      ...airdropData.referrers.map(r => ({ ...r, type: 'Referrer' })),
    ]

    // Create CSV content
    const headers = ['Wallet Address', 'Amount (USD)', 'Chain', 'Type']
    const rows = allRecipients.map(r => [
      r.wallet,
      r.amount.toFixed(2),
      r.chain,
      r.type,
    ])

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(',')),
    ].join('\n')

    // Download CSV
    const blob = new Blob([csvContent], { type: 'text/csv' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `airdrop_${selectedYear}_${String(selectedMonth).padStart(2, '0')}.csv`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const exportToJSON = () => {
    if (!airdropData || !report) return

    const exportData = {
      month: selectedMonth,
      year: selectedYear,
      report: {
        totalVolume: report.totalVolume,
        totalGasFees: report.totalGasFees,
        totalCashback: report.totalCashback,
        totalRefereeAmount: report.totalRefereeAmount,
        totalReferrerAmount: report.totalReferrerAmount,
        transactionCount: report.transactionCount,
        eligibleUsersCount: report.eligibleUsersCount,
      },
      airdrop: {
        referees: airdropData.referees,
        referrers: airdropData.referrers,
      },
    }

    const jsonContent = JSON.stringify(exportData, null, 2)
    const blob = new Blob([jsonContent], { type: 'application/json' })
    const url = window.URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `airdrop_${selectedYear}_${String(selectedMonth).padStart(2, '0')}.json`
    a.click()
    window.URL.revokeObjectURL(url)
  }

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(amount)
  }

  return (
    <div className="flex h-screen bg-primary-900">
      <Sidebar />
      
      <div className="flex-1 flex flex-col overflow-hidden lg:ml-0">
        <Header />
        
        <main className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6 lg:space-y-8">
          {/* Header */}
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between space-y-4 lg:space-y-0">
            <div>
              <h1 className="text-2xl lg:text-3xl font-bold text-white">Monthly Calculation & Airdrop</h1>
              <p className="text-gray-400 mt-1">Calculate monthly totals and prepare airdrop data</p>
            </div>
          </div>

          {/* Month/Year Selector */}
          <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-4 sm:space-y-0 sm:space-x-4">
              <div className="flex items-center space-x-3">
                <label className="text-sm font-medium text-gray-300">Month:</label>
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                  className="bg-primary-700 border border-primary-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {monthNames.map((name, index) => (
                    <option key={index + 1} value={index + 1}>
                      {name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center space-x-3">
                <label className="text-sm font-medium text-gray-300">Year:</label>
                <select
                  value={selectedYear}
                  onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                  className="bg-primary-700 border border-primary-600 rounded-lg px-4 py-2 text-white focus:outline-none focus:ring-2 focus:ring-purple-500"
                >
                  {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - 2 + i).map(year => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ))}
                </select>
              </div>

              <button
                onClick={calculateMonthly}
                disabled={loading}
                className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-2 rounded-lg transition-colors"
              >
                {loading ? (
                  <>
                    <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                    <span>Calculating...</span>
                  </>
                ) : (
                  <>
                    <Calculator className="w-4 h-4" />
                    <span>Calculate</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Error Message */}
          {error && (
            <div className="bg-red-900/20 border border-red-500/50 rounded-xl p-4">
              <div className="flex items-center space-x-2">
                <AlertCircle className="w-5 h-5 text-red-400" />
                <span className="text-red-400">{error}</span>
              </div>
            </div>
          )}

          {/* Report Summary */}
          {report && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6">
                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-400">Total Volume</p>
                    <TrendingUp className="w-5 h-5 text-blue-400" />
                  </div>
                  <p className="text-2xl font-bold text-white">{formatCurrency(report.totalVolume)}</p>
                </div>

                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-400">Gas Fees</p>
                    <DollarSign className="w-5 h-5 text-yellow-400" />
                  </div>
                  <p className="text-2xl font-bold text-white">{formatCurrency(report.totalGasFees)}</p>
                </div>

                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-400">Total Airdrop</p>
                    <DollarSign className="w-5 h-5 text-green-400" />
                  </div>
                  <p className="text-2xl font-bold text-white">{formatCurrency(report.totalCashback)}</p>
                </div>

                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-gray-400">Eligible Users</p>
                    <Users className="w-5 h-5 text-purple-400" />
                  </div>
                  <p className="text-2xl font-bold text-white">{report.eligibleUsersCount}</p>
                </div>
              </div>

              {/* Airdrop Split Breakdown */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <h3 className="text-lg font-semibold text-white mb-4">Referee Airdrop (50%)</h3>
                  <p className="text-3xl font-bold text-green-400 mb-2">
                    {formatCurrency(report.totalRefereeAmount)}
                  </p>
                  <p className="text-sm text-gray-400">
                    {airdropData?.referees.length || 0} wallets
                  </p>
                </div>

                <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                  <h3 className="text-lg font-semibold text-white mb-4">Ambassador Airdrop (50%)</h3>
                  <p className="text-3xl font-bold text-purple-400 mb-2">
                    {formatCurrency(report.totalReferrerAmount)}
                  </p>
                  <p className="text-sm text-gray-400">
                    {airdropData?.referrers.length || 0} ambassador wallets
                  </p>
                  <p className="text-xs text-gray-500 mt-2">
                    These are the ambassadors who referred eligible users. Each ambassador receives 50% of the airdrop from users they referred.
                  </p>
                </div>
              </div>

              {/* Export Buttons */}
              <div className="bg-primary-800 rounded-xl p-6 border border-primary-700">
                <div className="flex items-center justify-between mb-4">
                  <div>
                    <h3 className="text-lg font-semibold text-white mb-1">Airdrop Export</h3>
                    <p className="text-sm text-gray-400">
                      Export data for manual airdrop distribution to users and ambassadors
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    {report.status === 'CALCULATED' && (
                      <span className="flex items-center space-x-2 text-green-400 text-sm">
                        <CheckCircle className="w-4 h-4" />
                        <span>Calculated</span>
                      </span>
                    )}
                  </div>
                </div>
                
                <div className="flex flex-wrap gap-3 mb-4">
                  <button
                    onClick={exportToCSV}
                    disabled={!airdropData}
                    className="flex items-center space-x-2 bg-green-600 hover:bg-green-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg transition-colors font-medium"
                  >
                    <Download className="w-5 h-5" />
                    <span>Export CSV</span>
                  </button>
                  
                  <button
                    onClick={exportToJSON}
                    disabled={!airdropData}
                    className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg transition-colors font-medium"
                  >
                    <FileText className="w-5 h-5" />
                    <span>Export JSON</span>
                  </button>
                </div>
                
                {airdropData && (
                  <div className="bg-primary-900/50 rounded-lg p-4 border border-primary-600">
                    <div className="grid grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-gray-400">Total Recipients:</span>
                        <span className="text-white font-semibold ml-2">
                          {(airdropData.referees.length + airdropData.referrers.length).toLocaleString()}
                        </span>
                      </div>
                      <div>
                        <span className="text-gray-400">Total Amount:</span>
                        <span className="text-white font-semibold ml-2">
                          {formatCurrency(
                            airdropData.referees.reduce((sum, r) => sum + r.amount, 0) +
                            airdropData.referrers.reduce((sum, r) => sum + r.amount, 0)
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Airdrop Data Preview */}
              {airdropData && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  {/* Referees */}
                  <div className="bg-primary-800 rounded-xl border border-primary-700 overflow-hidden">
                    <div className="p-6 border-b border-primary-700">
                      <h3 className="text-lg font-semibold text-white">
                        Referees ({airdropData.referees.length})
                      </h3>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      <table className="w-full">
                        <thead className="bg-primary-700 sticky top-0">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Wallet</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Chain</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-primary-700">
                          {airdropData.referees.map((referee, index) => (
                            <tr key={index} className="hover:bg-primary-700/50">
                              <td className="px-4 py-3 text-sm text-white font-mono">
                                {referee.wallet.slice(0, 8)}...{referee.wallet.slice(-6)}
                              </td>
                              <td className="px-4 py-3 text-sm text-green-400 font-semibold">
                                {formatCurrency(referee.amount)}
                              </td>
                              <td className="px-4 py-3 text-sm text-gray-300">{referee.chain}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Referrers (Ambassadors) */}
                  <div className="bg-primary-800 rounded-xl border border-primary-700 overflow-hidden">
                    <div className="p-6 border-b border-primary-700">
                      <h3 className="text-lg font-semibold text-white">
                        Ambassadors ({airdropData.referrers.length})
                      </h3>
                      <p className="text-sm text-gray-400 mt-2">
                        These ambassadors will receive 50% of the airdrop from users they referred.
                      </p>
                    </div>
                    <div className="max-h-96 overflow-y-auto">
                      <table className="w-full">
                        <thead className="bg-primary-700 sticky top-0">
                          <tr>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Wallet</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Amount</th>
                            <th className="px-4 py-3 text-left text-xs font-medium text-gray-300 uppercase">Chain</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-primary-700">
                          {airdropData.referrers.length > 0 ? (
                            airdropData.referrers.map((referrer, index) => (
                              <tr key={index} className="hover:bg-primary-700/50">
                                <td className="px-4 py-3 text-sm text-white font-mono">
                                  {referrer.wallet.slice(0, 8)}...{referrer.wallet.slice(-6)}
                                </td>
                                <td className="px-4 py-3 text-sm text-purple-400 font-semibold">
                                  {formatCurrency(referrer.amount)}
                                </td>
                                <td className="px-4 py-3 text-sm text-gray-300">{referrer.chain}</td>
                              </tr>
                            ))
                          ) : (
                            <tr>
                              <td colSpan={3} className="px-4 py-8 text-center text-gray-400">
                                No referrers for this month
                              </td>
                            </tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* No Report Message */}
          {!report && !loading && (
            <div className="bg-primary-800 rounded-xl p-12 border border-primary-700 text-center">
              <AlertCircle className="w-12 h-12 text-gray-400 mx-auto mb-4" />
              <p className="text-gray-400 text-lg">
                No report found for {monthNames[selectedMonth - 1]} {selectedYear}
              </p>
              <p className="text-gray-500 text-sm mt-2">
                Click "Calculate" to generate the monthly report
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  )
}

