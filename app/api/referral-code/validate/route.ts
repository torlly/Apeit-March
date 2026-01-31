import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function POST(request: NextRequest) {
  try {
    const { code, walletAddress } = await request.json()
    
    if (!code || !code.trim()) {
      return NextResponse.json(
        { isValid: false, error: 'Referral code is required' },
        { status: 400 }
      )
    }

    const referralCode = code.toUpperCase().trim()

    // Check if code exists in access_codes table
    const codeRecord = await prisma.accessCode.findUnique({
      where: { code: referralCode },
      include: {
        ambassador: {
          select: {
            isActive: true,
            walletAddress: true
          }
        }
      }
    })

    if (codeRecord) {
      // Code exists - check if it's active
      if (!codeRecord.isActive) {
        return NextResponse.json({
          isValid: false,
          error: 'This referral code is inactive. Please use an active referral code.',
          code: referralCode
        })
      }

      // Check if ambassador is active
      if (codeRecord.ambassador && !codeRecord.ambassador.isActive) {
        return NextResponse.json({
          isValid: false,
          error: 'This referral code belongs to an inactive ambassador.',
          code: referralCode
        })
      }

      const referrerWallet = codeRecord.ambassadorWallet

      // If walletAddress is provided, check if user already has a referral
      if (walletAddress) {
        try {
          const existingUser = await prisma.user.findUnique({
            where: { walletAddress: walletAddress.toLowerCase() },
            select: { referredBy: true }
          })

          // If user already has a different referral, reject
          if (existingUser && existingUser.referredBy && 
              existingUser.referredBy.toLowerCase() !== referrerWallet.toLowerCase()) {
            return NextResponse.json({
              isValid: false,
              error: 'You have already used a referral code. Each user can only use one referral code.',
              code: referralCode
            })
          }
        } catch (error) {
          // Continue validation even if check fails
        }
      }

      return NextResponse.json({
        isValid: true,
        code: referralCode,
        ambassadorWallet: referrerWallet
      })
    }

    // Code doesn't exist in access_codes table - check user.accessCode as fallback (legacy support)
    const referrerUser = await prisma.user.findUnique({
      where: { accessCode: referralCode }
    })

    if (referrerUser) {
      const referrerWallet = referrerUser.walletAddress
      
      // If walletAddress is provided, check if user already has a referral
      if (walletAddress) {
        try {
          const existingUser = await prisma.user.findUnique({
            where: { walletAddress: walletAddress.toLowerCase() },
            select: { referredBy: true }
          })

          // If user already has a different referral, reject
          if (existingUser && existingUser.referredBy && 
              existingUser.referredBy.toLowerCase() !== referrerWallet.toLowerCase()) {
            return NextResponse.json({
              isValid: false,
              error: 'You have already used a referral code. Each user can only use one referral code.',
              code: referralCode
            })
          }
        } catch (error) {
          // Continue validation even if check fails
        }
      }

      return NextResponse.json({
        isValid: true,
        code: referralCode,
        ambassadorWallet: referrerWallet
      })
    }

    // Code doesn't exist anywhere
    return NextResponse.json({
      isValid: false,
      error: 'Invalid referral code. Please check your code and try again.',
      code: referralCode
    })

  } catch (error) {
    console.error('Error validating referral code:', error)
    return NextResponse.json(
      { isValid: false, error: 'Failed to validate referral code. Please try again.' },
      { status: 500 }
    )
  }
}

