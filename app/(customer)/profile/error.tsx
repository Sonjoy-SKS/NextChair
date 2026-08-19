'use client'

import { RouteError } from '../_components/RouteError'

export default function ProfileError(props: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  return <RouteError {...props} titleKey="err.profileTitle" scope="profile" />
}
