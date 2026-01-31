import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * Link/Register access code to a wallet address
 * Users already have access codes from Ape It Wallet app
 * This links their wallet to their existing access code
 * 
 * Also used to bulk import access codes from the app
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json()
    
    // Support bulk import: { codes: [{ walletAddress, accessCode }, ...] }
    if (body.codes && Array.isArray(body.codes)) {
      const results = []
      for (const item of body.codes) {
        try {
          const { walletAddress, accessCode } = item
          if (!walletAddress || !accessCode) continue

          // Get or create user
          let user = await prisma.user.upsert({
            where: { walletAddress },
            update: {
              accessCode: accessCode.toUpperCase(),
              isApeItWallet: true
            },
            create: {
              walletAddress,
              chain: 'ETH', // Default
              accessCode: accessCode.toUpperCase(),
              isApeItWallet: true
            }
          })

          // Find or create ambassador for this user
          let ambassador = await prisma.ambassador.findUnique({
            where: { walletAddress: walletAddress.toLowerCase() }
          })

          if (!ambassador) {
            // Create ambassador if doesn't exist
            const email = `ambassador-${walletAddress.slice(0, 8)}@apeit.local`
            ambassador = await prisma.ambassador.create({
              data: {
                name: `Ambassador ${walletAddress.slice(0, 8)}`,
                email,
                password: `ambassador-${Date.now()}`, // Placeholder password
                walletAddress: walletAddress.toLowerCase(),
                chain: 'ETH', // Default
                isActive: true,
                totalReferrals: 0,
                totalEarnings: 0
              }
            })
          }

          // Create or update AccessCode record
          await prisma.accessCode.upsert({
            where: { code: accessCode.toUpperCase() },
            update: {
              ambassadorId: ambassador.id,
              ambassadorWallet: walletAddress.toLowerCase(),
              isActive: true
            },
            create: {
              code: accessCode.toUpperCase(),
              ambassadorId: ambassador.id,
              ambassadorWallet: walletAddress.toLowerCase(),
              isActive: true
            }
          })

          results.push({ walletAddress, accessCode: accessCode.toUpperCase(), success: true })
        } catch (error) {
          console.error('Error processing access code:', error)
          results.push({ walletAddress: item.walletAddress, accessCode: item.accessCode, success: false, error: String(error) })
        }
      }

      return NextResponse.json({
        success: true,
        processed: results.length,
        results
      })
    }

    // Single access code linking
    const { walletAddress, accessCode } = body

    if (!walletAddress || !accessCode) {
      return NextResponse.json(
        { error: 'Wallet address and access code are required' },
        { status: 400 }
      )
    }

    // Get or create user
    let user = await prisma.user.findUnique({
      where: { walletAddress },
    })

    if (!user) {
      // Create user if doesn't exist
      user = await prisma.user.create({
        data: {
          walletAddress,
          chain: 'ETH', // Default
          accessCode: accessCode.toUpperCase(),
          isApeItWallet: true
        }
      })
    } else {
      // Check if access code is already linked to another wallet
      const existingUserWithCode = await prisma.user.findUnique({
        where: { accessCode: accessCode.toUpperCase() }
      })

      if (existingUserWithCode && existingUserWithCode.walletAddress !== walletAddress) {
        return NextResponse.json(
          { error: 'This access code is already linked to another wallet' },
          { status: 400 }
        )
      }

      // Link access code to user
      user = await prisma.user.update({
        where: { walletAddress },
        data: { 
          accessCode: accessCode.toUpperCase(),
          isApeItWallet: true // Mark as Ape It Wallet user
        }
      })
    }

    // Find or create ambassador for this user
    let ambassador = await prisma.ambassador.findUnique({
      where: { walletAddress: walletAddress.toLowerCase() }
    })

    if (!ambassador) {
      // Create ambassador if doesn't exist
      const email = `ambassador-${walletAddress.slice(0, 8)}@apeit.local`
      ambassador = await prisma.ambassador.create({
        data: {
          name: `Ambassador ${walletAddress.slice(0, 8)}`,
          email,
          password: `ambassador-${Date.now()}`, // Placeholder password
          walletAddress: walletAddress.toLowerCase(),
          chain: 'ETH', // Default
          isActive: true,
          totalReferrals: 0,
          totalEarnings: 0
        }
      })
    }

    // Create or update AccessCode record
    await prisma.accessCode.upsert({
      where: { code: accessCode.toUpperCase() },
      update: {
        ambassadorId: ambassador.id,
        ambassadorWallet: walletAddress.toLowerCase(),
        isActive: true
      },
      create: {
        code: accessCode.toUpperCase(),
        ambassadorId: ambassador.id,
        ambassadorWallet: walletAddress.toLowerCase(),
        isActive: true
      }
    })

    return NextResponse.json({
      success: true,
      accessCode: user.accessCode,
      walletAddress: user.walletAddress,
      referralLink: `${process.env.NEXT_PUBLIC_BASE_URL || 'http://localhost:3000'}/ref/${user.accessCode}`
    })

  } catch (error) {
    console.error('Error linking access code:', error)
    return NextResponse.json(
      { error: 'Failed to link access code' },
      { status: 500 }
    )
  }
}

/**
 * Lookup access code to get referrer wallet
 */
export async function PUT(request: NextRequest) {
  try {
    const { accessCode } = await request.json()

    if (!accessCode) {
      return NextResponse.json(
        { error: 'Access code is required' },
        { status: 400 }
      )
    }

    // Look up access code
    const codeRecord = await prisma.accessCode.findUnique({
      where: { code: accessCode.toUpperCase() },
      include: {
        ambassador: true
      }
    })

    // Also check user.accessCode field
    if (!codeRecord) {
      const user = await prisma.user.findUnique({
        where: { accessCode: accessCode.toUpperCase() }
      })

      if (user) {
        return NextResponse.json({
          isValid: true,
          referrerWallet: user.walletAddress,
          accessCode: user.accessCode
        })
      }

      return NextResponse.json(
        { 
          isValid: false,
          error: 'Invalid access code' 
        },
        { status: 404 }
      )
    }

    if (!codeRecord.isActive) {
      return NextResponse.json(
        { 
          isValid: false,
          error: 'Access code is no longer active' 
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      isValid: true,
      referrerWallet: codeRecord.ambassadorWallet,
      accessCode: codeRecord.code,
      ambassadorId: codeRecord.ambassadorId
    })

  } catch (error) {
    console.error('Error looking up access code:', error)
    return NextResponse.json(
      { 
        isValid: false,
        error: 'Failed to lookup access code' 
      },
      { status: 500 }
    )
  }
}

