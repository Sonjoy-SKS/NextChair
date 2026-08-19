import type { ReactNode } from 'react'

/**
 * The auth group is deliberately chrome-free: no nav, no tabs, nothing to get
 * lost in. Somebody usually arrives here from a middleware redirect in the
 * middle of doing something, and the fastest way back to that thing is a form
 * with one obvious next step.
 *
 * The layout itself is now only a full-bleed frame. The split — brand panel
 * beside the form — lives in `AuthCard`, because the panel changes with
 * `?as=owner` and a layout cannot read search params.
 */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return <div className="flex min-h-full flex-1 flex-col bg-mirror">{children}</div>
}
