import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

type MonthlyCountRow = { month: string; count: bigint | number }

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

    const referredWallets = referredUsers.map((u) => u.walletAddress.toLowerCase())
    const txCountByWallet = new Map<string, number>()

    if (referredWallets.length > 0) {
      const grouped = await prisma.transaction.groupBy({
        by: ['userWallet'],
        where: {
          isTaxWallet: true,
          userWallet: { in: referredWallets },
        },
        _count: { _all: true },
      })

      for (const g of grouped) {
        txCountByWallet.set(String(g.userWallet || '').toLowerCase(), g._count._all)
      }
    }

    const referralsByMonth: Array<{ month: string; count: number }> = await (async () => {
      const rows = (await prisma.$queryRaw`
        SELECT to_char(date_trunc('month', "createdAt"), 'YYYY-MM') as month, COUNT(*)::bigint as count
        FROM "users"
        WHERE lower("referredBy") = ${walletAddress.toLowerCase()}
        GROUP BY 1
        ORDER BY 1 ASC
      `) as MonthlyCountRow[]

      return rows.map((r) => ({
        month: r.month,
        count: Number(r.count),
      }))
    })()

    const taxTxByMonth: Array<{ month: string; count: number }> = await (async () => {
      if (referredWallets.length === 0) return []
      const rows = (await prisma.$queryRaw`
        SELECT to_char(date_trunc('month', "timestamp"), 'YYYY-MM') as month, COUNT(*)::bigint as count
        FROM "transactions"
        WHERE "isTaxWallet" = true AND lower("userWallet") = ANY(${referredWallets})
        GROUP BY 1
        ORDER BY 1 ASC
      `) as MonthlyCountRow[]

      return rows.map((r) => ({
        month: r.month,
        count: Number(r.count),
      }))
    })()

    // Format response with additional stats
    const formattedUsers = referredUsers.map(user => {
      const totalEarnings = user.referrerSplits.reduce(
        (sum, split) => sum + Number(split.referrerAmount),
        0
      )

      const taxWalletTxCount = txCountByWallet.get(user.walletAddress.toLowerCase()) || 0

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
        taxWalletTxCount,
        referralDate: user.createdAt
      }
    })

    // Calculate summary stats
    const stats = {
      totalReferrals: referredUsers.length,
      eligibleReferrals: referredUsers.filter(u => Number(u.cashbackEligible) >= 25000).length,
      totalVolume: referredUsers.reduce((sum, u) => sum + Number(u.totalVolume), 0),
      totalEarnings: formattedUsers.reduce((sum, u) => sum + u.totalEarnings, 0),
      totalTaxWalletTxCount: formattedUsers.reduce((sum, u) => sum + (u.taxWalletTxCount || 0), 0)
    }

    return NextResponse.json({
      success: true,
      referrals: formattedUsers,
      stats,
      monthly: {
        referrals: referralsByMonth,
        taxWalletTransactions: taxTxByMonth,
      },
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




