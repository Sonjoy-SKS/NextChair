import { LineSkeleton } from '@/components/common/Skeletons'

/**
 * A skeleton, not a spinner (design-system §8): the database scales to zero, so
 * the first request after an idle spell is slow.
 *
 * A skeleton whose shape is wrong is worse than none, because the whole page
 * rearranges itself the moment the data lands. This one mirrors the real screen
 * card for card — the greeting, then activity tiles, serial stubs and the
 * details form on the left; shortcuts, preferences, password, devices, log out
 * and the danger zone on the right.
 *
 * ⚠ IT DELIBERATELY OMITS THE ROLE BAND. `loading.tsx` is a Suspense fallback
 * rendered before any read has run, so it cannot know whether this account is
 * an owner, an admin or a customer without doing the session lookup that the
 * fallback exists to cover. Drawing a band for everybody would be wrong for
 * most people, who are customers; owners and admins take one small settle when
 * theirs arrives, which is the cheaper of the two mistakes.
 */

function CardSkeleton({
  rows = 2,
  headed = true,
  children,
}: {
  rows?: number
  headed?: boolean
  children?: React.ReactNode
}) {
  return (
    <div className="bento flex flex-col gap-4 p-5">
      {headed ? (
        <div className="flex items-start gap-3">
          <span className="shimmer size-9 shrink-0 rounded-full" />
          <span className="flex min-w-0 flex-1 flex-col gap-1.5">
            <LineSkeleton w="45%" h="1.05rem" />
            <LineSkeleton w="70%" />
          </span>
        </div>
      ) : null}
      {children ??
        Array.from({ length: rows }, (_, row) => (
          <div key={row} className="flex flex-col gap-2">
            <LineSkeleton w="30%" />
            <span className="shimmer rounded-field block h-11 w-full" />
          </div>
        ))}
    </div>
  )
}

/**
 * One shut disclosure in the quiet tier: a 56px header and nothing else. The
 * real cards look exactly like this until somebody taps them, which is the
 * whole reason the tier exists.
 */
function QuietHeaderSkeleton() {
  return (
    <div className="flex min-h-14 items-center gap-3 px-4 py-3">
      <span className="shimmer size-9 shrink-0 rounded-full" />
      <span className="flex min-w-0 flex-1 flex-col gap-1.5">
        <LineSkeleton w="40%" />
        <LineSkeleton w="65%" h="0.65rem" />
      </span>
      <span className="shimmer size-4 shrink-0 rounded-[4px]" />
    </div>
  )
}

function QuietRowSkeleton({ danger = false }: { danger?: boolean }) {
  return (
    <div
      className={
        danger
          ? 'border-signal/30 bg-signal-soft/50 rounded-card border'
          : 'border-line-soft bg-mirror-deep rounded-card border'
      }
    >
      <QuietHeaderSkeleton />
    </div>
  )
}

export default function ProfileLoading() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5 py-4 lg:gap-6 lg:pt-8">
      <div className="flex flex-col gap-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 xl:gap-8">
        {/* ── the hello ───────────────────────────────────────────────── */}
        <div className="glass flex flex-col rounded-[var(--radius-tile)] p-5 sm:p-6 lg:col-span-2">
          <div className="flex items-start gap-4">
            <span className="shimmer size-14 shrink-0 rounded-full sm:size-16" />
            <span className="flex min-w-0 flex-1 flex-col gap-2.5">
              {/* `.t-display` clamps to ~2.75rem at desktop; the two lines below
                  are the greeting and the one true line under it. */}
              <LineSkeleton w="60%" h="2rem" />
              <LineSkeleton w="85%" h="1rem" />
            </span>
          </div>
          <div className="flex gap-2 pt-4">
            <span className="shimmer rounded-pill block h-8 w-28" />
            <span className="shimmer rounded-pill block h-8 w-36" />
          </div>
        </div>

        {/* ── you ─────────────────────────────────────────────────────── */}
        <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
          <span className="hidden lg:block">
            <LineSkeleton w="4rem" h="0.7rem" />
          </span>

          {/* activity tiles, then the serial stubs under their own rule */}
          <CardSkeleton headed>
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {[0, 1, 2, 3, 4, 5].map((tile) => (
                <span key={tile} className="shimmer rounded-card block h-20 w-full" />
              ))}
            </div>
            <div className="border-line-soft mt-1 flex flex-col gap-3 border-t pt-5">
              <LineSkeleton w="40%" />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {[0, 1, 2, 3].map((stub) => (
                  <span key={stub} className="shimmer rounded-ticket block h-28 w-full" />
                ))}
              </div>
            </div>
          </CardSkeleton>

          {/* details: the locked email row, then two fields */}
          <CardSkeleton headed>
            <span className="shimmer rounded-card block h-20 w-full" />
            {[0, 1].map((row) => (
              <div key={row} className="flex flex-col gap-2">
                <LineSkeleton w="30%" />
                <span className="shimmer rounded-field block h-11 w-full" />
              </div>
            ))}
          </CardSkeleton>
        </div>

        {/* ── settings ────────────────────────────────────────────────── */}
        <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
          <span className="hidden lg:block">
            <LineSkeleton w="14rem" h="0.7rem" />
          </span>

          {/* two shortcut tiles */}
          <div className="flex flex-col gap-3">
            <LineSkeleton w="5rem" h="0.7rem" />
            <div className="grid grid-cols-2 gap-3">
              {[0, 1].map((tile) => (
                <span key={tile} className="shimmer rounded-tile block h-28 w-full" />
              ))}
            </div>
          </div>

          {/* preferences: three setting rows */}
          <CardSkeleton headed>
            {[0, 1, 2].map((row) => (
              <div key={row} className="flex flex-col gap-2">
                <LineSkeleton w="40%" />
                <span className="shimmer rounded-card block h-11 w-full max-w-64" />
              </div>
            ))}
          </CardSkeleton>

          {/* log out row */}
          <div className="bento flex min-h-14 items-center justify-between gap-3 p-5">
            <LineSkeleton w="50%" />
            <span className="shimmer rounded-card block h-11 w-28 shrink-0" />
          </div>

          {/* ── the quiet tier: three shut disclosures, one 56px header each,
              plus the sign-out-everywhere-else lever that stays reachable
              without opening the device list ── */}
          <div className="border-line-soft flex flex-col gap-3 border-t pt-5">
            <LineSkeleton w="12rem" h="0.7rem" />

            {/* password */}
            <QuietRowSkeleton />

            {/* devices, with the persistent sweep button under the header */}
            <div className="border-line-soft bg-mirror-deep rounded-card border">
              <QuietHeaderSkeleton />
              <div className="px-4 pb-3">
                <span className="shimmer rounded-card block h-11 w-52" />
              </div>
            </div>

            {/* danger zone */}
            <QuietRowSkeleton danger />
          </div>
        </div>
      </div>
    </div>
  )
}
