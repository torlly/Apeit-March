import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAdminToken } from '@/lib/auth'

export async function GET(request: NextRequest) {
  try {
    // Verify admin authentication
    const admin = verifyAdminToken(request)
    if (!admin) {
      return NextResponse.json(
        { error: 'Unauthorized' },
        { status: 401 }
      )
    }

    const { searchParams } = new URL(request.url)
    const status = searchParams.get('status')
    const page = parseInt(searchParams.get('page') || '1')
    const limit = parseInt(searchParams.get('limit') || '50')

    const where: any = {}
    if (status && status !== 'all') {
      where.status = status.toUpperCase()
    }

    // Get users with pagination - single query to avoid connection pool issues
    const users = await prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        transactions: {
          orderBy: { timestamp: 'desc' },
          select: {
            id: true,
            timestamp: true,
            isTaxWallet: true,
          },
        },
        cashbacks: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    // Skip count query to avoid connection pool issues
    // Use a placeholder - in production, you might want to cache this
    const total = users.length

    // Calculate statistics from fetched users to minimize database queries
    // This avoids connection pool exhaustion with pgbouncer (1 connection limit)
    const totalUsers = users.length
    const activeUsers = users.filter(u => u.status === 'ACTIVE').length
    const eligibleUsers = users.filter(u => Number(u.cashbackEligible) >= 25000).length
    const totalVolume = users.reduce((sum, u) => sum + Number(u.totalVolume || 0), 0)
    const totalCashback = users.reduce((sum, u) => sum + Number(u.cashbackAmount || 0), 0)

    // Format users for frontend
    const formattedUsers = users.map((user) => {
      // Count total tax wallet transactions for this user (filter by isTaxWallet: true)
      const taxWalletTransactions = user.transactions.filter(tx => tx.isTaxWallet === true)
      const taxWalletTransactionCount = taxWalletTransactions.length
      const lastTransaction = taxWalletTransactions[0]?.timestamp || user.transactions[0]?.timestamp || null

      const lastTransactionIso = (() => {
        if (!lastTransaction) return null
        const d = new Date(lastTransaction)
        const t = d.getTime()
        if (Number.isNaN(t) || t <= 0) return null
        return d.toISOString()
      })()

      return {
        id: user.id,
        walletAddress: user.walletAddress,
        chain: user.chain,
        totalTradingVolume: Number(user.totalVolume),
        taxWalletTransactions: taxWalletTransactionCount, // Total count of transactions to tax wallets
        cashbackEligible: Number(user.cashbackEligible),
        cashbackAmount: Number(user.cashbackAmount),
        status: user.status.toLowerCase(),
        lastTransaction: lastTransactionIso,
        joinDate: user.joinDate.toISOString(),
        referredBy: user.referredBy,
        accessCode: user.accessCode,
      }
    })

    return NextResponse.json({
      users: formattedUsers,
      statistics: {
        totalUsers,
        activeUsers,
        eligibleUsers,
        totalVolume,
        totalCashbackOwed: totalCashback,
      },
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    })
  } catch (error: any) {
    console.error('Error fetching users:', error)
    console.error('Error details:', {
      message: error?.message,
      stack: error?.stack,
      code: error?.code,
    })
    return NextResponse.json(
      { 
        error: 'Failed to fetch users',
        details: process.env.NODE_ENV === 'development' ? error?.message : undefined
      },
      { status: 500 }
    )
  }
}
