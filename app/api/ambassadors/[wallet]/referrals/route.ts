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

    const walletKey = (() => {
      const trimmed = String(walletAddress || '').trim()
      if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
      return trimmed
    })()

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    // Get all users referred by this ambassador
    const referredUsers = await prisma.user.findMany({
      where: {
        referredBy: { equals: walletKey, mode: 'insensitive' }
      },
      include: {
        cashbacks: {
          orderBy: { createdAt: 'desc' },
          take: 1
        },
      },
      orderBy: { createdAt: 'desc' }
    })

    const linkedWalletRows = await (async () => {
      try {
        const userIds = referredUsers.map((u) => u.id)
        if (userIds.length === 0) return [] as any[]
        return await prisma.$queryRaw<any[]>`
          select "userId", "volumeUsd", "swapCount"
          from public.linked_wallets
          where "userId" = any(${userIds}::text[])
        `
      } catch {
        return [] as any[]
      }
    })()

    const snapshotByUserId = linkedWalletRows.reduce((acc: Record<string, { volumeUsd: number; swapCount: number }>, row: any) => {
      const userId = String(row.userId || '')
      if (!userId) return acc
      acc[userId] = acc[userId] || { volumeUsd: 0, swapCount: 0 }
      acc[userId].volumeUsd += Number(row.volumeUsd || 0)
      acc[userId].swapCount += Number(row.swapCount || 0)
      return acc
    }, {})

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
        WHERE lower("referredBy") = ${walletKey.toLowerCase()}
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
      const totalEarnings = Number(user.cashbackAmount || 0)

      const snapshot = snapshotByUserId[user.id]
      const totalVolume = snapshot?.volumeUsd != null ? Number(snapshot.volumeUsd) : Number(user.totalVolume)
      const swapCount = snapshot?.swapCount != null ? Number(snapshot.swapCount) : 0

      const taxWalletTxCount = txCountByWallet.get(user.walletAddress.toLowerCase()) || 0

      return {
        id: user.id,
        walletAddress: user.walletAddress,
        chain: user.chain,
        totalVolume: Number(totalVolume || 0),
        swapCount,
        cashbackEligible: Number(user.cashbackEligible),
        airdropAmount: Number(user.cashbackAmount),
        status: user.status,
        isEligible: Number(user.cashbackEligible) >= 1000,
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
      eligibleReferrals: referredUsers.filter(u => Number(u.cashbackEligible) >= 1000).length,
      totalVolume: formattedUsers.reduce((sum, u) => sum + Number(u.totalVolume || 0), 0),
      totalEarnings: formattedUsers.reduce((sum, u) => sum + u.totalEarnings, 0),
      totalSwapCount: formattedUsers.reduce((sum, u) => sum + Number((u as any).swapCount || 0), 0),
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




