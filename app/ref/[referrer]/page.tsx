'use client'

import { useEffect } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function ReferralRedirectPage() {
  const params = useParams()
  const router = useRouter()
  const referrerCode = params.referrer as string // This is now an access code, not wallet

  useEffect(() => {
    // Redirect to home page with access code in URL
    if (referrerCode) {
      router.push(`/?ref=${encodeURIComponent(referrerCode)}`)
    } else {
      router.push('/')
    }
  }, [referrerCode, router])

  return (
    <div className="min-h-screen bg-gradient-to-br from-primary-900 via-primary-800 to-primary-900 flex items-center justify-center">
      <div className="text-center">
        <div className="w-16 h-16 border-4 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p className="text-white text-lg">Redirecting...</p>
      </div>
    </div>
  )
}

