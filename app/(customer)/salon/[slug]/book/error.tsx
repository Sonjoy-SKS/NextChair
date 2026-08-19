'use client'

import { RouteError } from '../../../_components/RouteError'

export default function BookError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.bookTitle" scope="book" />
}
