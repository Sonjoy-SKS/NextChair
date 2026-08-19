'use client'

import { RouteError } from '../_components/RouteError'

export default function NotificationsError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.notifTitle" scope="notifications" />
}
