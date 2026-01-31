import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * GET - Get all users referred by a specific ambassador
 */
export async function GET(
  request: NextRequest,
  { params }: { params: { wallet: string } }
) {
  try {
    const walletAddress = params.wallet

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    // Get all users referred by this ambassador
    const referredUsers = await prisma.user.findMany({
      where: {
        referredBy: walletAddress.toLowerCase()
      },
      include: {
        cashbacks: {
          orderBy: { createdAt: 'desc' },
          take: 1
        },
        referrerSplits: {
          where: {
            referrerWallet: walletAddress.toLowerCase()
          },
          select: {
            referrerAmount: true,
            createdAt: true
          }
        }
      },
      orderBy: { createdAt: 'desc' }
    })

    // Format response with additional stats
    const formattedUsers = referredUsers.map(user => {
      const totalEarnings = user.referrerSplits.reduce(
        (sum, split) => sum + Number(split.referrerAmount),
        0
      )

      return {
        id: user.id,
        walletAddress: user.walletAddress,
        chain: user.chain,
        totalVolume: Number(user.totalVolume),
        cashbackEligible: Number(user.cashbackEligible),
        airdropAmount: Number(user.cashbackAmount),
        status: user.status,
        isEligible: Number(user.cashbackEligible) >= 25000,
        createdAt: user.createdAt,
        lastActivity: user.lastActivity,
        totalEarnings: totalEarnings, // Total earnings for the ambassador from this user
        referralDate: user.createdAt
      }
    })

    // Calculate summary stats
    const stats = {
      totalReferrals: referredUsers.length,
      eligibleReferrals: referredUsers.filter(u => Number(u.cashbackEligible) >= 25000).length,
      totalVolume: referredUsers.reduce((sum, u) => sum + Number(u.totalVolume), 0),
      totalEarnings: formattedUsers.reduce((sum, u) => sum + u.totalEarnings, 0)
    }

    return NextResponse.json({
      success: true,
      referrals: formattedUsers,
      stats,
      ambassadorWallet: walletAddress
    })

  } catch (error) {
    console.error('Error fetching referrals:', error)
    return NextResponse.json(
      { error: 'Failed to fetch referrals' },
      { status: 500 }
    )
  }
}




