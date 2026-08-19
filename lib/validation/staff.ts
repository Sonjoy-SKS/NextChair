import { z } from 'zod'
import { salonIdSchema, uuidSchema } from './salon'

/** A staff row IS a chair. One chair = one customer served at a time. */

const nameSchema = z
  .string({ error: 'auth.required' })
  .trim()
  .min(1, { error: 'auth.required' })
  .max(40, { error: 'err.validation' })

export const createStaffSchema = z.object({
  salonId: salonIdSchema,
  name: nameSchema,
})

export const renameStaffSchema = z.object({
  salonId: salonIdSchema,
  staffId: uuidSchema,
  name: nameSchema,
})

/** Soft delete only. A chair with history stays referenced by its appointments. */
export const setStaffActiveSchema = z.object({
  salonId: salonIdSchema,
  staffId: uuidSchema,
  isActive: z.boolean({ error: 'err.validation' }),
})

export type CreateStaffInput = z.input<typeof createStaffSchema>
export type RenameStaffInput = z.input<typeof renameStaffSchema>
export type SetStaffActiveInput = z.input<typeof setStaffActiveSchema>
