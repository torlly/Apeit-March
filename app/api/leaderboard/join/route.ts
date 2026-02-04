import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

type ApeitUserRow = { walletAddress: string; chain: string | null }

type WalletEntry = { walletAddress: string; chain: 'SOL' | 'ETH' | 'BNB' }

const joinSchema = z.object({
  participantId: z.string().min(1).optional(),
  displayName: z.string().min(2).max(32).optional(),
  walletAddresses: z.array(z.string().min(1)).optional(),
  wallets: z
    .array(
      z.object({
        walletAddress: z.string().min(1),
        chain: z.enum(['SOL', 'ETH', 'BNB']),
      })
    )
    .min(1)
    .max(3)
    .optional(),
})

function normalizeWallet(walletAddress: string): string {
  const trimmed = walletAddress.trim()
  if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
  return trimmed
}

function walletKey(walletAddress: string): string {
  const trimmed = walletAddress.trim()
  if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
  return trimmed
}

function walletChainKey(walletAddress: string, chain: string | null | undefined): string {
  return `${walletKey(walletAddress)}:${(chain || '').toUpperCase()}`
}

function normalizeChainInput(value: unknown): 'SOL' | 'ETH' | 'BNB' | null {
  const c = String(value || '').trim().toUpperCase()
  if (c === 'SOL' || c === 'ETH' || c === 'BNB') return c
  return null
}

async function resolveWalletRow(walletAddress: string): Promise<ApeitUserRow> {
  const normalized = normalizeWallet(walletAddress)
  const isEvm = normalized.toLowerCase().startsWith('0x')

  const user = await prisma.user.findFirst({
    where: {
      walletAddress: isEvm
        ? { equals: normalized, mode: 'insensitive' }
        : { equals: normalized, mode: 'insensitive' },
    },
    select: { walletAddress: true, chain: true },
  })

  if (user) {
    return { walletAddress: normalizeWallet(user.walletAddress), chain: user.chain }
  }

  return { walletAddress: normalized, chain: isEvm ? 'ETH' : 'SOL' }
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const body = await request.json()
    const parsed = joinSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const { participantId } = parsed.data
    const displayName = (parsed.data.displayName || '').trim()
    const wallets: WalletEntry[] = (() => {
      if (Array.isArray(parsed.data.wallets) && parsed.data.wallets.length > 0) {
        const entries = parsed.data.wallets
          .map((w: any) => ({
            walletAddress: normalizeWallet(w.walletAddress),
            chain: normalizeChainInput(w.chain),
          }))
          .filter((w: any) => Boolean(w.walletAddress) && Boolean(w.chain)) as Array<{ walletAddress: string; chain: 'SOL' | 'ETH' | 'BNB' }>

        const dedup = new Map<string, WalletEntry>()
        for (const e of entries) dedup.set(walletChainKey(e.walletAddress, e.chain), e)
        return Array.from(dedup.values()).slice(0, 3)
      }

      const addrs = Array.isArray(parsed.data.walletAddresses) ? parsed.data.walletAddresses : []
      const normalized = Array.from(new Set(addrs.map((w) => normalizeWallet(w)))).filter((w) => w.length > 0)
      return normalized.slice(0, 3).map((wa) => ({
        walletAddress: wa,
        chain: wa.toLowerCase().startsWith('0x') ? 'ETH' : 'SOL',
      }))
    })()

    if (wallets.length === 0) {
      return NextResponse.json({ error: 'At least one wallet is required' }, { status: 400 })
    }

    if (wallets.length > 3) {
      return NextResponse.json({ error: 'Maximum 3 wallets allowed' }, { status: 400 })
    }

    if (!participantId && displayName.length < 2) {
      return NextResponse.json({ error: 'Trader name is required' }, { status: 400 })
    }

    const walletRows: Array<{ walletAddress: string; chain: 'SOL' | 'ETH' | 'BNB' }> = wallets.map((w) => ({
      walletAddress: normalizeWallet(w.walletAddress),
      chain: w.chain,
    }))

    const contest =
      (await prisma.contest.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } })) ||
      (await prisma.contest.create({
        data: { name: 'Trading Volume Contest', isActive: true },
      }))

    const participant = await (async () => {
      if (participantId) {
        const existing = await prisma.contestParticipant.findUnique({
          where: { id: participantId },
          select: { id: true, displayName: true },
        })

        if (existing) {
          return await prisma.contestParticipant.update({
            where: { id: participantId },
            data: {
              contestId: contest.id,
              // Do not allow changing trader name after first join.
              displayName: existing.displayName,
            },
          })
        }
      }

      return await prisma.contestParticipant.create({
        data: { contestId: contest.id, displayName },
      })
    })()

    const existingWallets = await prisma.contestWallet.findMany({
      where: { participantId: participant.id },
      select: { walletAddress: true, chain: true },
      orderBy: { createdAt: 'asc' },
    })

    const existingKeys = new Set(existingWallets.map((w) => walletChainKey(w.walletAddress, w.chain)))

    const newWalletRows = walletRows.filter((w) => !existingKeys.has(walletChainKey(w.walletAddress, w.chain)))
    const totalAfter = existingWallets.length + newWalletRows.length
    if (totalAfter > 3) {
      return NextResponse.json(
        { error: `Maximum 3 wallets allowed. You already have ${existingWallets.length}.` },
        { status: 400 }
      )
    }

    if (newWalletRows.length > 0) {
      const result = await prisma.contestWallet.createMany({
        data: newWalletRows.map((u) => ({
          participantId: participant.id,
          walletAddress: normalizeWallet(u.walletAddress),
          chain: u.chain,
        })),
        skipDuplicates: true,
      })

      if (result.count < newWalletRows.length) {
        return NextResponse.json(
          {
            error:
              'Could not add one or more wallets. This usually happens when the database still enforces uniqueness by (participantId, walletAddress) instead of (participantId, walletAddress, chain). Please update the unique constraint to include chain, then try again.',
          },
          { status: 409 }
        )
      }
    }

    return NextResponse.json({
      success: true,
      participantId: participant.id,
    })
  } catch (error: any) {
    console.error('Error joining contest:', error)
    if (error?.code === 'P2002') {
      return NextResponse.json({ error: 'Duplicate wallet or participant entry' }, { status: 409 })
    }
    return NextResponse.json({ error: 'Failed to join contest' }, { status: 500 })
  }
}
