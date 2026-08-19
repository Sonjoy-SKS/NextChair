'use client'

import { useSyncExternalStore, useTransition } from 'react'
import { Compass, Languages, MapPin, Radar, SlidersHorizontal } from 'lucide-react'
import { toast } from 'sonner'
import { Pressable } from '@/components/motion'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { RADIUS_STEPS_M, radiusKm } from '@/components/salon/RadiusPicker'
import { LanguageSetting } from './LanguageSetting'
import { Section, SettingRow } from './Section'
import { DEFAULT_RADIUS_M } from '@/lib/availability/constants'
import {
  clearLocationChoice,
  DHAKA_AREAS,
  setAreaChoice,
  useStoredLocation,
} from '@/lib/hooks/useGeolocation'
import { useDefaultRadius } from '@/lib/hooks/useSearchPrefs'
import { useLocale } from '@/lib/i18n/client'
import { cn } from '@/lib/utils'

/**
 * The three settings that decide how the wait board opens.
 *
 * ⚠ TWO OF THEM LIVE IN `localStorage`, AND THE CARD SAYS SO.
 *
 * `nc.location` (the remembered area) and `nc.radius` (how far to look) are
 * device-local, because `user` is a Better Auth table and adding a preferences
 * column is a migration — which CLAUDE.md says to ask about rather than
 * improvise. Both rows write the SAME keys the board reads, through the same
 * stores, so changing one here moves the board in the same tab with no reload.
 * Neither row is a decoration that writes somewhere nothing reads.
 *
 * Language is different: it is a cookie, so it follows the account everywhere.
 * Only the two device-local rows carry the note.
 */

/* Stable references — `useSyncExternalStore` re-subscribes on every new one. */
const subscribeNever = (): (() => void) => () => {}
const alwaysTrue = (): boolean => true
const alwaysFalse = (): boolean => false

export type PreferencesCardProps = {
  stagger?: string
}

export function PreferencesCard({ stagger }: PreferencesCardProps) {
  const { t, n } = useLocale()
  // False on the server pass and on the hydrating render, true after. No effect,
  // no setState, no mismatch — the same trick the location store uses.
  const hydrated = useSyncExternalStore(subscribeNever, alwaysTrue, alwaysFalse)

  const { radiusM, setRadiusM } = useDefaultRadius(DEFAULT_RADIUS_M)
  const choice = useStoredLocation()
  const [pending, startTransition] = useTransition()

  function chooseArea(areaId: string) {
    if (!setAreaChoice(areaId)) return
    toast.success(t('action.saved'))
  }

  function forget() {
    startTransition(() => {
      clearLocationChoice()
      toast.success(t('profile.areaForgotten'))
    })
  }

  const areaLabel = !hydrated
    ? null
    : choice === null
      ? t('profile.areaNone')
      : choice.areaName !== null
        ? choice.areaName
        : t('profile.areaUnnamed')

  return (
    <Section
      title={t('profile.preferences')}
      lead={t('profile.preferencesLead')}
      icon={<SlidersHorizontal aria-hidden="true" />}
      stagger={stagger}
    >
      <div className="flex flex-col">
        <SettingRow
          icon={<Languages aria-hidden="true" />}
          label={t('profile.language')}
          hint={t('profile.languageHint')}
          control={<LanguageSetting />}
        />

        <SettingRow
          icon={<Radar aria-hidden="true" />}
          label={t('profile.defaultRadius')}
          hint={t('profile.defaultRadiusHint')}
        >
          <div
            role="group"
            aria-label={t('profile.defaultRadius')}
            className="flex flex-wrap gap-2 pt-3"
          >
            {RADIUS_STEPS_M.map((step) => {
              const active = hydrated && step === radiusM
              return (
                <Pressable
                  key={step}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setRadiusM(step)}
                  className={cn(
                    't-num rounded-pill inline-flex h-11 min-w-16 items-center justify-center border px-4 transition-colors duration-150',
                    'focus-visible:outline-enamel focus-visible:outline-2 focus-visible:outline-offset-2',
                    active
                      ? 'border-enamel bg-enamel text-chalk'
                      : 'border-line bg-chalk text-ink hover:bg-mirror',
                  )}
                >
                  {t('home.radius', { n: n(radiusKm(step)) })}
                </Pressable>
              )
            })}
          </div>
          <p className="t-meta text-slate pt-2">{t('profile.deviceOnly')}</p>
        </SettingRow>

        <SettingRow
          icon={<MapPin aria-hidden="true" />}
          label={t('profile.rememberedArea')}
          hint={t('profile.rememberedAreaHint')}
        >
          <div className="flex flex-col gap-2 pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {/* The stored value cannot be known during the server render, so
                  the row shows a skeleton rather than briefly claiming "Not
                  set yet" for somebody who set it months ago. */}
              {areaLabel === null ? (
                <span aria-hidden="true" className="shimmer rounded-pill block h-8 w-32" />
              ) : (
                <span className="t-body rounded-pill bg-mirror-deep text-ink inline-flex items-center gap-1.5 px-3 py-1.5">
                  <Compass aria-hidden="true" className="text-slate size-3.5" />
                  {areaLabel}
                  {choice?.source === 'device' ? (
                    <span className="t-print text-slate">
                      {t('profile.areaFromDevice')}
                    </span>
                  ) : null}
                </span>
              )}

              {choice !== null ? (
                <Button
                  type="button"
                  variant="ghost"
                  className="text-slate"
                  disabled={pending}
                  onClick={forget}
                >
                  {t('profile.areaForget')}
                </Button>
              ) : null}
            </div>

            <Select
              value={choice?.areaId ?? null}
              items={DHAKA_AREAS.map((area) => ({
                label: area.name,
                value: area.id,
              }))}
              onValueChange={(next) => {
                if (typeof next === 'string' && next.length > 0) chooseArea(next)
              }}
            >
              <SelectTrigger aria-label={t('profile.rememberedArea')} className="sm:w-64">
                <SelectValue placeholder={t('profile.areaPick')} />
              </SelectTrigger>
              <SelectContent>
                {DHAKA_AREAS.map((area) => (
                  <SelectItem key={area.id} value={area.id}>
                    {area.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <p className="t-meta text-slate">{t('profile.deviceOnly')}</p>
          </div>
        </SettingRow>
      </div>
    </Section>
  )
}

export default PreferencesCard
