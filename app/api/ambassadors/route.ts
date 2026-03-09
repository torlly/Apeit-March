import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

export async function GET(request: NextRequest) {
  try {
    // Get all access codes (both active and inactive)
    const accessCodes = await prisma.accessCode.findMany({
      orderBy: { createdAt: 'desc' }
    })

    const ambassadors = await Promise.all(
      accessCodes.map(async (code) => {
        try {
          const referrerWallet = code.ambassadorWallet.toLowerCase()
          const referredUsers = await prisma.user.findMany({
            where: { referredBy: { equals: referrerWallet, mode: 'insensitive' } },
            select: {
              id: true,
              walletAddress: true,
              cashbackEligible: true,
              cashbackAmount: true,
              totalVolume: true,
            }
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
          const totalTaxWalletTxCount = await (async () => {
            if (referredWallets.length === 0) return 0
            const rows = await prisma.$queryRaw<{ count: bigint | number }[]>`
              SELECT COUNT(*)::bigint as count
              FROM "transactions"
              WHERE "isTaxWallet" = true
                AND lower("userWallet") = ANY(${referredWallets})
            `
            return Number(rows?.[0]?.count || 0)
          })()

          const totalReferrals = referredUsers.length
          const eligibleReferrals = referredUsers.filter(
            u => Number(u.cashbackEligible) >= 1000
          ).length

          const totalVolume = referredUsers.reduce((sum, u) => {
            const snapshot = snapshotByUserId[u.id]
            const vol = snapshot?.volumeUsd != null ? Number(snapshot.volumeUsd) : Number(u.totalVolume || 0)
            return sum + (Number.isFinite(vol) ? vol : 0)
          }, 0)

          const totalSwapCount = referredUsers.reduce((sum, u) => {
            const snapshot = snapshotByUserId[u.id]
            const n = snapshot?.swapCount != null ? Number(snapshot.swapCount) : 0
            return sum + (Number.isFinite(n) ? n : 0)
          }, 0)

          const totalEarnings = referredUsers.reduce(
            (sum, u) => sum + Number(u.cashbackAmount || 0),
            0
          )

          // Get ambassador info
          let ambassador
          try {
            ambassador = await prisma.ambassador.findUnique({
              where: { id: code.ambassadorId },
              select: {
                walletAddress: true,
                chain: true,
                createdAt: true
              }
            })
          } catch (err) {
            console.error(`Error fetching ambassador ${code.ambassadorId}:`, err)
            // Continue with fallback data
          }

          return {
            id: code.id,
            code: code.code,
            referrerWallet: code.ambassadorWallet,
            referrer: ambassador || {
              walletAddress: code.ambassadorWallet,
              chain: 'ETH',
              createdAt: code.createdAt
            },
            usedCount: code.usedCount,
            isActive: code.isActive,
            createdAt: code.createdAt,
            stats: {
              totalReferrals,
              eligibleReferrals,
              totalVolume,
              totalEarnings,
              totalSwapCount,
              totalTaxWalletTxCount
            }
          }
        } catch (err) {
          console.error(`Error processing access code ${code.id}:`, err)
          // Return basic info even if there's an error
          return {
            id: code.id,
            code: code.code,
            referrerWallet: code.ambassadorWallet,
            referrer: {
              walletAddress: code.ambassadorWallet,
              chain: 'ETH',
              createdAt: code.createdAt
            },
            usedCount: code.usedCount,
            isActive: code.isActive,
            createdAt: code.createdAt,
            stats: {
              totalReferrals: 0,
              eligibleReferrals: 0,
              totalVolume: 0,
              totalEarnings: 0,
              totalSwapCount: 0
            }
          }
        }
      })
    )

    return NextResponse.json(ambassadors)
  } catch (error) {
    console.error('Error fetching ambassadors:', error)
    return NextResponse.json(
      { error: 'Failed to fetch ambassadors', details: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 }
    )
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    const { walletAddress, accessCode } = body

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    // Determine chain from wallet address format
    let chain = 'ETH'
    if (walletAddress.length > 40) {
      chain = 'SOL'
    } else if (walletAddress.startsWith('0x')) {
      chain = 'ETH'
    }

    // Check if ambassador already exists
    let ambassador = await prisma.ambassador.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    })

    // If ambassador doesn't exist, create one
    if (!ambassador) {
      // Generate placeholder email and password for ambassador
      const email = `ambassador-${walletAddress.slice(0, 8)}@apeit.local`
      const password = `ambassador-${Date.now()}` // Placeholder password
      
      ambassador = await prisma.ambassador.create({
        data: {
          name: `Ambassador ${walletAddress.slice(0, 8)}`,
          email,
          password, // In production, this should be hashed
          walletAddress: walletAddress.toLowerCase(),
          chain,
          isActive: true,
          totalReferrals: 0,
          totalEarnings: 0
        }
      })
    } else {
      // Ambassador exists - check if there's already an active access code
      const existingActiveCode = await prisma.accessCode.findFirst({
        where: {
          ambassadorId: ambassador.id,
          isActive: true
        }
      })
      
      if (existingActiveCode) {
        return NextResponse.json(
          { error: 'This ambassador already has an active access code. Please deactivate the existing one first or use a different wallet address.' },
          { status: 400 }
        )
      }
      
      // Check if there's an inactive access code - we can reactivate it or create a new one
      const existingInactiveCode = await prisma.accessCode.findFirst({
        where: {
          ambassadorId: ambassador.id,
          isActive: false
        },
        orderBy: { createdAt: 'desc' }
      })
      
      // If there's an inactive code and no access code was provided, reactivate the existing one
      if (existingInactiveCode && (!accessCode || accessCode.trim() === '')) {
        const reactivatedCode = await prisma.accessCode.update({
          where: { id: existingInactiveCode.id },
          data: { isActive: true }
        })
        
        return NextResponse.json({
          success: true,
          ambassador: {
            id: reactivatedCode.id,
            code: reactivatedCode.code,
            referrerWallet: reactivatedCode.ambassadorWallet,
            referrer: {
              walletAddress: ambassador.walletAddress,
              chain: ambassador.chain
            },
            isActive: reactivatedCode.isActive,
            createdAt: reactivatedCode.createdAt
          },
          message: 'Reactivated existing access code'
        })
      }
    }

    // Also ensure user exists in users table
    let user = await prisma.user.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    })

    if (!user) {
      user = await prisma.user.create({
        data: {
          walletAddress: walletAddress.toLowerCase(),
          chain,
          isApeItWallet: true
        }
      })
    }

    let code = accessCode?.toUpperCase().trim()
    if (!code || code === '') {
      const generateCode = () => {
        const prefix = 'APE'
        const random = Math.random().toString(36).substring(2, 11).toUpperCase()
        return `${prefix}${random}`
      }

      code = generateCode()
      let attempts = 0
      while (await prisma.accessCode.findUnique({ where: { code } })) {
        code = generateCode()
        attempts++
        if (attempts > 10) {
          return NextResponse.json(
            { error: 'Failed to generate unique access code. Please try again.' },
            { status: 500 }
          )
        }
      }
    } else {
      const existingCode = await prisma.accessCode.findUnique({
        where: { code },
        include: {
          ambassador: {
            select: {
              walletAddress: true,
              isActive: true
            }
          }
        }
      })
      if (existingCode) {
        // If the access code exists but is inactive, offer to reactivate it
        if (!existingCode.isActive) {
          const reactivatedCode = await prisma.accessCode.update({
            where: { id: existingCode.id },
            data: { isActive: true }
          })
          
          return NextResponse.json({
            success: true,
            ambassador: {
              id: reactivatedCode.id,
              code: reactivatedCode.code,
              referrerWallet: reactivatedCode.ambassadorWallet,
              referrer: {
                walletAddress: existingCode.ambassador?.walletAddress || reactivatedCode.ambassadorWallet,
                chain: 'ETH'
              },
              isActive: reactivatedCode.isActive,
              createdAt: reactivatedCode.createdAt
            },
            message: 'Reactivated existing inactive access code'
          })
        }
        
        // If it's active, check if it belongs to the same wallet
        if (existingCode.ambassadorWallet.toLowerCase() === walletAddress.toLowerCase()) {
          return NextResponse.json(
            { error: 'This wallet address already has an active access code with this code. Please use a different access code or deactivate the existing one first.' },
            { status: 400 }
          )
        }
        
        return NextResponse.json(
          { error: `Access code "${code}" already exists and belongs to another ambassador (${existingCode.ambassadorWallet.slice(0, 8)}...). Please use a different access code.` },
          { status: 400 }
        )
      }
    }

    const accessCodeRecord = await prisma.accessCode.create({
      data: {
        code,
        ambassadorId: ambassador.id,
        ambassadorWallet: walletAddress.toLowerCase(),
        isActive: true,
        usedCount: 0
      }
    })

    return NextResponse.json({
      success: true,
      ambassador: {
        id: accessCodeRecord.id,
        code: accessCodeRecord.code,
        referrerWallet: accessCodeRecord.ambassadorWallet,
        referrer: {
          walletAddress: user.walletAddress,
          chain: user.chain
        },
        isActive: accessCodeRecord.isActive,
        createdAt: accessCodeRecord.createdAt
      }
    })
  } catch (error: any) {
    console.error('Error creating ambassador:', error)
    if (error.code === 'P2002') {
      return NextResponse.json(
        { error: 'This wallet address or access code already exists' },
        { status: 400 }
      )
    }
    return NextResponse.json(
      { error: error.message || 'Failed to create ambassador' },
      { status: 500 }
    )
  }
}

