import { redirect } from 'next/navigation'

/**
 * `/dashboard` is not a screen. The owner's screen is the board — the two-button
 * one they actually touch during the day (design-system §5.5).
 */
export default function DashboardIndexPage() {
  redirect('/dashboard/today')
}
