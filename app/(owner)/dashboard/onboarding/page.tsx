import { redirect } from 'next/navigation'
import { OnboardingForm } from '@/components/owner/OnboardingForm'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { getMySalon, requireUser } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'

/**
 * The first screen a new owner sees. No tab bar (the layout hides it while there
 * is no salon) and no master switch — there is nothing to open yet.
 */
export default async function OnboardingPage() {
  const user = await requireUser()
  if (user.role === 'customer') redirect('/home')

  // An owner who already has a salon has no business here.
  const existing = await getMySalon()
  if (existing) redirect('/dashboard/services')

  const t = await getT()

  return (
    <>
      <OwnerScreenHeader title={t('onb.title')} />
      <OwnerScreen>
        <OnboardingForm />
      </OwnerScreen>
    </>
  )
}