export async function PUT(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const walletAddress = searchParams.get('walletAddress')
    const body = await request.json()
    const { isActive } = body

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    const accessCode = await prisma.accessCode.findFirst({
      where: { ambassadorWallet: walletAddress.toLowerCase() },
      orderBy: { createdAt: 'desc' } // Get the most recent one if multiple exist
    })

    if (!accessCode) {
      return NextResponse.json(
        { error: 'Ambassador not found' },
        { status: 404 }
      )
    }

    const updated = await prisma.accessCode.update({
      where: { id: accessCode.id },
      data: { isActive: isActive !== undefined ? isActive : true }
    })

    // Get ambassador info for response
    const ambassador = await prisma.ambassador.findUnique({
      where: { id: updated.ambassadorId },
      select: {
        walletAddress: true,
        chain: true,
        createdAt: true
      }
    })

    return NextResponse.json({
      success: true,
      ambassador: {
        id: updated.id,
        code: updated.code,
        referrerWallet: updated.ambassadorWallet,
        referrer: ambassador || {
          walletAddress: updated.ambassadorWallet,
          chain: 'ETH',
          createdAt: updated.createdAt
        },
        isActive: updated.isActive,
        createdAt: updated.createdAt
      }
    })
  } catch (error: any) {
    console.error('Error updating ambassador:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to update ambassador' },
      { status: 500 }
    )
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url)
    const walletAddress = searchParams.get('walletAddress')

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    const accessCode = await prisma.accessCode.findFirst({
      where: { ambassadorWallet: walletAddress.toLowerCase() }
    })

    if (!accessCode) {
      return NextResponse.json(
        { error: 'Ambassador not found' },
        { status: 404 }
      )
    }

    await prisma.accessCode.update({
      where: { id: accessCode.id },
      data: { isActive: false }
    })

    return NextResponse.json({
      success: true,
      message: 'Ambassador deactivated'
    })
  } catch (error: any) {
    console.error('Error deleting ambassador:', error)
    return NextResponse.json(
      { error: error.message || 'Failed to delete ambassador' },
      { status: 500 }
    )
  }
}
