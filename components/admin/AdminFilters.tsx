'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Search, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useT } from '@/lib/i18n/client'
import type { MessageKey } from '@/lib/i18n'
import { adminHref, type SortDir } from './adminHref'
import { cn } from '@/lib/utils'

/**
 * The console toolbar: search on the left, the filter rail on the right, both
 * driven entirely by the URL.
 *
 * Nothing is held in component state except the half-typed term, so the whole
 * screen behind it stays a Server Component: the query runs in Postgres, the
 * result is shareable ("here is the pending queue for Dhanmondi, sorted by
 * chairs"), and Back goes back to the previous filter instead of the previous
 * page.
 *
 * The chips are real links for the same reason. Only the text field needs JS,
 * and only to avoid a full document navigation on Enter.
 *
 * Every link built here carries the active sort forward — a chip that silently
 * threw away the column you just sorted by is the kind of thing that makes a
 * panel feel broken without anyone being able to say why.
 */

export type FilterChip = {
  /** `null` is the "no filter" chip. */
  value: string | null
  labelKey: MessageKey
}

export type AdminFiltersProps = {
  basePath: string
  /** Which query parameter the chips write to. */
  param: 'status' | 'role'
  chips: FilterChip[]
  /** The value currently in the URL. */
  active: string | null
  /** The search term currently in the URL. */
  q: string
  searchLabelKey: MessageKey
  /** Carried through every link so filtering does not reset the column order. */
  sort?: string | null
  dir?: SortDir
}

export function AdminFilters({
  basePath,
  param,
  chips,
  active,
  q,
  searchLabelKey,
  sort = null,
  dir = 'asc',
}: AdminFiltersProps) {
  const t = useT()
  const router = useRouter()
  const [term, setTerm] = useState(q)
  const [urlTerm, setUrlTerm] = useState(q)
  const [pending, startTransition] = useTransition()

  // Back/forward and chip taps rewrite the URL; the field follows the URL, not
  // the other way round, or the two disagree after a navigation.
  //
  // Adjusted during render rather than in an effect: React re-runs this
  // component immediately with the corrected value, before anything is painted,
  // so there is no flash of the stale term and no cascading second commit.
  if (urlTerm !== q) {
    setUrlTerm(q)
    setTerm(q)
  }

  function hrefFor(term: string, value: string | null): string {
    return adminHref(basePath, {
      q: term,
      status: param === 'status' ? value : null,
      role: param === 'role' ? value : null,
      sort,
      dir,
    })
  }

  function submit(next: string) {
    startTransition(() => {
      // Page always resets: page 7 of the old result set is meaningless in the
      // new one, and landing on an empty page reads as "no results".
      router.push(hrefFor(next.trim(), active))
    })
  }

  return (
    <div className="bento flex flex-col gap-3 p-3 sm:p-4 lg:flex-row lg:items-center lg:gap-5">
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault()
          submit(term)
        }}
        className="flex items-center gap-2 lg:w-[22rem] lg:shrink-0"
      >
        <label htmlFor={`admin-search-${param}`} className="sr-only">
          {t(searchLabelKey)}
        </label>
        <div className="relative min-w-0 flex-1">
          <Search
            className="text-slate pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2"
            aria-hidden
          />
          <Input
            id={`admin-search-${param}`}
            type="search"
            value={term}
            onChange={(event) => setTerm(event.target.value)}
            placeholder={t(searchLabelKey)}
            maxLength={80}
            /*
             * `pr-12` reserves the clear button's 44px so a long term never
             * slides underneath it, and the WebKit cancel button is hidden
             * because otherwise Safari and Chrome draw a second, 14px-wide,
             * unlabelled X right next to ours.
             */
            className="h-11 pr-12 pl-9 [&::-webkit-search-cancel-button]:appearance-none"
          />
          {term ? (
            <button
              type="button"
              onClick={() => {
                setTerm('')
                submit('')
              }}
              aria-label={t('admin.clearSearch')}
              /* 44px — the quality floor, not the 36px this used to be. */
              className="text-slate hover:text-ink hover:bg-mirror absolute top-1/2 right-0 flex size-11 -translate-y-1/2 items-center justify-center rounded-[var(--radius-field)] transition-colors duration-[var(--duration-fast)]"
            >
              <X className="size-4" aria-hidden />
            </button>
          ) : null}
        </div>

        <Button type="submit" variant="secondary" disabled={pending}>
          {t('admin.searchAction')}
        </Button>
      </form>

      {/* The hairline only exists once the two halves sit side by side. */}
      <div className="border-line hidden h-8 w-px shrink-0 lg:block" role="presentation" />

      <div className="flex min-w-0 items-center gap-3">
        <span className="t-print text-slate hidden shrink-0 lg:inline">
          {t('polish.toolbarFilter')}
        </span>
        <ul className="no-scrollbar -mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-0.5 lg:pb-0">
          {chips.map((chip) => {
            const selected = chip.value === active
            return (
              <li key={chip.value ?? 'all'}>
                <Link
                  href={hrefFor(q, chip.value)}
                  aria-current={selected ? 'true' : undefined}
                  className={cn(
                    't-meta inline-flex h-11 items-center rounded-pill border px-4 whitespace-nowrap transition-colors duration-[var(--duration-fast)]',
                    selected
                      ? 'border-enamel bg-enamel-soft text-enamel-ink font-medium'
                      : 'border-line bg-chalk text-slate hover:border-slate-soft hover:text-ink',
                  )}
                >
                  {t(chip.labelKey)}
                </Link>
              </li>
            )
          })}
        </ul>
      </div>
    </div>
  )
}

export default AdminFilters
