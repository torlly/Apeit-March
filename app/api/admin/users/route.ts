import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAdminToken } from '@/lib/auth'
import { Prisma } from '@prisma/client'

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
    const from = searchParams.get('from')
    const to = searchParams.get('to')

    const fromDate = (() => {
      if (!from) return null
      const d = new Date(from)
      return Number.isNaN(d.getTime()) ? null : d
    })()

    const toDate = (() => {
      if (!to) return null
      const d = new Date(to)
      return Number.isNaN(d.getTime()) ? null : d
    })()

    const txDateWhere = (() => {
      if (!fromDate && !toDate) return undefined
      const ts: any = {}
      if (fromDate) ts.gte = fromDate
      if (toDate) ts.lte = toDate
      return { timestamp: ts }
    })()

    const where: any = {}
    if (status && status !== 'all') {
      where.status = status.toUpperCase()
    }

    const userWhereSql = (() => {
      const conditions: Prisma.Sql[] = []
      if (where.status) {
        conditions.push(Prisma.sql`"status" = ${where.status}`)
      }
      if (conditions.length === 0) return Prisma.empty
      return Prisma.sql`where ${Prisma.join(conditions, Prisma.sql` and `)}`
    })()

    const statsRow = await (async () => {
      try {
        const rows = await prisma.$queryRaw<any[]>`
          select
            count(*)::int as "totalUsers",
            count(*) filter (where "status" = 'ACTIVE')::int as "activeUsers",
            count(*) filter (where coalesce("cashbackEligible", 0) >= 1000)::int as "eligibleUsers",
            coalesce(sum(coalesce("totalVolume", 0)), 0)::float8 as "totalVolume",
            coalesce(sum(coalesce("cashbackAmount", 0)), 0)::float8 as "totalCashbackOwed"
          from "User"
          ${userWhereSql}
        `
        return rows?.[0] || null
      } catch {
        return null
      }
    })()

    // Get users with pagination - single query to avoid connection pool issues
    const users = await prisma.user.findMany({
      where,
      skip: (page - 1) * limit,
      take: limit,
      orderBy: { createdAt: 'desc' },
      include: {
        transactions: {
          orderBy: { timestamp: 'desc' },
          where: txDateWhere,
          select: {
            id: true,
            timestamp: true,
            isTaxWallet: true,
            amount: true,
            chain: true,
          },
        },
        cashbacks: {
          orderBy: { createdAt: 'desc' },
          take: 1,
        },
      },
    })

    const linkedWalletRows = await (async () => {
      try {
        const userIds = users.map((u) => u.id)
        if (userIds.length === 0) return [] as any[]
        return await prisma.$queryRaw<any[]>`
          select
            "userId",
            "walletAddress",
            chain,
            "swapCount",
            "volumeUsd",
            "taxTxCount",
            "taxFeesUsd",
            "lastComputedAt"
          from public.linked_wallets
          where "userId" = any(${userIds}::text[])
        `
      } catch {
        return [] as any[]
      }
    })()

    const linkedWalletsByUserId = linkedWalletRows.reduce((acc: Record<string, any[]>, row: any) => {
      const userId = String(row.userId || '')
      if (!userId) return acc
      if (!acc[userId]) acc[userId] = []
      acc[userId].push({
        walletAddress: String(row.walletAddress || ''),
        chain: row.chain,
        swapCount: Number(row.swapCount || 0),
        volumeUsd: Number(row.volumeUsd || 0),
        taxTxCount: Number(row.taxTxCount || 0),
        taxFeesUsd: Number(row.taxFeesUsd || 0),
        lastComputedAt: row.lastComputedAt ? new Date(row.lastComputedAt).toISOString() : null,
      })
      return acc
    }, {})

    const { blockchainAPIs } = await import('@/services/blockchain-apis')
    const prices = await blockchainAPIs.getTokenPrices().catch(() => ({ SOL: 0, ETH: 0, BNB: 0 }))

    const totalUsers = Number(statsRow?.totalUsers || 0)
    const activeUsers = Number(statsRow?.activeUsers || 0)
    const eligibleUsers = Number(statsRow?.eligibleUsers || 0)
    const totalVolume = Number(statsRow?.totalVolume || 0)
    const totalCashback = Number(statsRow?.totalCashbackOwed || 0)

    // Format users for frontend
    const formattedUsers = users.map((user) => {
      const inferredChain = user.walletAddress.trim().toLowerCase().startsWith('0x') ? 'ETH' : 'SOL'

      const effectiveChain = (() => {
        // Some historical rows were stored with the wrong chain (e.g. SOL address marked as ETH).
        // Prefer inferred chain from wallet format when there is a contradiction.
        if (inferredChain === 'SOL' && user.chain !== 'SOL') return 'SOL'
        if (inferredChain === 'ETH' && user.chain === 'SOL') return 'ETH'
        return user.chain || inferredChain
      })()

      // Count total tax wallet transactions for this user (filter by isTaxWallet: true)
      const taxWalletTransactions = user.transactions.filter(tx => tx.isTaxWallet === true)
      const taxWalletTransactionCount = taxWalletTransactions.length
      const lastTransaction = taxWalletTransactions[0]?.timestamp || user.transactions[0]?.timestamp || null

      const linkedWallets = linkedWalletsByUserId[user.id] || []
      const canUseSnapshot = !txDateWhere && Array.isArray(linkedWallets) && linkedWallets.length > 0

      const snapshotTradingVolumeUsd = Array.isArray(linkedWallets) && linkedWallets.length > 0
        ? linkedWallets.reduce((sum: number, w: any) => sum + Number(w.volumeUsd || 0), 0)
        : null

      const snapshotTaxTxCount = canUseSnapshot
        ? linkedWallets.reduce((sum: number, w: any) => sum + Number(w.taxTxCount || 0), 0)
        : null

      const snapshotTaxFeesUsd = canUseSnapshot
        ? linkedWallets.reduce((sum: number, w: any) => sum + Number(w.taxFeesUsd || 0), 0)
        : null

      const computedTaxWalletFeesUsd = taxWalletTransactions.reduce((sum, tx) => {
        const amount = Math.abs(Number(tx.amount || 0))
        if (tx.chain === 'SOL') return sum + amount * (prices.SOL || 0)
        if (tx.chain === 'BNB') return sum + amount * (prices.BNB || 0)
        return sum + amount * (prices.ETH || 0)
      }, 0)

      const effectiveTaxTxCount = (snapshotTaxTxCount ?? taxWalletTransactionCount) || 0
      const effectiveTaxFeesUsd = (snapshotTaxFeesUsd ?? computedTaxWalletFeesUsd) || 0

      const taxVerified = effectiveTaxTxCount > 0

      const effectiveTradingVolumeUsd = (snapshotTradingVolumeUsd ?? Number(user.totalVolume) ?? 0) || 0

      const lastTransactionIso = (() => {
        const candidate = (user.lastActivity || lastTransaction) as any
        if (!candidate) return null
        const d = new Date(candidate)
        const t = d.getTime()
        if (Number.isNaN(t) || t <= 0) return null
        return d.toISOString()
      })()

      return {
        id: user.id,
        walletAddress: user.walletAddress,
        chain: effectiveChain,
        totalTradingVolume: effectiveTradingVolumeUsd,
        qualifiedTradingVolume: taxVerified ? effectiveTradingVolumeUsd : 0,
        taxWalletTransactions: effectiveTaxTxCount,
        taxWalletFees: Math.round(effectiveTaxFeesUsd * 100) / 100,
        taxVerified,
        linkedWallets,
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
        total: totalUsers,
        pages: Math.ceil(totalUsers / limit),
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
