'use client'

import { useState, useEffect } from 'react'
import { useParams, useSearchParams } from 'next/navigation'
import Image from 'next/image'
import { 
  Shield, 
  TrendingUp, 
  DollarSign, 
  Clock, 
  CheckCircle, 
  AlertCircle,
  RefreshCw,
  ArrowLeft,
  Copy,
  Check,
  ExternalLink,
  Users
} from 'lucide-react'
import Link from 'next/link'

interface EligibilityStatus {
  isEligible: boolean
  totalAmountSent: number
  airdropAmount: number
  refereeAmount?: number
  referrerAmount?: number
  referrerWallet?: string | null
  accessCode?: string | null
  transactionCount: number
  transactions: Array<{
    hash: string
    amount: number
    chain: string
    timestamp: string
    to: string
  }>
  checkedAt: string
  threshold: number
}

export default function EligibilityStatusPage() {
  const params = useParams()
  const searchParams = useSearchParams()
  const walletAddress = params.wallet as string
  const accessCode = searchParams?.get('accessCode') || undefined
  const walletsParam = searchParams?.get('wallets') || undefined
  
  const [status, setStatus] = useState<EligibilityStatus | null>(null)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [lastUpdated, setLastUpdated] = useState<Date>(new Date())
  const [copied, setCopied] = useState(false)
  const [progressStep, setProgressStep] = useState<string>('Initializing...')
  const [isAmbassador, setIsAmbassador] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const fetchStatus = async () => {
    try {
      setError(null) // Clear any previous errors
      setProgressStep('Validating wallet address...')
      
      // Simulate progress updates during fetch
      const progressInterval = setInterval(() => {
        setProgressStep((current) => {
          if (current.includes('Validating')) return 'Fetching blockchain data...'
          if (current.includes('Fetching')) return 'Processing transactions...'
          if (current.includes('Processing')) return 'Calculating volume in USD...'
          if (current.includes('Calculating')) return 'Finalizing results...'
          return current
        })
      }, 2000) // Update every 2 seconds
      
      const response = await fetch('/api/eligibility', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress, accessCode, wallets: walletsParam ? JSON.parse(decodeURIComponent(walletsParam)) : undefined }),
      })
      
      clearInterval(progressInterval)
      
      if (response.ok) {
        setProgressStep('Calculating eligibility...')
        const data = await response.json()
        setStatus(data)
        setLastUpdated(new Date())
        setProgressStep('Complete!')
        // Clear progress message after a brief moment
        setTimeout(() => setProgressStep(''), 500)
      } else {
        // Handle error response
        const errorData = await response.json().catch(() => ({ error: 'Unknown error occurred' }))
        const errorMessage = errorData.error || 'Failed to check eligibility. Please try again.'
        setError(errorMessage)
        setProgressStep('Error occurred')
        setStatus(null) // Clear status on error
      }
    } catch (error) {
      console.error('Error fetching status:', error)
      setError('Network error. Please check your connection and try again.')
      setProgressStep('Error occurred')
      setStatus(null) // Clear status on error
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }

  const handleRefresh = () => {
    setRefreshing(true)
    setLoading(true)
    setProgressStep('Initializing...')
    fetchStatus()
  }

  const checkIfAmbassador = async () => {
    try {
      const response = await fetch('/api/ambassadors')
      const data = await response.json()
      const ambassador = Array.isArray(data) 
        ? data.find((a: any) => a.referrerWallet?.toLowerCase() === walletAddress.toLowerCase())
        : null
      setIsAmbassador(!!ambassador)
    } catch (error) {
      console.error('Error checking ambassador status:', error)
    }
  }

  useEffect(() => {
    setLoading(true)
    setProgressStep('Initializing...')
    
    const loadStatus = async () => {
      await fetchStatus()
      await checkIfAmbassador()
    }
    
    loadStatus()
    
    // Set up real-time updates every 30 seconds
    const interval = setInterval(loadStatus, 30000)
    return () => clearInterval(interval)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walletAddress, accessCode])

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD'
    }).format(amount)
  }

  const formatDate = (dateString: string | null) => {
    if (!dateString) return 'No transactions yet'
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center p-4">
        <div className="text-center max-w-md w-full">
          <div className="w-16 h-16 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-6"></div>
          <p className="text-white text-xl font-semibold mb-2">Checking Eligibility</p>
          <p className="text-gray-400 text-sm mb-6">{progressStep}</p>
          
          {/* Progress Steps */}
          <div className="space-y-3 text-left bg-primary-800/50 rounded-lg p-4">
            <div className={`flex items-center space-x-3 ${progressStep.includes('Validating') || progressStep === 'Initializing...' ? 'text-purple-400' : progressStep.includes('Error') ? 'text-gray-500' : 'text-green-400'}`}>
              <div className={`w-2 h-2 rounded-full ${progressStep.includes('Validating') || progressStep === 'Initializing...' ? 'bg-purple-400 animate-pulse' : progressStep.includes('Error') ? 'bg-gray-500' : 'bg-green-400'}`}></div>
              <span className="text-sm">Validating wallet address</span>
            </div>
            <div className={`flex items-center space-x-3 ${progressStep.includes('Fetching') || progressStep.includes('Processing') ? 'text-purple-400' : progressStep.includes('Error') || progressStep === 'Initializing...' || progressStep.includes('Validating') ? 'text-gray-500' : 'text-green-400'}`}>
              <div className={`w-2 h-2 rounded-full ${progressStep.includes('Fetching') || progressStep.includes('Processing') ? 'bg-purple-400 animate-pulse' : progressStep.includes('Error') || progressStep === 'Initializing...' || progressStep.includes('Validating') ? 'bg-gray-500' : 'bg-green-400'}`}></div>
              <span className="text-sm">Fetching blockchain transactions</span>
            </div>
            <div className={`flex items-center space-x-3 ${progressStep.includes('Calculating') ? 'text-purple-400' : progressStep.includes('Error') || progressStep === 'Initializing...' || progressStep.includes('Validating') || progressStep.includes('Processing') || progressStep.includes('Fetching') ? 'text-gray-500' : 'text-green-400'}`}>
              <div className={`w-2 h-2 rounded-full ${progressStep.includes('Calculating') ? 'bg-purple-400 animate-pulse' : progressStep.includes('Error') || progressStep === 'Initializing...' || progressStep.includes('Validating') || progressStep.includes('Processing') || progressStep.includes('Fetching') ? 'bg-gray-500' : 'bg-green-400'}`}></div>
              <span className="text-sm">Calculating volume & eligibility</span>
            </div>
            <div className={`flex items-center space-x-3 ${progressStep === 'Complete!' || progressStep === 'Finalizing' ? 'text-green-400' : 'text-gray-500'}`}>
              <div className={`w-2 h-2 rounded-full ${progressStep === 'Complete!' || progressStep === 'Finalizing' ? 'bg-green-400' : 'bg-gray-500'}`}></div>
              <span className="text-sm">Finalizing results</span>
            </div>
          </div>
          
          <p className="text-gray-500 text-xs mt-6">This may take 10-30 seconds depending on transaction history</p>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900">
      {/* Header */}
      <div className="bg-primary-800/50 backdrop-blur-sm border-b border-primary-700">
        <div className="max-w-6xl mx-auto px-4 lg:px-6 py-4">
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
              <h1 className="text-xl lg:text-2xl font-bold text-white">Eligibility Status</h1>
            </div>
            
            <div className="flex flex-col sm:flex-row items-start sm:items-center space-y-2 sm:space-y-0 sm:space-x-4">
              <div className="text-sm text-gray-400">
                Last updated: {lastUpdated.toLocaleTimeString()}
              </div>
              <div className="flex items-center space-x-3">
                {isAmbassador && (
                  <Link
                    href={`/ambassador/${walletAddress}`}
                    className="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
                  >
                    <Users className="w-4 h-4" />
                    <span>Ambassador Dashboard</span>
                  </Link>
                )}
              <button
                onClick={handleRefresh}
                disabled={refreshing}
                className="flex items-center space-x-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 text-white px-4 py-2 rounded-lg transition-colors"
              >
                <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Refresh</span>
              </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-6xl mx-auto px-4 lg:px-6 py-6 lg:py-8">
        {/* Error Display */}
        {error && (
          <div className="bg-red-600/20 border border-red-500/30 rounded-xl p-6 mb-6">
            <div className="flex items-start space-x-4">
              <AlertCircle className="w-6 h-6 text-red-400 flex-shrink-0 mt-0.5" />
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-red-300 mb-2">Error</h3>
                <p className="text-red-200 mb-4">{error}</p>
                {error.includes('referral code') && (
                  <Link
                    href="/"
                    className="inline-flex items-center space-x-2 bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition-colors text-sm font-medium"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    <span>Go Back and Enter Valid Referral Code</span>
                  </Link>
                )}
              </div>
            </div>
          </div>
        )}
        
        {/* Wallet Info */}
        <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-4 lg:p-6 border border-primary-700/50 mb-6 lg:mb-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between space-y-4 sm:space-y-0">
            <div className="flex-1 min-w-0">
              <h2 className="text-lg lg:text-xl font-bold text-white mb-2">Wallet Address</h2>
              <p className="text-gray-300 font-mono text-xs lg:text-sm break-all">{walletAddress}</p>
            </div>
            <div className="text-left sm:text-right">
              <p className="text-sm text-gray-400">Chain</p>
              <p className="text-white font-semibold">
                {status?.transactions && status.transactions.length > 0 ? status.transactions[0].chain : 'Unknown'}
              </p>
            </div>
          </div>
        </div>

        {/* Status Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-6 mb-6 lg:mb-8">
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700/50">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-purple-600/20 rounded-lg">
                <TrendingUp className="w-6 h-6 text-purple-400" />
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-400">Trading Volume (USD)</p>
                <p className="text-xl font-bold text-white">
                  {status ? formatCurrency(status.totalAmountSent) : '$0'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700/50">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-green-600/20 rounded-lg">
                <DollarSign className="w-6 h-6 text-green-400" />
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-400">AirDrop Amount</p>
                <p className="text-xl font-bold text-green-400">
                  {status ? formatCurrency(status.airdropAmount) : '$0'}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700/50">
            <div className="flex items-center justify-between mb-4">
              <div className="p-3 bg-blue-600/20 rounded-lg">
                <Clock className="w-6 h-6 text-blue-400" />
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-400">Transactions</p>
                <p className="text-xl font-bold text-white">
                  {status?.transactionCount || 0}
                </p>
              </div>
            </div>
          </div>

          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700/50">
            <div className="flex items-center justify-between mb-4">
              <div className={`p-3 rounded-lg ${
                status?.isEligible 
                  ? 'bg-green-600/20' 
                  : 'bg-yellow-600/20'
              }`}>
                {status?.isEligible ? (
                  <CheckCircle className="w-6 h-6 text-green-400" />
                ) : (
                  <AlertCircle className="w-6 h-6 text-yellow-400" />
                )}
              </div>
              <div className="text-right">
                <p className="text-sm text-gray-400">Status</p>
                <p className={`text-xl font-bold ${
                  status?.isEligible ? 'text-green-400' : 'text-yellow-400'
                }`}>
                  {status?.isEligible ? 'Eligible' : 'Not Eligible'}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Main Status Display */}
        {status?.isEligible ? (
          <div className="bg-green-600/20 border border-green-500/30 rounded-xl p-8 mb-8">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-green-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <Shield className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-3xl font-bold text-green-400 mb-2">
                🎉 Congratulations! You're Eligible!
              </h3>
              <p className="text-green-300 text-lg">
                You qualify for our airdrop program
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-primary-700/50 rounded-lg p-6">
                <h4 className="text-lg font-semibold text-white mb-4">Your Rewards</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Trading Volume (USD):</span>
                    <span className="text-white font-semibold">
                      {formatCurrency(status.totalAmountSent)}
                    </span>
                  </div>
                  
                  {/* Progress Bar for Eligible Users */}
                  <div className="space-y-2 pt-2 border-t border-gray-600">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">Eligibility Progress</span>
                      <span className="text-green-400 font-semibold">100% ✓</span>
                    </div>
                    <div className="w-full bg-primary-600 rounded-full h-3">
                      <div className="bg-gradient-to-r from-green-500 to-emerald-500 h-3 rounded-full w-full flex items-center justify-center">
                        <span className="text-xs text-white font-bold">Eligible</span>
                      </div>
                    </div>
                  </div>
                  
                  <div className="flex justify-between">
                    <span className="text-gray-400">AirDrop Rate:</span>
                    <span className="text-white font-semibold">Based on gas fees</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total AirDrop:</span>
                    <span className="text-white font-semibold">
                      {formatCurrency(status.airdropAmount)}
                    </span>
                  </div>
                  {status.referrerWallet && status.refereeAmount && status.referrerAmount ? (
                    <>
                      <div className="flex justify-between border-t border-gray-600 pt-3">
                        <span className="text-green-400 font-semibold">Your Share:</span>
                        <span className="text-green-400 font-bold text-xl">
                          {formatCurrency(status.refereeAmount)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-purple-400 font-semibold">Ambassador Share:</span>
                        <span className="text-purple-400 font-bold">
                          {formatCurrency(status.referrerAmount)}
                        </span>
                      </div>
                      <div className="text-xs text-gray-500 mt-2 pt-2 border-t border-gray-600">
                        Referrer: {status.referrerWallet.slice(0, 8)}...{status.referrerWallet.slice(-6)}
                      </div>
                    </>
                  ) : (
                  <div className="flex justify-between border-t border-gray-600 pt-3">
                    <span className="text-green-400 font-semibold">Your AirDrop:</span>
                    <span className="text-green-400 font-bold text-xl">
                      {formatCurrency(status.airdropAmount)}
                    </span>
                  </div>
                  )}
                </div>
              </div>

              <div className="bg-primary-700/50 rounded-lg p-6">
                <h4 className="text-lg font-semibold text-white mb-4">Activity Summary</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Total Transactions:</span>
                    <span className="text-white font-semibold">
                      {status.transactionCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Last Transaction:</span>
                    <span className="text-white font-semibold">
                      {status?.transactions && status.transactions.length > 0 ? formatDate(status.transactions[0].timestamp) : 'No transactions'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Chain:</span>
                    <span className="text-white font-semibold">
                      {status?.transactions && status.transactions.length > 0 ? status.transactions[0].chain : 'Unknown'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="bg-yellow-600/20 border border-yellow-500/30 rounded-xl p-8 mb-8">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-yellow-500 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8 text-white" />
              </div>
              <h3 className="text-3xl font-bold text-yellow-400 mb-2">
                Not Yet Eligible
              </h3>
              <p className="text-yellow-300 text-lg mb-4">
                Keep trading to reach eligibility requirements
              </p>
              {status?.totalAmountSent === 0 && (
                <div className="bg-blue-500/20 border border-blue-500/30 rounded-lg p-4 max-w-2xl mx-auto">
                  <p className="text-blue-300 text-sm">
                    <strong>💡 Start Trading:</strong> You haven't made any transactions yet. 
                    Start trading using your Ape It Wallet to become eligible for airdrop rewards. 
                    Once you reach $25,000 in trading volume, you'll be eligible for airdrop!
                  </p>
                </div>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              <div className="bg-primary-700/50 rounded-lg p-6">
                <h4 className="text-lg font-semibold text-white mb-4">Current Progress</h4>
                <div className="space-y-4">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Current Volume (USD):</span>
                    <span className="text-white font-semibold">
                      {formatCurrency(status?.totalAmountSent || 0)}
                    </span>
                  </div>
                  
                  {/* Progress Bar */}
                  <div className="space-y-2">
                    <div className="flex justify-between text-sm">
                      <span className="text-gray-400">Progress to Eligibility</span>
                      <span className="text-white font-semibold">
                        {status?.totalAmountSent 
                          ? `${((status.totalAmountSent / 25000) * 100).toFixed(1)}%`
                          : '0%'}
                      </span>
                    </div>
                    <div className="w-full bg-primary-600 rounded-full h-4 overflow-hidden">
                      <div 
                        className="bg-gradient-to-r from-purple-500 to-blue-500 h-4 rounded-full transition-all duration-500 flex items-center justify-end pr-2"
                        style={{ 
                          width: `${Math.min(((status?.totalAmountSent || 0) / 25000) * 100, 100)}%` 
                        }}
                      >
                        {((status?.totalAmountSent || 0) / 25000) * 100 > 10 && (
                          <span className="text-xs text-white font-bold">
                            {formatCurrency(status?.totalAmountSent || 0)}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex justify-between text-xs text-gray-500">
                      <span>$0</span>
                      <span>$25,000</span>
                    </div>
                  </div>
                  
                  <div className="flex justify-between">
                    <span className="text-gray-400">Transactions:</span>
                    <span className="text-white font-semibold">
                      {status?.transactionCount || 0}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Required Volume:</span>
                    <span className="text-yellow-400 font-semibold">$25,000</span>
                  </div>
                  <div className="pt-2 border-t border-gray-600">
                    <p className="text-xs text-gray-400">
                      Remaining: {formatCurrency(Math.max(0, 25000 - (status?.totalAmountSent || 0)))}
                    </p>
                  </div>
                </div>
              </div>

              <div className="bg-primary-700/50 rounded-lg p-6">
                <h4 className="text-lg font-semibold text-white mb-4">Requirements</h4>
                <div className="space-y-3">
                  <div className="flex justify-between">
                    <span className="text-gray-400">Minimum Volume:</span>
                    <span className="text-white font-semibold">$25,000</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">Minimum Transactions:</span>
                    <span className="text-white font-semibold">1</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-400">AirDrop Rate:</span>
                    <span className="text-green-400 font-semibold">Based on gas fees</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Referral Link Generator - Show if user has access code */}
        {!loading && walletAddress && status?.isEligible && (
          <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 lg:p-8 border border-primary-700/50 mb-8">
            <div className="text-center mb-6">
              <h3 className="text-xl lg:text-2xl font-bold text-white mb-2">Share Your Referral Link</h3>
              <p className="text-gray-400">
                Share your access code with others to earn rewards
              </p>
            </div>
            <div className="max-w-2xl mx-auto">
              <div className="bg-primary-700/50 rounded-lg p-4 mb-4">
                <div className="mb-3">
                  <label className="block text-sm font-medium text-gray-300 mb-2">Your Access Code</label>
                  <input
                    type="text"
                    readOnly
                    value={status.accessCode || 'Loading...'}
                    className="w-full px-4 py-3 bg-primary-600 border border-primary-500 rounded-lg text-white text-sm font-mono text-center font-bold text-lg"
                  />
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                  <input
                    type="text"
                    readOnly
                    value={typeof window !== 'undefined' && status.accessCode ? `${window.location.origin}/ref/${status.accessCode}` : ''}
                    className="flex-1 px-4 py-3 bg-primary-600 border border-primary-500 rounded-lg text-white text-sm font-mono break-all"
                    placeholder="Your referral link will appear here"
                  />
                  <button
                    onClick={() => {
                      if (typeof window !== 'undefined' && status.accessCode) {
                        const link = `${window.location.origin}/ref/${status.accessCode}`
                        navigator.clipboard.writeText(link)
                        setCopied(true)
                        setTimeout(() => setCopied(false), 2000)
                      }
                    }}
                    disabled={!status.accessCode}
                    className="flex items-center justify-center space-x-2 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg transition-colors whitespace-nowrap font-semibold"
                  >
                    {copied ? (
                      <>
                        <Check className="w-5 h-5" />
                        <span>Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-5 h-5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
              <p className="text-xs text-gray-400 text-center">
                Share this link or your access code with friends. When they use it, you'll earn rewards!
              </p>
            </div>
          </div>
        )}

        {/* Real-time Updates Notice */}
        <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-6 border border-primary-700/50">
          <div className="flex items-center space-x-3">
            <div className="w-3 h-3 bg-green-400 rounded-full animate-pulse"></div>
            <p className="text-white">
              <span className="font-semibold">Live Updates:</span> This page automatically refreshes every 30 seconds to show your latest eligibility status and trading activity.
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}




