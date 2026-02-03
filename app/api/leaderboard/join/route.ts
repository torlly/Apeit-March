import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

type ApeitUserRow = { walletAddress: string; chain: string | null }

const joinSchema = z.object({
  participantId: z.string().min(1).optional(),
  displayName: z.string().min(2).max(32),
  walletAddresses: z.array(z.string().min(1)).min(1).max(3),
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

    const { participantId, displayName } = parsed.data
    const walletAddresses = Array.from(
      new Set(parsed.data.walletAddresses.map((w) => normalizeWallet(w)))
    ).filter((w) => w.length > 0)

    if (walletAddresses.length === 0) {
      return NextResponse.json({ error: 'At least one wallet is required' }, { status: 400 })
    }

    if (walletAddresses.length > 3) {
      return NextResponse.json({ error: 'Maximum 3 wallets allowed' }, { status: 400 })
    }

    const walletRows: ApeitUserRow[] = await Promise.all(walletAddresses.map((wa) => resolveWalletRow(wa)))

    const contest =
      (await prisma.contest.findFirst({ where: { isActive: true }, orderBy: { createdAt: 'desc' } })) ||
      (await prisma.contest.create({
        data: { name: 'Trading Volume Contest', isActive: true },
      }))

    const participant = participantId
      ? await prisma.contestParticipant.update({
          where: { id: participantId },
          data: { displayName, contestId: contest.id },
        })
      : await prisma.contestParticipant.create({
          data: { contestId: contest.id, displayName },
        })

    await prisma.contestWallet.deleteMany({ where: { participantId: participant.id } })

    await prisma.contestWallet.createMany({
      data: walletRows.map((u: ApeitUserRow) => ({
        participantId: participant.id,
        walletAddress: normalizeWallet(u.walletAddress),
        chain: (u.chain as any) || 'ETH',
      })),
      skipDuplicates: true,
    })

    return NextResponse.json({
      success: true,
      participantId: participant.id,
    })
  } catch (error: any) {
    console.error('Error joining contest:', error)
    if (error?.code === 'P2025') {
      return NextResponse.json({ error: 'Participant not found' }, { status: 404 })
    }
    return NextResponse.json({ error: 'Failed to join contest' }, { status: 500 })
  }
}
