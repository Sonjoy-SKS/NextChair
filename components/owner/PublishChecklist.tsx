'use client'

import Link from 'next/link'
import { Check, ChevronRight } from 'lucide-react'
import { useTransition } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { submitForReview } from '@/lib/actions/salon'
import { useT } from '@/lib/i18n/client'
// Type-only: lib/salon/publish is server-only, so nothing here may import a
// value out of it. The status string it resolves travels inside `state`.
import type { PublishState } from '@/lib/salon/publish'
import { cn } from '@/lib/utils'

/**
 * What is still missing before customers can see this salon — as a TASK LIST
 * with a link to fix each one, never as an error (design-system §7.4).
 *
 * The list is UX. `submitForReview` re-checks all four conditions server-side,
 * so a checklist that has been lied to in the browser changes nothing.
 */
export function PublishChecklist({
  salonId,
  state,
  className,
}: {
  salonId: string
  state: PublishState
  className?: string
}) {
  const t = useT()
  const [pending, startTransition] = useTransition()

  function submit() {
    startTransition(async () => {
      try {
        const result = await submitForReview({ salonId })
        if (!result.ok) {
          toast.error(t(result.message))
          return
        }
        toast.success(t('pub.submitted'))
      } catch {
        toast.error(t('err.network'))
      }
    })
  }

  return (
    <section className={cn('bento p-4', className)}>
      <h2 className="t-h2">{t('pub.title')}</h2>

      {/* The current status, said plainly, whatever it is. */}
      <p className="t-meta text-slate mt-1">{t(state.statusMessageKey)}</p>

      <ul className="mt-3 flex flex-col">
        {state.checks.map((check) => (
          <li key={check.key} className="border-line border-b last:border-b-0">
            {check.done ? (
              <span className="flex min-h-14 items-center gap-3 py-2">
                <span
                  aria-hidden="true"
                  className="bg-enamel text-chalk flex size-6 shrink-0 items-center justify-center rounded-pill"
                >
                  <Check className="size-4" />
                </span>
                <span className="t-body text-slate min-w-0 line-through">
                  {t(check.messageKey)}
                </span>
              </span>
            ) : (
              <Link
                href={check.href}
                className="hover:bg-mirror -mx-2 flex min-h-14 items-center gap-3 rounded-card px-2 py-2 transition-colors duration-150"
              >
                <span
                  aria-hidden="true"
                  className="border-line flex size-6 shrink-0 rounded-pill border"
                />
                <span className="t-body min-w-0 flex-1">{t(check.messageKey)}</span>
                <ChevronRight aria-hidden className="text-slate size-4 shrink-0" />
              </Link>
            )}
          </li>
        ))}
      </ul>

      {state.ready ? (
        <div className="mt-4 flex flex-col gap-2">
          <p className="t-body">{t('pub.ready')}</p>
          {state.canSubmit ? (
            <Button type="button" size="lg" onClick={submit} disabled={pending}>
              {t('pub.submit')}
            </Button>
          ) : null}
        </div>
      ) : (
        <p className="t-meta text-slate mt-4">{t('pub.incomplete')}</p>
      )}
    </section>
  )
}

export default PublishChecklist
