import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'

/**
 * Validate if a wallet address is from Ape It Wallet app
 * This checks if the wallet has transactions to tax wallets (indicating it's from the app)
 * OR you can maintain a whitelist of valid wallet addresses
 */
export async function POST(request: NextRequest) {
  try {
    const { walletAddress } = await request.json()

    if (!walletAddress) {
      return NextResponse.json(
        { error: 'Wallet address is required' },
        { status: 400 }
      )
    }

    const normalizedWalletAddress = (() => {
      const trimmed = String(walletAddress).trim()
      if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
      return trimmed
    })()

    const isEvm = normalizedWalletAddress.toLowerCase().startsWith('0x')

    // Validate wallet address format
    if (!/^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(walletAddress)) {
      return NextResponse.json(
        { 
          isValid: false,
          error: 'Invalid wallet address format' 
        },
        { status: 400 }
      )
    }

    // Method 1: Check if wallet exists in database and is marked as Ape It Wallet
    let existingUser = null
    if (process.env.DATABASE_URL) {
      try {
        existingUser = await prisma.user.findFirst({
          where: {
            walletAddress: isEvm
              ? { equals: normalizedWalletAddress, mode: 'insensitive' }
              : { equals: normalizedWalletAddress, mode: 'insensitive' },
          },
        })

        if (existingUser) {
          // If user exists and is marked as Ape It Wallet, it's valid
          if (existingUser.isApeItWallet) {
            return NextResponse.json({
              isValid: true,
              isApeItWallet: true,
              message: 'Valid Ape It Wallet address'
            })
          }
        }
      } catch (error) {
        console.error('Error checking database for user:', error)
        // Continue to other validation methods
      }
    }

    // Method 2: Check if wallet has transactions to tax wallets
    // This is the primary validation - if they've traded with tax wallets, they're using Ape It Wallet
    if (process.env.DATABASE_URL) {
      try {
        const possibleTxWallets = (() => {
          if (isEvm) return [normalizedWalletAddress]
          const lower = normalizedWalletAddress.toLowerCase()
          return lower === normalizedWalletAddress ? [normalizedWalletAddress] : [normalizedWalletAddress, lower]
        })()

        const hasTaxWalletTransactions = await prisma.transaction.findFirst({
          where: {
            isTaxWallet: true,
            OR: possibleTxWallets.map((w) => ({ userWallet: w })),
          }
        })

        if (hasTaxWalletTransactions) {
          // Mark as Ape It Wallet in database if not already marked
          if (existingUser && !existingUser.isApeItWallet) {
            try {
              await prisma.user.update({
                where: { walletAddress: existingUser.walletAddress },
                data: { isApeItWallet: true }
              })
            } catch (updateError) {
              console.error('Error updating user:', updateError)
            }
          }
          
          return NextResponse.json({
            isValid: true,
            isApeItWallet: true,
            message: 'Valid Ape It Wallet address (has tax wallet transactions)'
          })
        }
      } catch (error) {
        console.error('Error checking tax wallet transactions:', error)
        // Continue to other validation methods
      }
    }

    // Method 3: Check blockchain for transactions to tax wallets (real-time check)
    // This is the PRIMARY validation - if wallet has transactions to tax wallets, it's from Ape It Wallet
    // This works for ALL wallets, not just whitelisted ones
    try {
      const { blockchainService } = await import('@/services/blockchain')
      const { transactions } = await blockchainService.getAllTaxWalletTransactions('all')
      
      // Check if this wallet has sent transactions to tax wallets
      const hasTransactionsToTaxWallets = transactions.some(tx => 
        (tx.from?.toLowerCase() === normalizedWalletAddress.toLowerCase() && tx.isTaxWallet)
      )

      if (hasTransactionsToTaxWallets) {
        // Mark as Ape It Wallet in database
        if (process.env.DATABASE_URL) {
          try {
            if (existingUser) {
              await prisma.user.update({
                where: { walletAddress: existingUser.walletAddress },
                data: { isApeItWallet: true }
              })
            } else {
              await prisma.user.create({
                data: {
                  walletAddress: normalizedWalletAddress,
                  chain: 'ETH', // Default, will be updated
                  isApeItWallet: true
                }
              })
            }
          } catch (dbError) {
            console.error('Error saving to database:', dbError)
            // Continue even if database save fails
          }
        }
        
        return NextResponse.json({
          isValid: true,
          isApeItWallet: true,
          message: 'Valid Ape It Wallet address (found transactions to tax wallets)'
        })
      }
    } catch (error) {
      console.error('Error checking blockchain transactions:', error)
      // Don't fail validation if blockchain check fails, continue to next method
    }

    // Method 4: Check against optional whitelist from environment variable (if provided)
    // This is a FALLBACK method - only use if you want to manually whitelist specific addresses
    // Format: APEIT_WALLET_ADDRESSES=address1,address2,address3 (comma-separated)
    const apeItWalletAddresses = process.env.APEIT_WALLET_ADDRESSES
    if (apeItWalletAddresses) {
      const validAddresses = apeItWalletAddresses
        .split(',')
        .map(addr => addr.trim().toLowerCase())
        .filter(addr => addr.length > 0)
      
      if (validAddresses.includes(walletAddress.toLowerCase())) {
        // Mark as Ape It Wallet in database if not already marked
        if (process.env.DATABASE_URL && existingUser && !existingUser.isApeItWallet) {
          try {
            await prisma.user.update({
              where: { walletAddress: existingUser.walletAddress },
              data: { isApeItWallet: true }
            })
          } catch (error) {
            console.error('Error updating user:', error)
          }
        }
        
        return NextResponse.json({
          isValid: true,
          isApeItWallet: true,
          message: 'Valid Ape It Wallet address (from whitelist)'
        })
      }
    }
    
    // If no validation method confirms it's an Ape It Wallet, still allow but mark as unverified
    // They may not have traded yet, so we'll let them check eligibility
    // The status page will show they need to trade first
    return NextResponse.json({
      isValid: true, // Allow them to proceed
      isApeItWallet: false, // But mark as not verified yet
      message: 'Wallet address format is valid. If you haven\'t traded yet, you may not be eligible for cashback. Please trade using Ape It Wallet to become eligible.',
      needsTrading: true // Flag to show they need to trade
    })

  } catch (error) {
    console.error('Error validating wallet:', error)
    return NextResponse.json(
      { 
        isValid: false,
        error: 'Failed to validate wallet address' 
      },
      { status: 500 }
    )
  }
}

