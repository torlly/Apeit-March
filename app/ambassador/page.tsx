'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Image from 'next/image'
import Link from 'next/link'
import { ArrowLeft, Wallet, Users, Search, Twitter, Send, Instagram, Music2 } from 'lucide-react'

export default function AmbassadorAccessPage() {
  const router = useRouter()
  const [walletAddress, setWalletAddress] = useState('')
  const [referralCode, setReferralCode] = useState('')
  const [error, setError] = useState('')
  const [isChecking, setIsChecking] = useState(false)
  const [action, setAction] = useState<'access' | 'create'>('access')

  const isValidWallet = (value: string) => {
    return /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(value.trim())
  }

  const handleAccessDashboard = async () => {
    if (!walletAddress.trim()) {
      setError('Please enter your wallet address')
      return
    }

    // Basic format validation
    if (!isValidWallet(walletAddress)) {
      setError('Invalid wallet address format')
      return
    }

    setIsChecking(true)
    setError('')

    try {
      // Check if wallet is an ambassador
      const response = await fetch('/api/ambassadors')
      const data = await response.json()
      const ambassador = Array.isArray(data) 
        ? data.find((a: any) => a.referrerWallet?.toLowerCase() === walletAddress.trim().toLowerCase())
        : null

      if (ambassador) {
        // Redirect to ambassador dashboard
        router.push(`/ambassador/${encodeURIComponent(walletAddress.trim())}`)
      } else {
        setError('This wallet address is not registered as an ambassador yet.')
      }
    } catch (err: any) {
      setError('Failed to verify ambassador status. Please try again.')
      console.error('Error checking ambassador status:', err)
    } finally {
      setIsChecking(false)
    }
  }

  const handleCreateReferralLink = async () => {
    if (!walletAddress.trim()) {
      setError('Please enter your wallet address')
      return
    }

    if (!isValidWallet(walletAddress)) {
      setError('Invalid wallet address format')
      return
    }

    setIsChecking(true)
    setError('')

    try {
      const response = await fetch('/api/ambassadors', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          walletAddress: walletAddress.trim(),
          accessCode: referralCode.trim() || undefined,
        }),
      })
      const data = await response.json()

      if (!response.ok || !data?.success) {
        setError(data?.error || 'Failed to create referral link. Please try again.')
        return
      }

      router.push(`/ambassador/${encodeURIComponent(walletAddress.trim())}`)
    } catch (err: any) {
      setError(err?.message || 'Failed to create referral link. Please try again.')
      console.error('Error creating ambassador:', err)
    } finally {
      setIsChecking(false)
    }
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900">
      {/* Header */}
      <div className="bg-primary-800/50 backdrop-blur-sm border-b border-primary-700">
        <div className="max-w-7xl mx-auto px-4 lg:px-6 py-4">
          <div className="flex items-center space-x-4">
            <Link 
              href="/" 
              className="flex items-center space-x-2 text-purple-400 hover:text-purple-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to Home</span>
            </Link>
            <div className="w-8 h-8 relative">
              <Image
                src="/icon.jpg"
                alt="Apeit Monitor"
                fill
                className="object-contain rounded"
              />
            </div>
            <h1 className="text-xl lg:text-2xl font-bold text-white">Ambassador Dashboard Access</h1>
          </div>
        </div>
      </div>

      <div className="min-h-[calc(100vh-80px)] px-4 lg:px-6 py-6 lg:py-10">
        <div className="max-w-7xl mx-auto">
          <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-stretch">
            <div className="hidden lg:block lg:col-span-4">
              <div className="relative h-full min-h-[560px] rounded-2xl overflow-hidden border border-primary-700 bg-primary-900/40">
                <Image
                  src="/ambassador-banner.jpeg"
                  alt="Apeit Banner"
                  fill
                  className="object-cover"
                  priority
                />
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-8 border border-primary-700">
                              <div className="w-16 h-16 bg-purple-600/20 rounded-full flex items-center justify-center mb-4">
                  <Users className="w-8 h-8 text-purple-400" />
                </div>
        <h2 className="text-base lg:text-lg font-bold text-white mb-3">
  Ambassador Dashboard
