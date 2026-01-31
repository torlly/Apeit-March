import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAdminToken } from '@/lib/auth'

function normalizeChain(chain: string): 'SOL' | 'ETH' | 'BNB' | null {
  const c = (chain || '').toUpperCase()
  if (c === 'SOL' || c === 'ETH' || c === 'BNB') return c
  return null
}

function maskWallet(walletAddress: string | null | undefined): string | null {
  if (!walletAddress) return null
  const addr = walletAddress.trim()
  if (!addr) return null
  if (addr.length <= 14) return addr
  return `${addr.slice(0, 6)}...${addr.slice(-6)}`
}

const MIN_QUALIFIED_VOLUME_USD = 200

type MaskedWalletEntry = {
  masked: string | null
  chain: 'SOL' | 'ETH' | 'BNB' | null
}

type ContestWalletRow = {
  walletAddress: string
  chain: string
}

type ParticipantWithWallets = {
  id: string
  displayName: string
  createdAt: Date
  updatedAt: Date
  wallets: ContestWalletRow[]
}

export async function GET(request: NextRequest) {
  try {
    const admin = verifyAdminToken(request)
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const contest = await prisma.contest.findFirst({
      where: { isActive: true },
      orderBy: { createdAt: 'desc' },
    })

    if (!contest) {
      return NextResponse.json({
        contest: null,
        updatedAt: new Date().toISOString(),
        minQualifiedVolume: MIN_QUALIFIED_VOLUME_USD,
        leaderboard: [],
      })
    }

    const participants = await prisma.contestParticipant.findMany({
      where: { contestId: contest.id },
      include: { wallets: true },
      orderBy: { createdAt: 'asc' },
    })

    const walletAddresses = Array.from(
      new Set(
        participants
          .flatMap((p: ParticipantWithWallets) => p.wallets)
          .map((w: ContestWalletRow) => w.walletAddress.toLowerCase())
      )
    )

    const users = await prisma.user.findMany({
      where: { walletAddress: { in: walletAddresses } },
      select: { walletAddress: true, totalVolume: true },
    })

    const txCounts = await prisma.transaction.groupBy({
      by: ['userWallet'],
      where: {
        userWallet: { in: walletAddresses },
        isTaxWallet: true,
      },
      _count: { _all: true },
    })

    const volumeByWallet = new Map<string, number>()
    for (const u of users) {
      volumeByWallet.set(u.walletAddress.toLowerCase(), Number(u.totalVolume || 0))
    }

    const txCountByWallet = new Map<string, number>()
    for (const row of txCounts) {
      txCountByWallet.set(row.userWallet.toLowerCase(), row._count._all)
    }

    const leaderboard = participants
      .map((p: ParticipantWithWallets) => {
        const primaryWallet = p.wallets[0] || null
        const maskedWallets = p.wallets
          .map((w: ContestWalletRow): MaskedWalletEntry => ({
            masked: maskWallet(w.walletAddress),
            chain: normalizeChain(w.chain),
          }))
          .filter(
            (w: MaskedWalletEntry): w is { masked: string; chain: 'SOL' | 'ETH' | 'BNB' | null } =>
              Boolean(w.masked)
          )

        const totalVolume = p.wallets.reduce((sum: number, w: ContestWalletRow) => {
          return sum + (volumeByWallet.get(w.walletAddress.toLowerCase()) || 0)
        }, 0)

        const taxWalletTxCount = p.wallets.reduce((sum: number, w: ContestWalletRow) => {
          return sum + (txCountByWallet.get(w.walletAddress.toLowerCase()) || 0)
        }, 0)

        const chains = Array.from(
          new Set(
            p.wallets
              .map((w: ContestWalletRow) => normalizeChain(w.chain))
              .filter((c: 'SOL' | 'ETH' | 'BNB' | null): c is 'SOL' | 'ETH' | 'BNB' => Boolean(c))
          )
        )

        return {
          participantId: p.id,
          displayName: p.displayName,
          primaryWallet: primaryWallet
            ? {
                masked: maskWallet(primaryWallet.walletAddress),
                chain: normalizeChain(primaryWallet.chain),
              }
            : null,
          maskedWallets,
          totalVolume,
          qualified: totalVolume >= MIN_QUALIFIED_VOLUME_USD,
          taxWalletTxCount,
          walletCount: p.wallets.length,
          chains,
          joinedAt: p.createdAt,
          updatedAt: p.updatedAt,
        }
      })
      .sort((a: { totalVolume: number }, b: { totalVolume: number }) => b.totalVolume - a.totalVolume)
      .map((entry: any, idx: number) => ({ ...entry, rank: idx + 1 }))

    return NextResponse.json({
      contest: { id: contest.id, name: contest.name },
      updatedAt: new Date().toISOString(),
      minQualifiedVolume: MIN_QUALIFIED_VOLUME_USD,
      leaderboard,
    })
  } catch (error: any) {
    console.error('Error fetching admin leaderboard:', error)
    return NextResponse.json(
      {
        error: 'Failed to fetch leaderboard',
        details: process.env.NODE_ENV === 'development' ? error?.message : undefined,
      },
      { status: 500 }
    )
  }
}
