import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { z } from 'zod'

const lookupSchema = z.object({
  walletAddress: z.string().min(1),
})

function normalizeWallet(walletAddress: string): string {
  const trimmed = walletAddress.trim()
  if (trimmed.toLowerCase().startsWith('0x')) return trimmed.toLowerCase()
  return trimmed
}

export async function POST(request: NextRequest) {
  try {
    if (!process.env.DATABASE_URL) {
      return NextResponse.json({ error: 'Database not configured' }, { status: 500 })
    }

    const body = await request.json()
    const parsed = lookupSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Invalid input', details: parsed.error.issues },
        { status: 400 }
      )
    }

    const walletAddress = normalizeWallet(parsed.data.walletAddress)

    const wallet = await prisma.contestWallet.findFirst({
      where: { walletAddress },
      select: { participantId: true },
      orderBy: { createdAt: 'desc' },
    })

    if (!wallet) {
      return NextResponse.json({ error: 'No participant found for this wallet' }, { status: 404 })
    }

    return NextResponse.json({ success: true, participantId: wallet.participantId })
  } catch (error) {
    console.error('Error looking up participant:', error)
    return NextResponse.json({ error: 'Failed to lookup participant' }, { status: 500 })
  }
}
