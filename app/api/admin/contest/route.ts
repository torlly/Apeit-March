import { NextRequest, NextResponse } from 'next/server'
import { prisma } from '@/lib/prisma'
import { verifyAdminToken } from '@/lib/auth'

type ActiveContestRow = {
  id: string
  name: string
  isActive: boolean
  startAt: string | null
  endAt: string | null
  createdAt: string | null
}

function parseIsoOrNull(value: unknown): string | null {
  if (!value || typeof value !== 'string') return null
  const d = new Date(value)
  const t = d.getTime()
  if (Number.isNaN(t) || t <= 0) return null
  return d.toISOString()
}

export async function GET(request: NextRequest) {
  try {
    const admin = verifyAdminToken(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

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

    const rows = hasCamel
      ? await prisma.$queryRaw<ActiveContestRow[]>`
          select id, name, "isActive", "startAt", "endAt", "createdAt"
          from contests
          where "isActive" = true
          order by "createdAt" desc
          limit 1
        `
      : hasLower
        ? await prisma.$queryRaw<ActiveContestRow[]>`
            select id, name, "isActive", startat as "startAt", endat as "endAt", "createdAt"
            from contests
            where "isActive" = true
            order by "createdAt" desc
            limit 1
          `
        : await prisma.$queryRaw<ActiveContestRow[]>`
            select id, name, "isActive", null as "startAt", null as "endAt", "createdAt"
            from contests
            where "isActive" = true
            order by "createdAt" desc
            limit 1
          `

    const contest = rows[0] || null

    return NextResponse.json({
      contest: contest
        ? {
            id: contest.id,
            name: contest.name,
            startAt: contest.startAt,
            endAt: contest.endAt,
          }
        : null,
    })
  } catch (error: any) {
    console.error('Error fetching admin contest config:', error)
    return NextResponse.json({ error: 'Failed to fetch contest config' }, { status: 500 })
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const admin = verifyAdminToken(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json()
    const startAt = parseIsoOrNull(body?.startAt)
    const endAt = parseIsoOrNull(body?.endAt)

    if (!startAt) {
      return NextResponse.json({ error: 'startAt is required' }, { status: 400 })
    }

    try {
      await prisma.$executeRaw`
        update contests
        set "startAt" = ${startAt}::timestamptz,
            "endAt" = ${endAt}::timestamptz,
            "updatedAt" = now()
        where "isActive" = true
      `
    } catch {
      await prisma.$executeRaw`
        update contests
        set startat = ${startAt}::timestamptz,
            endat = ${endAt}::timestamptz,
            "updatedAt" = now()
        where "isActive" = true
      `
    }

    return NextResponse.json({ success: true })
  } catch (error: any) {
    console.error('Error updating contest config:', error)
    return NextResponse.json({ error: 'Failed to update contest config' }, { status: 500 })
  }
}

export async function POST(request: NextRequest) {
  try {
    const admin = verifyAdminToken(request)
    if (!admin) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

    const body = await request.json().catch(() => ({}))
    const name = typeof body?.name === 'string' && body.name.trim().length > 0 ? body.name.trim() : 'Trading Volume Contest'
    const startAt = parseIsoOrNull(body?.startAt) || new Date().toISOString()
    const endAt = parseIsoOrNull(body?.endAt)

    const newIdRows = await (async () => {
      try {
        return await prisma.$queryRaw<{ id: string }[]>`
          insert into contests (id, name, "isActive", "startAt", "endAt", "createdAt", "updatedAt")
          values (gen_random_uuid()::text, ${name}, true, ${startAt}::timestamptz, ${endAt}::timestamptz, now(), now())
          returning id
        `
      } catch {
        return await prisma.$queryRaw<{ id: string }[]>`
          insert into contests (id, name, "isActive", startat, endat, "createdAt", "updatedAt")
          values (gen_random_uuid()::text, ${name}, true, ${startAt}::timestamptz, ${endAt}::timestamptz, now(), now())
          returning id
        `
      }
    })()

    const newId = newIdRows[0]?.id

    await prisma.$executeRaw`
      update contests
      set "isActive" = false,
          "updatedAt" = now()
      where "isActive" = true
        and id <> ${newId}
    `

    return NextResponse.json({ success: true, contestId: newId })
  } catch (error: any) {
    console.error('Error resetting contest:', error)
    return NextResponse.json({ error: 'Failed to reset contest' }, { status: 500 })
  }
}
