import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const month = parseInt(searchParams.get('month') || String(new Date().getMonth() + 1))
    const year = parseInt(searchParams.get('year') || String(new Date().getFullYear()))

    if (month < 1 || month > 12) {
      return NextResponse.json(
        { error: 'Invalid month. Must be between 1 and 12.' },
        { status: 400 }
      )
    }

    if (!process.env.DATABASE_URL) {
      return NextResponse.json(
        { error: 'Database not configured' },
        { status: 500 }
      )
    }

    // Get existing report or create new one
    let report = await prisma.monthlyReport.findFirst({
      where: { month, year },
    })

    // Calculate totals for the month
    const startDate = new Date(year, month - 1, 1)
    const endDate = new Date(year, month, 0, 23, 59, 59, 999)

    // Get all transactions in the month
    // Note: We need to get transactions even if user doesn't exist in DB yet
    // So we'll process transactions and create/update users as needed
    const transactions = await prisma.transaction.findMany({
      where: {
        timestamp: {
          gte: startDate,
          lte: endDate,
        },
        isTaxWallet: true,
      },
      include: {
        user: {
          select: {
            id: true,
            walletAddress: true,
            chain: true,
            referredBy: true,
          },
        },
      },
    })

    // Calculate totals
    const totalVolume = transactions.reduce((sum, tx) => sum + Number(tx.amount), 0)
    const totalGasFees = transactions.reduce((sum, tx) => sum + Number(tx.gasFee), 0)
    const transactionCount = transactions.length

    // Process ALL transactions to calculate cashback splits
    // This ensures we include all trading activity, not just users who checked eligibility
    // Cashback is 1% of gas fees paid to tax wallets, split 70/30 (user/ambassador) when referred
    const CASHBACK_RATE = 0.01 // 1% of gas fees
    const ELIGIBILITY_THRESHOLD = 25000 // $25,000 minimum trading volume // $25,000 minimum trading volume
    
    // Group transactions by user wallet
    const transactionsByWallet = new Map<string, typeof transactions>()
    transactions.forEach(tx => {
      const wallet = tx.userWallet.toLowerCase()
      if (!transactionsByWallet.has(wallet)) {
        transactionsByWallet.set(wallet, [])
      }
      transactionsByWallet.get(wallet)!.push(tx)
    })

    // Calculate cashback for each user
    const refereeMap = new Map<string, { amount: number; chain: string }>()
    const referrerMap = new Map<string, { amount: number; chain: string }>()
    let totalCashback = 0
    let totalRefereeAmount = 0
    let totalReferrerAmount = 0

    for (const [wallet, userTxs] of Array.from(transactionsByWallet.entries())) {
      // Calculate total volume for this user (for eligibility check)
      const userVolume = userTxs.reduce((sum, tx) => sum + Number(tx.amount), 0)
      
      // Only calculate cashback if user is eligible ($25,000+ threshold)
      if (userVolume >= ELIGIBILITY_THRESHOLD) {
        // Calculate total gas fees paid by this user
        const userGasFees = userTxs.reduce((sum, tx) => sum + Number(tx.gasFee || 0), 0)
        
        // Cashback is 1% of gas fees paid
        const userCashback = userGasFees * CASHBACK_RATE
        totalCashback += userCashback

        // Get user to check for referrer
        // If user doesn't exist in DB, try to get it or use transaction data
        let user = userTxs[0].user
        let userChain = user?.chain || userTxs[0].chain || 'ETH'
        let referredBy: string | null = null

        if (user) {
          referredBy = user.referredBy || null
        } else {
          // User not in DB yet, try to get from DB or use null
          try {
            const dbUser = await prisma.user.findUnique({
              where: { walletAddress: wallet },
              select: { referredBy: true, chain: true },
            })
            if (dbUser) {
              referredBy = dbUser.referredBy || null
              userChain = dbUser.chain || userChain
            }
          } catch (err) {
            // User doesn't exist, no referrer
            referredBy = null
          }
        }

        if (referredBy) {
          // User has a referrer - split 70/30
          const refereeAmount = userCashback * 0.7
          const referrerAmount = userCashback * 0.3
          
          totalRefereeAmount += refereeAmount
          totalReferrerAmount += referrerAmount

          // Add to referee map
          const existingReferee = refereeMap.get(wallet) || { amount: 0, chain: userChain }
          refereeMap.set(wallet, {
            amount: existingReferee.amount + refereeAmount,
            chain: userChain,
          })

          // Add to referrer map
          const referrerWallet = referredBy.toLowerCase()
          const existingReferrer = referrerMap.get(referrerWallet) || { amount: 0, chain: userChain }
          referrerMap.set(referrerWallet, {
            amount: existingReferrer.amount + referrerAmount,
            chain: existingReferrer.chain || userChain,
          })
        } else {
          // No referrer - 100% to user
          totalRefereeAmount += userCashback

          const existingReferee = refereeMap.get(wallet) || { amount: 0, chain: userChain }
          refereeMap.set(wallet, {
            amount: existingReferee.amount + userCashback,
            chain: userChain,
          })
        }
      }
    }

    // Get unique eligible users (users with $25,000+ volume)
    const eligibleUsersCount = Array.from(transactionsByWallet.entries()).filter(([_, txs]) => {
      const volume = txs.reduce((sum, tx) => sum + Number(tx.amount), 0)
      return volume >= ELIGIBILITY_THRESHOLD
    }).length

    // Update or create report
    if (report) {
      report = await prisma.monthlyReport.update({
        where: { id: report.id },
        data: {
          totalVolume,
          totalGasFees,
          totalCashback,
          totalRefereeAmount,
          totalReferrerAmount,
          transactionCount,
          eligibleUsersCount,
          calculatedAt: new Date(),
          status: 'CALCULATED',
        },
      })
    } else {
      report = await prisma.monthlyReport.create({
        data: {
          month,
          year,
          totalVolume,
          totalGasFees,
          totalCashback,
          totalRefereeAmount,
          totalReferrerAmount,
          transactionCount,
          eligibleUsersCount,
          calculatedAt: new Date(),
          status: 'CALCULATED',
        },
      })
    }

    // Prepare airdrop data from calculated maps
    const airdropData = {
      referees: Array.from(refereeMap.entries()).map(([wallet, data]) => ({
        wallet,
        amount: Math.round(data.amount * 100) / 100,
        chain: data.chain,
      })),
      referrers: Array.from(referrerMap.entries()).map(([wallet, data]) => ({
        wallet,
        amount: Math.round(data.amount * 100) / 100,
        chain: data.chain,
      })),
    }

    return NextResponse.json({
      report: {
        ...report,
        totalVolume: Number(report.totalVolume),
        totalGasFees: Number(report.totalGasFees),
        totalCashback: Number(report.totalCashback),
        totalRefereeAmount: Number(report.totalRefereeAmount),
        totalReferrerAmount: Number(report.totalReferrerAmount),
      },
      airdropData,
      summary: {
        month,
        year,
        totalVolume: Math.round(totalVolume * 100) / 100,
        totalGasFees: Math.round(totalGasFees * 100) / 100,
        totalCashback: Math.round(totalCashback * 100) / 100,
        totalRefereeAmount: Math.round(totalRefereeAmount * 100) / 100,
        totalReferrerAmount: Math.round(totalReferrerAmount * 100) / 100,
        transactionCount,
        eligibleUsersCount,
      },
    })
  } catch (error) {
    console.error('Error calculating monthly report:', error)
    return NextResponse.json(
      { error: 'Failed to calculate monthly report' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const { month, year } = await request.json()

    if (!month || !year) {
      return NextResponse.json(
        { error: 'Month and year are required' },
        { status: 400 }
      )
    }

    if (month < 1 || month > 12) {
      return NextResponse.json(
        { error: 'Invalid month. Must be between 1 and 12.' },
        { status: 400 }
      )
    }

    // Trigger calculation by calling GET endpoint logic
    const url = new URL(request.url)
    url.searchParams.set('month', String(month))
    url.searchParams.set('year', String(year))
    
    const getRequest = new NextRequest(url)
    return GET(getRequest)
  } catch (error) {
    console.error('Error triggering monthly calculation:', error)
    return NextResponse.json(
      { error: 'Failed to trigger monthly calculation' },
      { status: 500 }
    )
  }
}

