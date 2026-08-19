import { AdminDetailSkeleton } from '@/components/admin/AdminSkeletons'
import { getT } from '@/lib/i18n/server'

/**
 * Six queries fan out on this route, so it has a real wait to cover. The shape
 * matches the detail layout — cover, decision tile, two columns — so the page
 * does not reflow when the data lands (design-system §8).
 */
export default async function AdminSalonDetailLoading() {
  const t = await getT()

  return (
    <>
      <span className="sr-only">{t('empty.loading')}</span>
      <AdminDetailSkeleton />
    </>
  )
}
