import {
  AdminFiltersSkeleton,
  AdminHeaderSkeleton,
  AdminListSkeleton,
} from '@/components/admin/AdminSkeletons'
import { getT } from '@/lib/i18n/server'

/** Header, toolbar, six rows — the shape the real queue lands in, at both widths. */
export default async function AdminSalonsLoading() {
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
