'use client'

import { RouteError } from '../../_components/RouteError'

export default function SalonError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.salonTitle" scope="salon" />
}
