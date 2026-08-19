import {
  AdminFiltersSkeleton,
  AdminHeaderSkeleton,
  AdminListSkeleton,
} from '@/components/admin/AdminSkeletons'
import { getT } from '@/lib/i18n/server'

/** Same shape as the salon queue — the two list screens are the same screen. */
export default async function AdminUsersLoading() {
  const t = await getT()

  return (
    <div className="flex flex-col gap-6">
      <span className="sr-only">{t('empty.loading')}</span>

      <AdminHeaderSkeleton title="10rem" lead="22rem" />
      <AdminFiltersSkeleton />
      <AdminListSkeleton rows={6} />
    </div>
  )
}
