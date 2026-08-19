'use client'

import { RouteError } from '../../_components/RouteError'

export default function SerialError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.ticketTitle" scope="serial" />
}
