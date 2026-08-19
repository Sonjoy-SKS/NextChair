import { z } from 'zod'
import { salonIdSchema, uuidSchema } from './salon'

/**
 * Money is integer minor units (paisa) all the way down — the UI shows taka and
 * converts at the edge with lib/utils/money.ts. A float never reaches the DB.
 */

export const serviceCategorySchema = z.enum(
  ['hair', 'beard', 'facial', 'color', 'spa', 'other'],
  { error: 'err.validation' },
)

const nameSchema = z
  .string({ error: 'svc.nameRequired' })
  .trim()
  .min(1, { error: 'svc.nameRequired' })
  .max(60, { error: 'err.validation' })

const durationSchema = z
  .number({ error: 'svc.durationRange' })
  .int({ error: 'svc.durationRange' })
  .min(5, { error: 'svc.durationRange' })
  .max(480, { error: 'svc.durationRange' })

/** 0 … ৳50,000, expressed in paisa. */
const priceMinorSchema = z
  .number({ error: 'svc.priceRange' })
  .int({ error: 'svc.priceRange' })
  .min(0, { error: 'svc.priceRange' })
  .max(5_000_000, { error: 'svc.priceRange' })

const serviceFields = {
  name: nameSchema,
  nameBn: z
    .string({ error: 'err.validation' })
    .trim()
    .max(60, { error: 'err.validation' })
    .nullish()
    .transform((value) => (value ? value : null)),
  durationMin: durationSchema,
  priceMinor: priceMinorSchema,
  category: serviceCategorySchema,
}

export const createServiceSchema = z.object({
  salonId: salonIdSchema,
  ...serviceFields,
})

export const updateServiceSchema = z.object({
  salonId: salonIdSchema,
  serviceId: uuidSchema,
  ...serviceFields,
})

/**
 * "Remove" is this, with `isActive: false`. There is no delete action for a
 * service and there never will be — it would corrupt appointment history
 * (blueprint §11.3).
 */
export const setServiceActiveSchema = z.object({
  salonId: salonIdSchema,
  serviceId: uuidSchema,
  isActive: z.boolean({ error: 'err.validation' }),
})

export type CreateServiceInput = z.input<typeof createServiceSchema>
export type UpdateServiceInput = z.input<typeof updateServiceSchema>
export type SetServiceActiveInput = z.input<typeof setServiceActiveSchema>
