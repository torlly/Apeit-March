import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAdminToken } from '@/lib/auth'

export async function POST(request: NextRequest) {
  try {
    const admin = verifyAdminToken(request)
    if (!admin) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const body = await request.json().catch(() => ({} as any))
    const userId = String(body?.userId || '')
    const status = String(body?.status || '').toUpperCase()

    if (!userId) {
      return NextResponse.json({ error: 'userId is required' }, { status: 400 })
    }

    if (!['ACTIVE', 'PENDING', 'PROCESSED', 'APPROVED', 'PAID', 'SUSPENDED'].includes(status)) {
      return NextResponse.json({ error: 'Invalid status' }, { status: 400 })
    }

    const updated = await prisma.user.update({
      where: { id: userId },
      data: { status: status as any },
      select: { id: true, walletAddress: true, status: true },
    })

    try {
      await prisma.$executeRaw`
        insert into public.admin_audit_logs ("adminEmail", action, "targetId", payload, "createdAt")
        values (${admin.email}, ${'USER_STATUS_UPDATE'}, ${updated.id}, ${JSON.stringify({ status: updated.status, walletAddress: updated.walletAddress })}::jsonb, now())
      `
    } catch {
      // ignore audit failures
    }

    return NextResponse.json({ success: true, user: updated })
  } catch (error: any) {
    return NextResponse.json(
      {
        error: 'Failed to update status',
        details: process.env.NODE_ENV === 'development' ? error?.message : undefined,
      },
      { status: 500 }
    )
  }
}
