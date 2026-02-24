import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import type { ContestParticipant, ContestWallet } from '@prisma/client'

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

function normalizeWalletKey(walletAddress: string): string {
  const trimmed = walletAddress.trim()
  if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
  return trimmed
}

function walletChainKey(walletAddress: string, chain: string | null | undefined): string {
  return `${normalizeWalletKey(walletAddress)}:${normalizeChain(chain || '') || ''}`
}

const MIN_QUALIFIED_VOLUME_USD = 1000

type MaskedWalletEntry = {
  masked: string | null
  chain: 'SOL' | 'ETH' | 'BNB' | null
}

type ActiveContestWindowRow = {
  id: string
  name: string
  startAt: string | null
  endAt: string | null
}

export async function GET(request: NextRequest) {
  try {
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({
        contest: { id: 'mock', name: 'Trading Volume Contest' },
        updatedAt: new Date().toISOString(),
        leaderboard: [],
        me: null,
      })
    }

    const { searchParams } = new URL(request.url)
    const participantId = searchParams.get('participantId') || null

    const contest = await (async () => {
      const columns = await prisma.$queryRaw<{ column_name: string }[]>`
        select column_name
        from information_schema.columns
        where table_schema = 'public'
          and table_name = 'contests'
          and column_name in ('startAt', 'endAt', 'startat', 'endat')
      `

      const present = new Set(columns.map((c) => c.column_name))
      const hasCamel = present.has('startAt') || present.has('endAt')
      const hasLower = present.has('startat') || present.has('endat')

      if (hasCamel) {
        const contestRows = await prisma.$queryRaw<ActiveContestWindowRow[]>`
          select id, name, "startAt", "endAt"
          from contests
          where "isActive" = true
          order by "createdAt" desc
          limit 1
        `
        return contestRows[0] || null
      }

      if (hasLower) {
        const contestRows = await prisma.$queryRaw<ActiveContestWindowRow[]>`
          select id, name, startat as "startAt", endat as "endAt"
          from contests
          where "isActive" = true
          order by "createdAt" desc
          limit 1
        `
        return contestRows[0] || null
      }

      const fallback = await prisma.contest.findFirst({
        where: { isActive: true },
        orderBy: { createdAt: 'desc' },
      })
      if (!fallback) return null
      return { id: fallback.id, name: fallback.name, startAt: null, endAt: null }
    })()

    if (!contest) {
      return NextResponse.json({
        contest: null,
        updatedAt: new Date().toISOString(),
        leaderboard: [],
        me: null,
      })
    }

    const participants = await prisma.contestParticipant.findMany({
      where: { contestId: contest.id },
      include: { wallets: true },
      orderBy: { createdAt: 'asc' },
    })

    type ParticipantWithWallets = ContestParticipant & { wallets: ContestWallet[] }

    const walletAddresses = Array.from(
      new Set(
        participants
          .flatMap((p: ParticipantWithWallets) => p.wallets)
          .map((w: ContestWallet) => normalizeWalletKey(w.walletAddress))
      )
    )

    const startAt = contest.startAt ? new Date(contest.startAt) : null
    const endAt = contest.endAt ? new Date(contest.endAt) : null

    const whereTx: any = {
      userWallet: { in: walletAddresses },
      isTaxWallet: true,
    }
    if (startAt && !Number.isNaN(startAt.getTime())) {
      whereTx.timestamp = { ...(whereTx.timestamp || {}), gte: startAt }
    }
    if (endAt && !Number.isNaN(endAt.getTime())) {
      whereTx.timestamp = { ...(whereTx.timestamp || {}), lte: endAt }
    }

    const txAgg = await prisma.transaction.groupBy({
      by: ['userWallet', 'chain'],
      where: whereTx,
      _count: { _all: true },
      _sum: { amount: true },
    })

    const volumeByWallet = new Map<string, number>()
    const txCountByWallet = new Map<string, number>()
    for (const row of txAgg) {
      const key = walletChainKey(row.userWallet, (row as any).chain)
      volumeByWallet.set(key, Number(row._sum.amount || 0))
      txCountByWallet.set(key, row._count._all)
    }

    const leaderboard = participants
      .map((p: ParticipantWithWallets) => {
        const primaryWallet = p.wallets[0] || null
        const maskedWallets = p.wallets
          .map((w: ContestWallet): MaskedWalletEntry => ({
            masked: maskWallet(w.walletAddress),
            chain: normalizeChain(w.chain),
          }))
          .filter(
            (w: MaskedWalletEntry): w is { masked: string; chain: 'SOL' | 'ETH' | 'BNB' | null } =>
              Boolean(w.masked)
          )

        const totalVolume = p.wallets.reduce((sum: number, w: ContestWallet) => {
          return sum + (volumeByWallet.get(walletChainKey(w.walletAddress, w.chain)) || 0)
        }, 0)

        const taxWalletTxCount = p.wallets.reduce((sum: number, w: ContestWallet) => {
          return sum + (txCountByWallet.get(walletChainKey(w.walletAddress, w.chain)) || 0)
        }, 0)

        const chains = Array.from(
          new Set(
            p.wallets
              .map((w: ContestWallet) => normalizeChain(w.chain))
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

    const me = participantId
      ? (() => {
          const idx = leaderboard.findIndex((x: { participantId: string }) => x.participantId === participantId)
          if (idx === -1) return null
          return leaderboard[idx]
        })()
      : null

    return NextResponse.json({
      contest: { id: contest.id, name: contest.name },
      updatedAt: new Date().toISOString(),
      minQualifiedVolume: MIN_QUALIFIED_VOLUME_USD,
      leaderboard,
      me,
    })
  } catch (error) {
    console.error('Error getting leaderboard:', error)
    return NextResponse.json({ error: 'Failed to fetch leaderboard' }, { status: 500 })
  }
}
