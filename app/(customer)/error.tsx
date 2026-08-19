'use client'

import { RouteError } from './_components/RouteError'

/** Catch-all for the customer group — any segment without its own boundary. */
export default function CustomerError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.customerTitle" scope="customer" />
}
