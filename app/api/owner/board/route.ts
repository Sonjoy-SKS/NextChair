import type { NextRequest } from 'next/server'
import { requireSalonOwner } from '@/lib/auth/guards'
import { loadBoard } from '@/lib/owner/board'
import { AuthzError } from '@/lib/utils/errors'

/**
 * The today board's poll target (10 s, paused when the tab is hidden).
 *
 * A Route Handler exists here because the client has to trigger this read
 * itself — the board is a live number, and a Server Component cannot refetch
 * itself on a timer (CLAUDE.md rule 12).
 *
 * Live data is never cached: `force-dynamic` plus `no-store`, or an owner would
 * tap Done and keep being served the board from before the tap.
 */
export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const salonId = request.nextUrl.searchParams.get('salonId')
  if (!salonId) {
    return Response.json({ code: 'VALIDATION' }, { status: 400 })
  }

  try {
    // The salonId came from a query string, so it is just a string somebody
    // typed. This is the line that makes it evidence of anything.
    const salon = await requireSalonOwner(salonId)
    // loadBoard runs the lazy housekeeping rules before it reads (§6.7).
    const board = await loadBoard(salon, new Date())

    return Response.json(board, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    })
  } catch (error) {
    if (error instanceof AuthzError) {
      return Response.json(
        { code: error.code },
        { status: error.code === 'UNAUTHORISED' ? 401 : 403 },
      )
    }
    console.error('[api/owner/board]', error)
    return Response.json({ code: 'SERVER' }, { status: 500 })
  }
}
