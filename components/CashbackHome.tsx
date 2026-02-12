'use client'

import { useState, useEffect } from 'react'
import Image from 'next/image'
import { useRouter, useSearchParams } from 'next/navigation'
import { Shield, Zap, DollarSign, Wallet, Search, Users } from 'lucide-react'
import Link from 'next/link'

interface EligibilityResult {
  isEligible: boolean
  tradingVolume: number
  cashbackAmount: number
  transactionCount: number
  lastTransaction: string
  chain: string
  status: 'active' | 'pending' | 'not_eligible'
}

export default function CashbackHome() {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [wallets, setWallets] = useState<Array<{ chain: 'ETH' | 'BNB' | 'SOL'; walletAddress: string }>>([
    { chain: 'ETH', walletAddress: '' },
  ])
  const [accessCode, setAccessCode] = useState('')
  const [isChecking, setIsChecking] = useState(false)
  const [walletError, setWalletError] = useState('')
  const [isValidatingWallet, setIsValidatingWallet] = useState(false)
  const [referralCodeError, setReferralCodeError] = useState('')
  const [isValidatingReferralCode, setIsValidatingReferralCode] = useState(false)
  const [isReferralCodeValid, setIsReferralCodeValid] = useState(false)

  const primaryWallet = wallets.map((w) => w.walletAddress.trim()).find((w) => w.length > 0) || ''

  // Validate referral code when user enters it
  const validateReferralCode = async (code: string) => {
    if (!code.trim()) {
      setReferralCodeError('')
      setIsReferralCodeValid(false)
      return
    }

    setIsValidatingReferralCode(true)
    setReferralCodeError('')
    setIsReferralCodeValid(false)

    try {
      const response = await fetch('/api/referral-code/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          code: code.trim(),
          walletAddress: primaryWallet.trim() // Pass wallet address to check for existing referral
        }),
      })

      const data = await response.json()

      if (data.isValid) {
        setIsReferralCodeValid(true)
        setReferralCodeError('')
      } else {
        setIsReferralCodeValid(false)
        setReferralCodeError(data.error || 'Invalid referral code')
      }
    } catch (error) {
      console.error('Error validating referral code:', error)
      setIsReferralCodeValid(false)
      setReferralCodeError('Failed to validate referral code. Please try again.')
    } finally {
      setIsValidatingReferralCode(false)
    }
  }

  // Auto-fill access code from URL parameter (if coming from referral link)
  useEffect(() => {
    const refParam = searchParams?.get('ref')
    if (refParam) {
      setAccessCode(refParam)
      // Validate the auto-filled code
      validateReferralCode(refParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  // Validate wallet address when user enters it
  const validateWallet = async (address: string) => {
    if (!address.trim()) {
      setWalletError('')
      return
    }

    // Basic format validation
    if (!/^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(address)) {
      setWalletError('Invalid wallet address format')
      return
    }

    setIsValidatingWallet(true)
    setWalletError('')

    try {
      const response = await fetch('/api/wallet/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ walletAddress: address }),
      })

      const data = await response.json()

      if (!data.isValid) {
        setWalletError('Invalid wallet address format')
      } else if (!data.isApeItWallet && data.needsTrading) {
        // Wallet is valid but hasn't traded yet - show warning but allow
        setWalletError('')
        // We'll show a warning message instead of blocking
      } else {
        setWalletError('')
      }
    } catch (error) {
      console.error('Error validating wallet:', error)
      // Don't block if validation fails - allow them to proceed to check eligibility
      setWalletError('')
    } finally {
      setIsValidatingWallet(false)
    }
    }

  const handleCheckEligibility = async () => {
    if (!primaryWallet.trim()) return
    
    // Only block if there's a format error, not if they just haven't traded yet
    if (walletError && walletError.includes('Invalid wallet address format')) {
      return // Don't proceed if wallet format is invalid
    }
    
    // Require referral code
    if (!accessCode.trim()) {
      setReferralCodeError('Referral code is required')
      return
    }

    // Validate referral code before proceeding
    if (!isReferralCodeValid) {
      // Re-validate if not already validated
      await validateReferralCode(accessCode)
      // If still invalid after validation, don't proceed
      if (!isReferralCodeValid) {
        return
      }
    }
    
    setIsChecking(true)
    
    // Build URL with required referral code
    const walletQuery = encodeURIComponent(
      JSON.stringify(
        wallets
          .map((w) => ({ chain: w.chain, walletAddress: w.walletAddress.trim() }))
          .filter((w) => w.walletAddress.length > 0)
          .slice(0, 3)
      )
    )

    const url = `/status/${encodeURIComponent(primaryWallet)}?accessCode=${encodeURIComponent(accessCode.trim())}&wallets=${walletQuery}`
    
    router.push(url)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center p-4">
      <div className="max-w-4xl w-full">
        {/* Header Section */}
        <div className="text-center mb-8 lg:mb-12">
          <div className="flex flex-col sm:flex-row items-center justify-center mb-6">
            <div className="w-12 h-12 sm:w-16 sm:h-16 relative mb-4 sm:mb-0 sm:mr-4">
              <Image
                src="/icon.jpg"
                alt="Tax AirDrop Program Icon"
                fill
                className="object-contain rounded-xl"
              />
            </div>
            <h1 className="text-2xl sm:text-3xl lg:text-4xl font-bold text-white text-center">AirDrop Program</h1>
          </div>
          
          <p className="text-lg lg:text-xl text-gray-300 mb-6 lg:mb-8 max-w-2xl mx-auto">
            Earn airdrop rewards on your trading activity. 
            Check your eligibility by entering your wallet address below. No registration required.
          </p>

          {/* Feature Badges */}
          <div className="flex flex-wrap justify-center gap-2 lg:gap-4 mb-6 lg:mb-8">
            <div className="flex items-center space-x-2 bg-green-600/20 border border-green-500/30 rounded-full px-3 lg:px-4 py-2">
              <div className="w-2 h-2 bg-green-400 rounded-full" />
              <span className="text-green-400 font-medium text-sm lg:text-base">Verified & Secure</span>
            </div>
            <div className="flex items-center space-x-2 bg-purple-600/20 border border-purple-500/30 rounded-full px-3 lg:px-4 py-2">
              <Zap className="w-4 h-4 text-purple-400" />
              <span className="text-white font-medium text-sm lg:text-base">Automatic Processing</span>
            </div>
            <div className="flex items-center space-x-2 bg-purple-600/20 border border-purple-500/30 rounded-full px-3 lg:px-4 py-2">
              <DollarSign className="w-4 h-4 text-purple-400" />
              <span className="text-white font-medium text-sm lg:text-base">$ No Fees</span>
            </div>
          </div>

        </div>

        {/* Eligibility Check Section */}
        <div className="bg-primary-800/50 backdrop-blur-sm rounded-2xl p-4 lg:p-8 border border-primary-700/50">
          <div className="text-center mb-6 lg:mb-8">
            <div className="w-12 h-12 lg:w-16 lg:h-16 bg-purple-600/20 rounded-2xl flex items-center justify-center mx-auto mb-4">
              <Wallet className="w-6 h-6 lg:w-8 lg:h-8 text-purple-400" />
            </div>
            <h2 className="text-xl lg:text-2xl font-bold text-white mb-2">Eligibility Check</h2>
            <p className="text-gray-400 text-sm lg:text-base">
              Enter your wallet address to verify your payment history and check airdrop eligibility.
            </p>
          </div>

          <div className="max-w-md mx-auto">
            <div className="mb-4 lg:mb-6">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Ape It Wallet Addresses (ETH/BNB/SOL) *
              </label>
              <div className="space-y-2">
                {wallets.map((w, idx) => (
                  <div key={idx} className="flex gap-2">
                    <select
                      value={w.chain}
                      onChange={(e) => {
                        const chain = e.target.value as 'ETH' | 'BNB' | 'SOL'
                        setWallets((prev) => prev.map((x, i) => (i === idx ? { ...x, chain } : x)))
                      }}
                      className="px-2 py-3 bg-primary-700 border border-primary-600 rounded-lg text-white text-sm"
                      disabled={isValidatingWallet}
                    >
                      <option value="ETH">ETH</option>
                      <option value="BNB">BNB</option>
                      <option value="SOL">SOL</option>
                    </select>
                    <input
                      type="text"
                      value={w.walletAddress}
                      onChange={(e) => {
                        const v = e.target.value
                        setWallets((prev) => prev.map((x, i) => (i === idx ? { ...x, walletAddress: v } : x)))

                        if (idx === 0) {
                          const timeoutId = setTimeout(() => {
                            validateWallet(v)
                          }, 500)
                          return () => clearTimeout(timeoutId)
                        }
                      }}
                      onBlur={() => {
                        if (idx === 0) validateWallet(wallets[0]?.walletAddress || '')
                      }}
                      placeholder={idx === 0 ? 'Primary wallet address' : 'Additional wallet address'}
                      className={`flex-1 px-4 py-3 bg-primary-700 border ${
                        walletError ? 'border-red-500' : 'border-primary-600'
                      } rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm`}
                      disabled={isValidatingWallet}
                    />
                    <button
                      type="button"
                      className="px-3 py-3 rounded-lg border border-primary-600 text-gray-300 disabled:opacity-50"
                      onClick={() => setWallets((prev) => prev.filter((_, i) => i !== idx))}
                      disabled={wallets.length === 1}
                      aria-label="Remove wallet"
                    >
                      ×
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={() =>
                    setWallets((prev) => (prev.length >= 3 ? prev : [...prev, { chain: 'ETH', walletAddress: '' }]))
                  }
                  className="w-full bg-primary-700 hover:bg-primary-600 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-4 py-2 rounded-lg transition-colors text-sm font-medium"
                  disabled={wallets.length >= 3}
                >
                  Add another wallet
                </button>
              </div>
              {isValidatingWallet && (
                <p className="text-xs text-blue-400 mt-1">Validating wallet address...</p>
              )}
              {walletError && (
                <p className="text-xs text-red-400 mt-1">{walletError}</p>
              )}
              {!walletError && primaryWallet && !isValidatingWallet && (
                <p className="text-xs text-green-400 mt-1">✓ Primary wallet address looks valid</p>
              )}
            </div>

            <div className="mb-4 lg:mb-6">
              <label className="block text-sm font-medium text-gray-300 mb-2">
                Referral Code *
                {accessCode && (
                  <span className="ml-2 text-xs text-green-400">✓ Auto-filled from referral link</span>
                )}
              </label>
              <input
                type="text"
                value={accessCode}
                onChange={(e) => {
                  const newCode = e.target.value.toUpperCase()
                  setAccessCode(newCode)
                  setIsReferralCodeValid(false) // Reset validation state
                  setReferralCodeError('') // Clear error
                  
                  // Validate after user stops typing (debounced)
                  if (newCode.trim()) {
                    const timeoutId = setTimeout(() => {
                      validateReferralCode(newCode)
                    }, 500)
                    return () => clearTimeout(timeoutId)
                  } else {
                    setReferralCodeError('')
                    setIsReferralCodeValid(false)
                  }
                }}
                onBlur={() => {
                  if (accessCode.trim()) {
                    validateReferralCode(accessCode)
                  }
                }}
                placeholder="Enter referral code from your ambassador/referrer"
                className={`w-full px-4 py-3 bg-primary-700 border ${
                  referralCodeError ? 'border-red-500' : isReferralCodeValid ? 'border-green-500' : 'border-primary-600'
                } rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500 focus:border-transparent text-sm uppercase`}
                required
              />
              {isValidatingReferralCode && (
                <p className="text-xs text-blue-400 mt-1">Validating referral code...</p>
              )}
              {referralCodeError && !isValidatingReferralCode && (
                <p className="text-xs text-red-400 mt-1">{referralCodeError}</p>
              )}
              {isReferralCodeValid && !isValidatingReferralCode && accessCode && (
                <p className="text-xs text-green-400 mt-1">
                  ✓ Valid referral code
                </p>
              )}
              <div className="mt-2 p-3 bg-yellow-600/20 border border-yellow-500/30 rounded-lg">
                <p className="text-xs text-yellow-300 font-medium mb-1">
                  ⚠️ Referral Code Required for Eligibility
                </p>
                <p className="text-xs text-yellow-200/80">
                  You must use a referral code from an ambassador or influencer to be eligible for airdrop rewards. This helps us track which ambassador referred you and ensures proper reward distribution.
                </p>
              </div>
            </div>

            <button
              onClick={handleCheckEligibility}
              disabled={
                !primaryWallet.trim() || 
                !accessCode.trim() || 
                isChecking || 
                !!walletError || 
                isValidatingWallet || 
                isValidatingReferralCode || 
                !isReferralCodeValid ||
                !!referralCodeError
              }
              className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white font-semibold py-3 px-6 rounded-lg transition-colors flex items-center justify-center space-x-2"
            >
              {isChecking ? (
                <>
                  <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <Search className="w-4 h-4" />
                  <span>Check Eligibility</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Additional Info */}
        <div className="text-center mt-6 lg:mt-8 space-y-4">
          <p className="text-sm text-gray-500">
            Supported chains: Solana, Ethereum, BSC
          </p>
          
          {/* Ambassador Dashboard Link */}
          <div className="pt-4 border-t border-primary-700/50">
            <p className="text-sm text-gray-400 mb-3">Are you an ambassador?</p>
            <Link
              href="/ambassador"
              className="inline-flex items-center space-x-2 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/30 text-blue-400 px-4 py-2 rounded-lg transition-colors text-sm font-medium"
            >
              <Users className="w-4 h-4" />
              <span>Access Ambassador Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
