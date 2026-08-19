import { redirect } from 'next/navigation'

/**
 * `/admin` used to be a hard 404 while `homePathForRole('admin')` pointed at
 * `/admin/salons` — so the panel worked, but the address anyone would actually
 * type did not.
 *
 * A redirect rather than a dashboard: the brief for this panel is salons and
 * users, and an index page whose only content is two links to the navigation
 * that is already on screen earns nobody anything. The salon queue is the
 * reason an admin opens this, so that is where `/admin` lands.
 */
export default function AdminIndexPage() {
  redirect('/admin/salons')
}
