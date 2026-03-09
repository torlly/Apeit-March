import { NextRequest, NextResponse } from 'next/server'
import { blockchainService } from '@/services/blockchain'
import { rateLimit } from '@/lib/rate-limit'
import { prisma } from '@/lib/prisma'

type WalletEntry = { chain?: 'SOL' | 'ETH' | 'BNB'; walletAddress: string }

function isValidWalletAddress(value: string): boolean {
  return /^(0x[a-fA-F0-9]{40}|[1-9A-HJ-NP-Za-km-z]{32,44})$/.test(value)
}

function normalizeWalletForDb(value: string): string {
  const trimmed = String(value || '').trim()
  if (!trimmed) return ''
  // EVM addresses are case-insensitive; store lowercase for consistent lookups.
  if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
  // Solana addresses are base58 and case-sensitive.
  return trimmed
}

function normalizeWalletForMatch(value: string): string {
  return normalizeWalletForDb(value)
}

export async function POST(request: NextRequest) {
  try {
    // Rate limiting
    const clientIP = request.ip || request.headers.get('x-forwarded-for') || 'unknown'
    if (!rateLimit(`eligibility:${clientIP}`, 10, 60000)) { // 10 requests per minute
      return NextResponse.json(
        { error: 'Rate limit exceeded. Please try again later.' },
        { status: 429 }
      )
    }

    const body = await request.json()
    const walletAddress: string | undefined = body?.walletAddress
    const accessCode: string | undefined = body?.accessCode
    const walletsInput: unknown = body?.wallets

    const isNonProd = process.env.NODE_ENV !== 'production'

    const wallets: Array<{ walletAddress: string; chain?: 'SOL' | 'ETH' | 'BNB' }> = (() => {
      if (Array.isArray(walletsInput)) {
        const cleaned = (walletsInput as WalletEntry[])
          .map((w) => ({
            walletAddress: String(w?.walletAddress || '').trim(),
            chain: w?.chain,
          }))
          .filter((w) => w.walletAddress.length > 0)
          .slice(0, 3)

        if (cleaned.length > 0) return cleaned
      }

      const wa = String(walletAddress || '').trim()
      return wa ? [{ walletAddress: wa }] : []
    })()

    const primaryWallet = wallets[0]?.walletAddress || ''
    const primaryWalletDb = normalizeWalletForDb(primaryWallet)

    if (!primaryWallet) {
      return NextResponse.json({ error: 'Wallet address is required' }, { status: 400 })
    }

    if (!accessCode || !accessCode.trim()) {
      if (!isNonProd) {
        return NextResponse.json(
          { error: 'Referral code is required' },
          { status: 400 }
        )
      }
    }

    for (const w of wallets) {
      if (!isValidWalletAddress(w.walletAddress)) {
        return NextResponse.json({ error: 'Invalid wallet address format' }, { status: 400 })
      }
    }

    // Validate wallet is from Ape It Wallet app
    if (process.env.DATABASE_URL) {
      try {
        const user = await prisma.user.findUnique({
          where: { walletAddress: primaryWallet }
        })
        
        // If user exists but not marked as Ape It Wallet, check validation
        if (user && !user.isApeItWallet) {
          // You can add additional validation here
          // For now, we'll mark it as Ape It Wallet if they have transactions
        } else if (!user) {
          // New user - will be marked when they register
        }
      } catch (error) {
        console.error('Error checking wallet validation:', error)
      }
    }

    const cleanedAccessCode = typeof accessCode === 'string' ? accessCode.trim() : ''

    // Check if user already has a referral code assigned (ONE REFERRAL CODE PER USER)
    let existingUser = null
    try {
      existingUser = await prisma.user.findUnique({
        where: { walletAddress: primaryWalletDb },
        select: { referredBy: true }
      })

      // If user already has a referral (referredBy is set), they cannot use a different one
      if (existingUser && existingUser.referredBy) {
        // Check if they're trying to use a different referral code
        const codeRecord = cleanedAccessCode
          ? await prisma.accessCode.findUnique({
              where: { code: cleanedAccessCode.toUpperCase() },
            })
          : null
        
        const newReferrerWallet = codeRecord?.ambassadorWallet || null
        
        // If the new referral code points to a different wallet, reject
        if (newReferrerWallet && newReferrerWallet.toLowerCase() !== existingUser.referredBy.toLowerCase()) {
          return NextResponse.json(
            { error: 'You have already used a referral code. Each user can only use one referral code.' },
            { status: 400 }
          )
        }
        
        // If they're using the same referral code, allow it (for re-checking eligibility)
        if (newReferrerWallet && newReferrerWallet.toLowerCase() === existingUser.referredBy.toLowerCase()) {
          // Continue with the same referrer
        }
      }
    } catch (error) {
      console.error('Error checking existing user referral:', error)
    }

    // Look up referrer from referral code - STRICT VALIDATION (production)
    let referrerWallet = null
    const normalizeWalletAddress = (value: string | null): string | null => {
      if (!value) return null
      const trimmed = String(value).trim()
      if (!trimmed) return null
      if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
      return trimmed
    }

    try {
      if (!cleanedAccessCode) {
        referrerWallet = null
      } else {
      // Look up referral code in access_codes table first (this is the primary source)
      const codeRecord = await prisma.accessCode.findUnique({
        where: { code: cleanedAccessCode.toUpperCase() }
      })

      if (codeRecord) {
        // Code exists - check if it's active
        if (!codeRecord.isActive) {
          return NextResponse.json(
            { error: 'This referral code is inactive. Please use an active referral code.' },
            { status: 400 }
          )
        }
        referrerWallet = codeRecord.ambassadorWallet
      } else {
        // Code doesn't exist in access_codes table - check user.accessCode as fallback (legacy support)
        const referrerUser = await prisma.user.findUnique({
          where: { accessCode: cleanedAccessCode.toUpperCase() }
        })
        
        if (referrerUser) {
          referrerWallet = referrerUser.walletAddress
        } else {
          // Code doesn't exist anywhere
          if (!isNonProd) {
            return NextResponse.json(
              { error: 'Invalid referral code. Please check your code and try again.' },
              { status: 400 }
            )
          }
          referrerWallet = null
        }
      }

      }

      referrerWallet = normalizeWalletAddress(referrerWallet)

      // Prevent self-referral
      if (referrerWallet && referrerWallet.toLowerCase() === primaryWallet.toLowerCase()) {
        return NextResponse.json(
          { error: 'You cannot use your own referral code' },
          { status: 400 }
        )
      }

      // If user already has a different referral, reject
      if (existingUser && existingUser.referredBy && 
          referrerWallet && 
          referrerWallet.toLowerCase() !== existingUser.referredBy.toLowerCase()) {
        return NextResponse.json(
          { error: 'You have already used a referral code. Each user can only use one referral code.' },
          { status: 400 }
        )
      }
    } catch (error) {
      console.error('Error looking up referral code:', error)
      // On any database error, reject in production; allow non-prod testing
      if (!isNonProd) {
        return NextResponse.json(
          { error: 'Failed to validate referral code. Please try again.' },
          { status: 500 }
        )
      }
      referrerWallet = null
    }

    console.log(`Checking eligibility for wallet: ${primaryWallet}`)

    // Trading volume must be based on real swap volume, not tax wallet / gas fees.
    // We use Moralis swap data for EVM + Solana and sum totalValueUsd.
    const { blockchainAPIs } = await import('@/services/blockchain-apis')

    let allUserTransactions: any[] = []
    let allUserSwaps: Array<{ transactionHash: string; blockTimestamp: string; chain: string; totalValueUsd: number; pairLabel?: string | null; exchangeName?: string | null }> = []
    
    // Optimized: Check cache first (cache for 5 minutes)
    const cacheKey = `eligibility:${primaryWalletDb}`
    if (process.env.DATABASE_URL) {
      try {
        const cachedUser = await prisma.user.findUnique({
          where: { walletAddress: primaryWalletDb },
          select: { 
            totalVolume: true, 
            lastActivity: true,
            cashbackEligible: true 
          }
        })
        
        // If user exists and was checked recently (within 5 minutes), use cached data
        if (cachedUser && cachedUser.lastActivity) {
          const lastCheck = new Date(cachedUser.lastActivity)
          const now = new Date()
          const minutesSinceCheck = (now.getTime() - lastCheck.getTime()) / (1000 * 60)
          
          if (minutesSinceCheck < 5 && cachedUser.totalVolume) {
            console.log(`Using cached eligibility data (checked ${minutesSinceCheck.toFixed(1)} minutes ago)`)
            // Still need to fetch fresh transactions for display, but can use cached volume
            // We'll continue but skip heavy processing if volume is already known
          }
        }
      } catch (error) {
        console.error('Error checking cache:', error)
      }
    }

    // Swap volume fetch limit (per page per wallet)
    const SWAP_LIMIT = 50
    const SWAP_MAX = 500

    // Reduced transaction limit for fee/cashback checks and display
    const TRANSACTION_LIMIT = 200
    
    const swapsByWallet = new Map<string, any[]>()
    const taxTxsByWallet = new Map<string, any[]>()

    for (const w of wallets) {
      const wa = w.walletAddress
      const isSolana = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(wa) && !wa.startsWith('0x')
      const isEthereum = /^0x[a-fA-F0-9]{40}$/.test(wa)

      // 1) Swap volume (authoritative trading volume)
      try {
        const chainForSwaps = (w.chain === 'SOL' || isSolana) ? 'SOL' : (w.chain === 'BNB' ? 'BNB' : 'ETH')
        const { swaps } = await blockchainAPIs.getWalletSwapVolumeUsd(wa, chainForSwaps as any, SWAP_LIMIT, SWAP_MAX)
        console.log(`[Swaps] ${wa} (${chainForSwaps}) fetched=${(swaps || []).length}`)
        allUserSwaps.push(...(swaps || []))
        swapsByWallet.set(normalizeWalletForDb(wa), swaps || [])
      } catch (err) {
        console.error('Error fetching swap volume:', err)
      }

      // 2) Tax-wallet/fee transactions (used for fee/cashback + validation)
      if (isSolana || w.chain === 'SOL') {
        const solTxs = await blockchainAPIs.getSolanaTransactions(wa, TRANSACTION_LIMIT).catch((err) => {
          console.error('Error fetching Solana transactions:', err)
          return []
        })
        allUserTransactions.push(...solTxs)
        taxTxsByWallet.set(
          normalizeWalletForDb(wa),
          (solTxs || []).filter((tx) => tx?.isTaxWallet)
        )
        continue
      }

      if (isEthereum || w.chain === 'ETH' || w.chain === 'BNB') {
        const [ethTxs, bnbTxs] = await Promise.all([
          blockchainAPIs.getEthereumTransactions(wa, TRANSACTION_LIMIT).catch(() => []),
          blockchainAPIs.getBSCTransactions(wa, TRANSACTION_LIMIT).catch(() => []),
        ])
        allUserTransactions.push(...ethTxs, ...bnbTxs)
        const taxTxs = ([] as any[]).concat(ethTxs || [], bnbTxs || []).filter((tx) => tx?.isTaxWallet)
        taxTxsByWallet.set(normalizeWalletForDb(wa), taxTxs)
        continue
      }

      const [solTxs, ethTxs, bnbTxs] = await Promise.all([
        blockchainAPIs.getSolanaTransactions(wa, TRANSACTION_LIMIT).catch(() => []),
        blockchainAPIs.getEthereumTransactions(wa, TRANSACTION_LIMIT).catch(() => []),
        blockchainAPIs.getBSCTransactions(wa, TRANSACTION_LIMIT).catch(() => []),
      ])
      allUserTransactions.push(...solTxs, ...ethTxs, ...bnbTxs)
      const taxTxs = ([] as any[]).concat(solTxs || [], ethTxs || [], bnbTxs || []).filter((tx) => tx?.isTaxWallet)
      taxTxsByWallet.set(normalizeWalletForDb(wa), taxTxs)
    }
    
    // Filter transactions where user sent TO tax wallets
    const walletSet = new Set(wallets.map((w) => normalizeWalletForMatch(w.walletAddress)))

    const userTransactions = allUserTransactions.filter(tx => {
      const isFromUser = walletSet.has(normalizeWalletForMatch(String(tx.from || '')))
      const isToTaxWallet = tx.isTaxWallet
      return isFromUser && isToTaxWallet
    })

    console.log(`Found ${userTransactions.length} transactions from user wallets to tax wallets`)
    console.log(`Total transactions checked: ${allUserTransactions.length}`)
    
    // Debug: Show sample of all transactions to see what we're getting
    if (allUserTransactions.length > 0 && userTransactions.length === 0) {
      console.log(`Sample of user transactions (first 5):`, allUserTransactions.slice(0, 5).map(tx => ({
        hash: tx.hash.substring(0, 20) + '...',
        from: tx.from,
        to: tx.to,
        amount: tx.amount,
        chain: tx.chain,
        isTaxWallet: tx.isTaxWallet
      })))
      
      // Check what tax wallet addresses we're looking for
      const taxWallets = {
        SOL: process.env.TAX_WALLET_SOL || '',
        ETH: process.env.TAX_WALLET_ETH || '',
        BNB: process.env.TAX_WALLET_BNB || ''
      }
      console.log(`Looking for transactions to tax wallets:`, taxWallets)
      
      // Check if any transactions have the tax wallet as destination
      const potentialTaxWalletTxs = allUserTransactions.filter(tx => {
        const taxWallet = taxWallets[tx.chain as keyof typeof taxWallets]
        return taxWallet && tx.to && normalizeWalletForMatch(String(tx.to)) === normalizeWalletForMatch(String(taxWallet))
      })
      console.log(`Found ${potentialTaxWalletTxs.length} transactions that might be to tax wallets (by direct address match)`)
    }
    
    if (userTransactions.length > 0) {
      console.log(`Transactions to tax wallets:`, userTransactions.map(tx => ({
        hash: tx.hash.substring(0, 20) + '...',
        to: tx.to,
        amount: tx.amount,
        chain: tx.chain
      })).slice(0, 5))
    }
    
    // Method 2: Also check tax wallet transactions (fallback)
    // This helps catch transactions that might not show up in user's transaction history
    if (userTransactions.length === 0) {
      console.log('No transactions found in user wallet, checking tax wallet transactions...')
      const { transactions: taxWalletTxs } = await blockchainService.getAllTaxWalletTransactions('all')
      
      const taxWalletUserTxs = taxWalletTxs.filter(tx =>
        walletSet.has(normalizeWalletForMatch(String(tx.from || ''))) &&
        tx.isTaxWallet
      )

      if (taxWalletUserTxs.length > 0) {
        console.log(`Found ${taxWalletUserTxs.length} transactions from tax wallet check`)
        userTransactions.push(...taxWalletUserTxs)
      }
    }

    // Calculate tax-wallet fees paid (USD) from tax wallet transactions.
    // This is NOT trading volume; it's used for cashback.
    const prices = await blockchainAPIs.getTokenPrices().catch(() => ({ SOL: 0, ETH: 0, BNB: 0 }))
    console.log(`Token prices: SOL=$${prices.SOL}, ETH=$${prices.ETH}, BNB=$${prices.BNB}`)

    let totalTaxWalletFeesUsd = 0
    const significantTxs: Array<{hash: string, amount: number, chain: string, usd: number}> = []

    for (const tx of userTransactions) {
      const amount = Math.abs(tx.amount)
      let amountUSD = 0

      if (tx.chain === 'SOL') amountUSD = amount * (prices.SOL || 0)
      else if (tx.chain === 'ETH') amountUSD = amount * (prices.ETH || 0)
      else if (tx.chain === 'BNB') amountUSD = amount * (prices.BNB || 0)

      totalTaxWalletFeesUsd += amountUSD

      if (amount > 0.001 && significantTxs.length < 10) {
        significantTxs.push({
          hash: tx.hash.substring(0, 20) + '...',
          amount,
          chain: tx.chain,
          usd: amountUSD,
        })
      }
    }

    // Calculate trading volume (USD) from swaps.
    const totalTradingVolumeUsd = allUserSwaps.reduce((sum, s) => sum + Number(s.totalValueUsd || 0), 0)
    console.log(`[Swaps] Total swaps=${allUserSwaps.length} totalTradingVolumeUsd=$${totalTradingVolumeUsd.toFixed(2)}`)
    
    // Log summary instead of individual transactions
    if (significantTxs.length > 0) {
      console.log(`Sample transactions (${Math.min(significantTxs.length, 5)} of ${userTransactions.length}):`, 
        significantTxs.slice(0, 5).map(tx => `${tx.amount.toFixed(6)} ${tx.chain} = $${tx.usd.toFixed(2)}`).join(', '))
    }
    console.log(`Total trading volume (swaps): $${totalTradingVolumeUsd.toFixed(2)} USD (from ${allUserSwaps.length} swaps)`)
    console.log(`Total tax-wallet fees: $${totalTaxWalletFeesUsd.toFixed(2)} USD (from ${userTransactions.length} tax-wallet transactions)`)
    
    // Check if user is eligible ($1,000+ trading volume threshold)
    const ELIGIBILITY_THRESHOLD = 1000 // $1,000 minimum trading volume
    const isEligible = totalTradingVolumeUsd >= ELIGIBILITY_THRESHOLD

    let userAccessCode: string | null = null

    if (process.env.DATABASE_URL) {
      try {
        const existingUser = await prisma.user.findUnique({
          where: { walletAddress: primaryWalletDb },
          select: { accessCode: true },
        })
        userAccessCode = existingUser?.accessCode || null
      } catch (error) {
        console.error('Error fetching user access code:', error)
      }
    }
    
    // Cashback base: tax wallet fees paid (USD). Do NOT treat this as trading volume.
    const CASHBACK_RATE = 0.01
    const totalCashbackAmount = isEligible ? totalTaxWalletFeesUsd * CASHBACK_RATE : 0
    
    // Cashback is ALWAYS given if conditions are met
    // Split 1% cashback 70/30 if referrer exists: 0.7% to user, 0.3% to ambassador
    // If no referrer: user gets full 1%
    let refereeAmount = totalCashbackAmount // Full 1% if no referrer
    let referrerAmount = 0 // 0.3% of gas fees (30% of 1%) if referrer exists
    
    if (isEligible && referrerWallet) {
      // Split 70/30: 0.7% to user, 0.3% to ambassador
      refereeAmount = totalCashbackAmount * 0.7 // 0.7% of gas fees to user
      referrerAmount = totalCashbackAmount * 0.3 // 0.3% of gas fees to ambassador
      console.log(`💰 Cashback split: $${refereeAmount.toFixed(2)} (0.7%) to user, $${referrerAmount.toFixed(2)} (0.3%) to ambassador ${referrerWallet}`)
    }

    // Swaps details for display (users should see real trading activity, not fees)
    const transactionDetails = allUserSwaps
      .map((s) => ({
        hash: s.transactionHash,
        amount: Number(s.totalValueUsd || 0),
        chain: s.chain,
        timestamp: s.blockTimestamp,
        to: s.pairLabel || s.exchangeName || '',
      }))
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
      .slice(0, 10)

    const totalSwapCount = allUserSwaps.length

    const eligibilityResult = {
      walletAddress: primaryWallet,
      isEligible,
      totalAmountSent: Math.round(totalTradingVolumeUsd * 100) / 100, // Trading volume (USD)
      airdropAmount: Math.round(totalCashbackAmount * 100) / 100,
      refereeAmount: Math.round(refereeAmount * 100) / 100,
      referrerAmount: Math.round(referrerAmount * 100) / 100,
      referrerWallet: referrerWallet,
      accessCode: userAccessCode,
      transactionCount: totalSwapCount,
      transactions: transactionDetails,
      checkedAt: new Date().toISOString(),
      threshold: ELIGIBILITY_THRESHOLD
    }

    if (isNonProd) {
      ;(eligibilityResult as any).debug = {
        swapCount: allUserSwaps.length,
        taxWalletTransactionCount: userTransactions.length,
        taxWalletFeesUsd: Math.round(totalTaxWalletFeesUsd * 100) / 100,
      }
    }

    // Store user in database (even if not eligible, to track referrals)
    if (process.env.DATABASE_URL) {
      try {
        const inferredChain: 'SOL' | 'ETH' = primaryWallet.trim().toLowerCase().startsWith('0x') ? 'ETH' : 'SOL'

        // Get or create user (mark as Ape It Wallet)
        const user = await prisma.user.upsert({
          where: { walletAddress: primaryWalletDb },
          update: {
            chain: userTransactions[0]?.chain || inferredChain,
            totalVolume: totalTradingVolumeUsd,
            cashbackEligible: isEligible ? totalTradingVolumeUsd : 0,
            cashbackAmount: isEligible ? refereeAmount : 0,
            referredBy: referrerWallet || undefined, // Store referral relationship
            isApeItWallet: true, // Mark as Ape It Wallet user
            lastActivity: new Date(),
          },
          create: {
            walletAddress: primaryWalletDb,
            chain: userTransactions[0]?.chain || inferredChain,
            totalVolume: totalTradingVolumeUsd,
            cashbackEligible: isEligible ? totalTradingVolumeUsd : 0,
            cashbackAmount: isEligible ? refereeAmount : 0,
            referredBy: referrerWallet || undefined, // Store referral relationship
            isApeItWallet: true, // Mark as Ape It Wallet user
          },
        })

        try {
          for (const w of wallets) {
            const waDb = normalizeWalletForDb(w.walletAddress)
            if (!waDb) continue

            const inferredWalletChain: 'SOL' | 'ETH' | 'BNB' = waDb.startsWith('0x') ? 'ETH' : 'SOL'
            const walletChain = (w.chain || inferredWalletChain) as any

            const walletSwaps = swapsByWallet.get(waDb) || []
            const walletSwapCount = walletSwaps.length
            const walletVolumeUsd = walletSwaps.reduce((sum, s) => sum + Number(s?.totalValueUsd || 0), 0)

            const walletTaxTxs = taxTxsByWallet.get(waDb) || []
            const walletTaxTxCount = walletTaxTxs.length
            const walletTaxFeesUsd = walletTaxTxs.reduce((sum, tx) => {
              const amount = Math.abs(Number(tx?.amount || 0))
              const chain = String(tx?.chain || walletChain)
              if (chain === 'SOL') return sum + amount * (prices.SOL || 0)
              if (chain === 'BNB') return sum + amount * (prices.BNB || 0)
              return sum + amount * (prices.ETH || 0)
            }, 0)

            await prisma.$executeRaw`
              insert into public.linked_wallets
                ("userId", "walletAddress", chain, "swapCount", "volumeUsd", "taxTxCount", "taxFeesUsd", "lastComputedAt", "createdAt", "updatedAt")
              values
                (${user.id}, ${waDb}, ${walletChain}, ${walletSwapCount}, ${walletVolumeUsd}, ${walletTaxTxCount}, ${walletTaxFeesUsd}, ${new Date()}, now(), now())
              on conflict ("userId", "walletAddress")
              do update set
                chain = excluded.chain,
                "swapCount" = excluded."swapCount",
                "volumeUsd" = excluded."volumeUsd",
                "taxTxCount" = excluded."taxTxCount",
                "taxFeesUsd" = excluded."taxFeesUsd",
                "lastComputedAt" = excluded."lastComputedAt",
                "updatedAt" = now()
            `
          }
        } catch {}

        // If user was referred and is now eligible, increment referral code usage
        // Only count as a referral when they become eligible
        if (isEligible && referrerWallet && userAccessCode) {
          const cleanedAccessCode = userAccessCode?.trim().toUpperCase()
          try {
            if (cleanedAccessCode) {
              await prisma.accessCode.updateMany({
                where: {
                  code: cleanedAccessCode,
                  ambassadorWallet: referrerWallet,
                },
                data: { usedCount: { increment: 1 } },
              })
            }
          } catch (codeError) {
            console.error('Error updating access code usage:', codeError)
          }
          console.log(`✅ Incremented referral code usage for ${cleanedAccessCode} (referrer: ${referrerWallet})`)
        }

        // Update eligibility result with user's access code (refresh from DB)
        const updatedUser = await prisma.user.findUnique({
          where: { walletAddress: primaryWalletDb },
          select: { accessCode: true }
        })
        if (updatedUser?.accessCode) {
          eligibilityResult.accessCode = updatedUser.accessCode
        }

        // Save transactions to database (upsert to avoid duplicates)
        if (userTransactions.length > 0) {
          try {
            for (const tx of userTransactions) {
              const parsedTimestamp = new Date(tx.timestamp)
              if (!tx.timestamp || Number.isNaN(parsedTimestamp.getTime())) {
                continue
              }

              await prisma.transaction.upsert({
                where: { transactionHash: tx.hash },
                update: {
                  // Update if transaction already exists
                  userWallet: primaryWalletDb,
                  amount: tx.amount,
                  gasFee: tx.gasFee || 0,
                  timestamp: parsedTimestamp,
                  isTaxWallet: true,
                },
                create: {
                  userWallet: primaryWalletDb,
                  amount: tx.amount,
                  gasFee: tx.gasFee || 0,
                  chain: tx.chain,
                  transactionHash: tx.hash,
                  timestamp: parsedTimestamp,
                  isTaxWallet: true,
                },
              })
            }
            console.log(`✅ Saved ${userTransactions.length} transactions to database`)
          } catch (txError) {
            console.error('Error saving transactions to database:', txError)
            // Continue even if transaction saving fails
          }
        }

        if (totalCashbackAmount > 0) {
          const latestTaxTx = await prisma.transaction.findFirst({
            where: { userWallet: primaryWalletDb, isTaxWallet: true },
            orderBy: { timestamp: 'desc' },
            select: { id: true },
          })

          if (latestTaxTx?.id) {
            // Create cashback record
            const cashback = await prisma.cashback.create({
              data: {
                id: latestTaxTx.id,
                userId: user.id,
                userWallet: primaryWalletDb,
                amount: totalCashbackAmount,
                status: 'PENDING',
              },
            })

            // Create cashback split if referrer exists
            if (referrerWallet && referrerAmount > 0) {
              // Get or create referrer user
              const referrerUser = await prisma.user.upsert({
                where: { walletAddress: referrerWallet },
                update: {},
                create: {
                  walletAddress: referrerWallet,
                  chain: 'ETH', // Default, will be updated when they trade
                },
              })

              const now = new Date()
              await prisma.cashbackSplit.create({
                data: {
                  cashbackId: cashback.id,
                  refereeId: user.id,
                  refereeWallet: primaryWalletDb,
                  refereeAmount: refereeAmount,
                  referrerId: referrerUser.id,
                  referrerWallet: referrerWallet,
                  referrerAmount: referrerAmount,
                  totalCashback: totalCashbackAmount,
                  month: now.getMonth() + 1,
                  year: now.getFullYear(),
                },
              })
            } else {
              // No referrer, all cashback goes to referee
              const now = new Date()
              await prisma.cashbackSplit.create({
                data: {
                  cashbackId: cashback.id,
                  refereeId: user.id,
                  refereeWallet: primaryWalletDb,
                  refereeAmount: totalCashbackAmount,
                  totalCashback: totalCashbackAmount,
                  month: now.getMonth() + 1,
                  year: now.getFullYear(),
                },
              })
            }
          }
        }

        console.log(`✅ ELIGIBLE USER STORED: ${primaryWallet} - $${totalTradingVolumeUsd} volume, $${totalCashbackAmount} cashback (Referee: $${refereeAmount}, Referrer: $${referrerAmount})`)
      } catch (error) {
        console.error('Error storing eligible user in database:', error)
        // Fallback to in-memory storage
        try {
          const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.VERCEL_URL || 'http://localhost:3000'
          await fetch(`${baseUrl}/api/eligible-users`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              walletAddress: primaryWallet,
              totalAmountSent: totalTradingVolumeUsd,
              cashbackAmount: totalCashbackAmount,
              transactionCount: transactionDetails.length,
              transactions: transactionDetails
            })
          })
        } catch (fetchError) {
          console.error('Error storing eligible user in memory:', fetchError)
        }
      }
    } else if (isEligible) {
      // No database, use in-memory storage
      console.log(`✅ ELIGIBLE USER: ${primaryWallet} - $${totalTradingVolumeUsd} volume, $${totalCashbackAmount} cashback`)
      try {
        const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || process.env.VERCEL_URL || 'http://localhost:3000'
        await fetch(`${baseUrl}/api/eligible-users`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            walletAddress: primaryWallet,
            totalAmountSent: totalTradingVolumeUsd,
            cashbackAmount: totalCashbackAmount,
            transactionCount: transactionDetails.length,
            transactions: transactionDetails
          })
        })
      } catch (error) {
        console.error('Error storing eligible user:', error)
      }
    } else {
      console.log(`❌ NOT ELIGIBLE: ${primaryWallet} - $${totalTradingVolumeUsd} volume (need $${ELIGIBILITY_THRESHOLD.toLocaleString()}+)`)
    }

    return NextResponse.json(eligibilityResult)

  } catch (error) {
    console.error('Error checking eligibility:', error)
    return NextResponse.json(
      { error: 'Failed to check eligibility' },
      { status: 500 }
    )
  }
}