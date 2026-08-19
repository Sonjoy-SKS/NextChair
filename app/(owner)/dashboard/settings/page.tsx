import { Suspense } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { LineSkeleton } from '@/components/common/Skeletons'
import { OpenSwitch } from '@/components/owner/OpenSwitch'
import { OwnerScreen, OwnerScreenHeader } from '@/components/owner/OwnerScreenHeader'
import { PublishChecklist } from '@/components/owner/PublishChecklist'
import { SettingsForm, type SalonSettings } from '@/components/owner/SettingsForm'
import { requireMySalon } from '@/lib/auth/guards'
import { getPublishState, type PublishState } from '@/lib/salon/publish'
import { getT } from '@/lib/i18n/server'
import type { Salon } from '@/lib/db/schema'

export default async function SettingsPage() {
  const { salon } = await requireMySalon()
  const t = await getT()

  return (
    <>
      <OwnerScreenHeader
        title={t('set.title')}
        subtitle={salon.name}
        width="wide"
        right={<OpenSwitch salonId={salon.id} isOpenNow={salon.isOpenNow} />}
      />
      {/*
        Desktop: the publish checklist becomes a side rail rather than a banner
        the owner scrolls past once and never sees again. It is explicitly placed
        in column two so it can stay FIRST in the DOM — on a phone "what is still
        missing" has to arrive before six sections of settings, and on a laptop
        it belongs beside them.
      */}
      <OwnerScreen width="wide">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
          <aside className="lg:sticky lg:top-24 lg:col-start-2 lg:row-start-1">
            <Suspense fallback={<ChecklistSkeleton />}>
              <PublishSection salon={salon} />
            </Suspense>
          </aside>

          <div className="min-w-0 lg:col-start-1 lg:row-start-1">
            <SettingsForm salon={toSettings(salon)} />
          </div>
        </div>
      </OwnerScreen>
    </>
  )
}

/** The publish checklist needs four counts; the form does not wait for them. */
async function PublishSection({ salon }: { salon: Salon }) {
  const t = await getT()
  const state = await loadPublishState(salon)

  if (!state) return <ErrorState title={t('err.serverTitle')} body={t('err.serverBody')} />

  return <PublishChecklist salonId={salon.id} state={state} />
}

/** Returns null when the read fails, so no JSX is built inside a try/catch. */
async function loadPublishState(salon: Salon): Promise<PublishState | null> {
  try {
    return await getPublishState(salon)
  } catch (error) {
    console.error('[dashboard/settings]', error)
    return null
  }
}

/** Only the columns the form edits cross to the client. */
function toSettings(salon: Salon): SalonSettings {
  return {
    id: salon.id,
    name: salon.name,
    phone: salon.phone,
    area: salon.area,
    city: salon.city,
    addressLine: salon.addressLine,
    about: salon.about,
    lat: salon.lat,
    lng: salon.lng,
    coverImageUrl: salon.coverImageUrl,
    autoConfirm: salon.autoConfirm,
    acceptsWalkins: salon.acceptsWalkins,
    slotStepMin: salon.slotStepMin,
    bufferMin: salon.bufferMin,
    minLeadMin: salon.minLeadMin,
  }
}

/** Same box, same row heights as `PublishChecklist` — nothing shifts on load. */
function ChecklistSkeleton() {
  return (
    <div aria-hidden="true" className="bento flex flex-col gap-3 p-4">
      <LineSkeleton w="60%" h="1.25rem" />
      <LineSkeleton w="80%" h="0.8rem" />
      {Array.from({ length: 4 }, (_, i) => (
        <LineSkeleton key={i} h="3.5rem" />
      ))}
    </div>
  )
}