</h2>

                <p className="text-gray-300 text-sm lg:text-base mb-4">
                  Earn a 30% gas fee monthly referral bonus on every trade made by your referrals on Apeit Wallet.
                </p>
                <p className="text-sm text-gray-300 mb-4">
                  If you are not an affiliate ambassador yet, please click below to create your referral link.
                </p>

                <div className="flex items-center justify-center lg:justify-end gap-2 mb-6">
                  <button
                    type="button"
                    onClick={() => setAction('access')}
                    className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                      action === 'access'
                        ? 'bg-purple-600 text-white border-purple-500'
                        : 'bg-transparent text-gray-300 border-primary-700 hover:text-white'
                    }`}
                  >
                    Access Dashboard
                  </button>
                  <button
                    type="button"
                    onClick={() => setAction('create')}
                    className={`px-3 py-1.5 rounded-lg text-sm border transition-colors ${
                      action === 'create'
                        ? 'bg-purple-600 text-white border-purple-500'
                        : 'bg-transparent text-gray-300 border-primary-700 hover:text-white'
                    }`}
                  >
                    Create Referral Link
                  </button>
                </div>

                <div className="space-y-4">
                  <div>
                    <label className="block text-sm font-medium text-gray-300 mb-2">
                      Your Wallet Address
                    </label>
                    <div className="relative">
                      <Wallet className="w-5 h-5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={walletAddress}
                        onChange={(e) => {
                          setWalletAddress(e.target.value)
                          setError('')
                        }}
                        onKeyPress={(e) => {
                          if (e.key === 'Enter') {
                            if (action === 'create') {
                              handleCreateReferralLink()
                            } else {
                              handleAccessDashboard()
                            }
                          }
                        }}
                        placeholder="Enter your wallet address"
                        className="w-full pl-10 pr-4 py-3 bg-primary-700 border border-primary-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                    </div>
                  </div>

                  {action === 'create' && (
                    <div>
                      <label className="block text-sm font-medium text-gray-300 mb-2">
                        Referral Code (optional)
                      </label>
                      <input
                        type="text"
                        value={referralCode}
                        onChange={(e) => {
                          setReferralCode(e.target.value)
                          setError('')
                        }}
                        placeholder="e.g. APE123456"
                        className="w-full px-4 py-3 bg-primary-700 border border-primary-600 rounded-lg text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-500"
                      />
                      <p className="text-xs text-gray-500 mt-2">
                        Leave blank to generate one automatically.
                      </p>
                    </div>
                  )}

                  {error && (
                    <div className="bg-red-900/20 border border-red-500/50 rounded-lg p-3 text-red-400 text-sm">
                      {error}
                    </div>
                  )}

                  <button
                    onClick={action === 'create' ? handleCreateReferralLink : handleAccessDashboard}
                    disabled={isChecking}
                    className="w-full bg-purple-600 hover:bg-purple-700 disabled:bg-gray-600 disabled:cursor-not-allowed text-white px-6 py-3 rounded-lg transition-colors font-medium flex items-center justify-center space-x-2"
                  >
                    {isChecking ? (
                      <>
                        <div className="w-5 h-5 border-2 border-white border-t-transparent rounded-full animate-spin"></div>
                        <span>Checking...</span>
                      </>
                    ) : (
                      <>
                        <Search className="w-5 h-5" />
                        <span>{action === 'create' ? 'Create My Referral Link' : 'Access Dashboard'}</span>
                      </>
                    )}
                  </button>

                  <div className="pt-4 border-t border-primary-700">
                    <p className="text-sm text-gray-400 text-center">
                      Not an ambassador?{' '}
                      <Link href="/" className="text-purple-400 hover:text-purple-300">
                        Check your eligibility status
                      </Link>
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-4">
              <div className="bg-primary-800/50 backdrop-blur-sm rounded-xl p-8 border border-primary-700 h-full flex flex-col justify-center">


                <div className="mt-6">
                  <h3 className="text-lg font-semibold text-white mb-3">What you can do:</h3>
                  <ul className="space-y-2 text-sm text-gray-300">
                    <li className="flex items-start space-x-2">
                      <span className="text-purple-400 mt-1">•</span>
                      <span>View your referral link and referral code</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <span className="text-purple-400 mt-1">•</span>
                      <span>Track all users you've referred</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <span className="text-purple-400 mt-1">•</span>
                      <span>Monitor eligible referrals and earnings</span>
                    </li>
                    <li className="flex items-start space-x-2">
                      <span className="text-purple-400 mt-1">•</span>
                      <span>Copy and share your referral link</span>
                    </li>
                  </ul>

                  <hr className="my-6 border-primary-700" />

                  <div>
                    <h4 className="text-sm font-semibold text-white mb-2">Follow our social media</h4>
                    <div className="flex flex-wrap gap-3 text-sm">
                      <a
                        href="https://x.com/apeitwalletsa?s=11"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-purple-400 hover:text-purple-300 underline underline-offset-4"
                      >
                        <Twitter className="w-4 h-4" />
                        <span>X</span>
                      </a>
                      <a
                        href="https://t.me/apeitspotlight"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-purple-400 hover:text-purple-300 underline underline-offset-4"
                      >
                        <Send className="w-4 h-4" />
                        <span>Telegram</span>
                      </a>
                      <a
                        href="https://www.tiktok.com/@apeitwallet?_t=ZS-8zm2Hk31mZc&_r=1"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-purple-400 hover:text-purple-300 underline underline-offset-4"
                      >
                        <Music2 className="w-4 h-4" />
                        <span>TikTok</span>
                      </a>
                      <a
                        href="https://www.instagram.com/apeit_wallet?igsh=NWZnOWhuMzRoYg%3D%3D&utm_source=qr"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-purple-400 hover:text-purple-300 underline underline-offset-4"
                      >
                        <Instagram className="w-4 h-4" />
                        <span>Instagram</span>
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}



