import {
  AdminFiltersSkeleton,
  AdminHeaderSkeleton,
  AdminListSkeleton,
} from '@/components/admin/AdminSkeletons'
import { getT } from '@/lib/i18n/server'

/**
 * The shell-wide fallback: it covers every admin route that has not shipped a
 * closer one, and it is shaped like the list screens because both of them are.
 * Skeletons, not spinners (design-system §7) — Neon scales to zero, so the
 * first query after a quiet hour is genuinely slow.
 */
export default async function AdminLoading() {
  const t = await getT()

  return (
    <div className="flex flex-col gap-6">
      <span className="sr-only">{t('empty.loading')}</span>

      <AdminHeaderSkeleton />
      <AdminFiltersSkeleton />
      <AdminListSkeleton rows={6} />
    </div>
  )
}
