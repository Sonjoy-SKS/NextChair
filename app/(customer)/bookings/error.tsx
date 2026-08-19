'use client'

import { RouteError } from '../_components/RouteError'

export default function BookingsError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.bookingsTitle" scope="bookings" />
}
