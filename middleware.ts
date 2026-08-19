import { NextResponse, type NextRequest } from 'next/server'
import { getSessionCookie } from 'better-auth/cookies'

/**
 * A cheap gate, nothing more: it checks that a session cookie EXISTS, it does
 * not validate it and it does not read roles. Real authorisation happens
 * server-side in lib/auth/guards.ts on every page and every action. Treating
 * this file as the security boundary is how apps like this get owned.
 */
const PROTECTED = [
  '/home',
  '/bookings',
  '/serial',
  '/profile',
  '/notifications',
  '/dashboard',
  '/admin',
]

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl
  const needsSession = PROTECTED.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  )
  if (!needsSession) return NextResponse.next()

  if (!getSessionCookie(request)) {
    const login = new URL('/login', request.url)
    login.searchParams.set('next', pathname)
    return NextResponse.redirect(login)
  }

  return NextResponse.next()
}

export const config = {
  matcher: [
    '/home/:path*',
    '/bookings/:path*',
    '/serial/:path*',
    '/profile/:path*',
    '/notifications/:path*',
    '/dashboard/:path*',
    '/admin/:path*',
  ],
}
