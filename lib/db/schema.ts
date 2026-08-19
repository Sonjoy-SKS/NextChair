import { relations, sql } from 'drizzle-orm'
import {
  boolean,
  date,
  doublePrecision,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  smallint,
  text,
  time,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core'

/* ═══════════════════════════════════════════════════════════════════════
   Enums
   ═══════════════════════════════════════════════════════════════════════ */

export const roleEnum = pgEnum('role', ['customer', 'owner', 'admin'])

export const salonStatusEnum = pgEnum('salon_status', [
  'draft',
  'pending',
  'active',
  'suspended',
])

export const serviceCategoryEnum = pgEnum('service_category', [
  'hair',
  'beard',
  'facial',
  'color',
  'spa',
  'other',
])

export const appointmentKindEnum = pgEnum('appointment_kind', ['booking', 'walkin'])

export const appointmentStatusEnum = pgEnum('appointment_status', [
  'pending',
  'confirmed',
  'in_progress',
  'completed',
  'cancelled_by_customer',
  'cancelled_by_salon',
  'no_show',
])

/** The statuses that occupy a chair. The exclusion constraint uses exactly this set. */
export const OCCUPYING_STATUSES = ['pending', 'confirmed', 'in_progress'] as const

/* ═══════════════════════════════════════════════════════════════════════
   Better Auth tables (blueprint §4.1)
   Names and columns are fixed by Better Auth's Drizzle adapter — the only
   additions are `role` and `phone` via `additionalFields`.
   ═══════════════════════════════════════════════════════════════════════ */

export const user = pgTable('user', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  image: text('image'),
  role: roleEnum('role').default('customer').notNull(),
  /** BD format, used for the shop to call back. */
  phone: text('phone'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

export const session = pgTable(
  'session',
  {
    id: text('id').primaryKey(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    token: text('token').notNull().unique(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
    ipAddress: text('ip_address'),
    userAgent: text('user_agent'),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
  },
  (t) => [index('session_user_idx').on(t.userId)],
)

export const account = pgTable(
  'account',
  {
    id: text('id').primaryKey(),
    accountId: text('account_id').notNull(),
    providerId: text('provider_id').notNull(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    accessToken: text('access_token'),
    refreshToken: text('refresh_token'),
    idToken: text('id_token'),
    accessTokenExpiresAt: timestamp('access_token_expires_at', { withTimezone: true }),
    refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { withTimezone: true }),
    scope: text('scope'),
    password: text('password'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('account_user_idx').on(t.userId)],
)

export const verification = pgTable(
  'verification',
  {
    id: text('id').primaryKey(),
    identifier: text('identifier').notNull(),
    value: text('value').notNull(),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('verification_identifier_idx').on(t.identifier)],
)

/* ═══════════════════════════════════════════════════════════════════════
   Domain tables (blueprint §4.2)
   ═══════════════════════════════════════════════════════════════════════ */

export const salons = pgTable(
  'salons',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    ownerId: text('owner_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    slug: text('slug').notNull().unique(),
    phone: text('phone'),
    about: text('about'),
    addressLine: text('address_line'),
    /** Free text, and the thing customers actually recognise. */
    area: text('area'),
    city: text('city'),
    timezone: text('timezone').default('Asia/Dhaka').notNull(),

    /**
     * ⚠ GEO: stored as two plain columns rather than PostGIS `geometry(Point,4326)`.
     * PostGIS is not available in any zero-install local Postgres, so distance is
     * computed with the `cube`/`earthdistance` contrib pair (`ll_to_earth`,
     * `earth_distance`) — see lib/db/migrations. Those take LATITUDE FIRST,
     * which is the opposite of `ST_MakePoint(lng, lat)`. Every call site that
     * touches this carries a comment.
     */
    lat: doublePrecision('lat'),
    lng: doublePrecision('lng'),

    coverImageUrl: text('cover_image_url'),
    status: salonStatusEnum('status').default('draft').notNull(),
    /** The owner's manual master switch. Nothing is live without it. */
    isOpenNow: boolean('is_open_now').default(false).notNull(),
    acceptsWalkins: boolean('accepts_walkins').default(true).notNull(),
    /** false = the owner must accept each booking by hand. */
    autoConfirm: boolean('auto_confirm').default(true).notNull(),
    slotStepMin: integer('slot_step_min').default(15).notNull(),
    /** Padding added after every service. */
    bufferMin: integer('buffer_min').default(5).notNull(),
    /** Nobody can book closer than this to now. */
    minLeadMin: integer('min_lead_min').default(30).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    index('salons_status_idx').on(t.status),
    index('salons_owner_idx').on(t.ownerId),
    index('salons_latlng_idx').on(t.lat, t.lng),
  ],
)

export const salonHours = pgTable(
  'salon_hours',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    /** 0 = Sunday … 6 = Saturday, matching JS `getDay()`. */
    weekday: smallint('weekday').notNull(),
    /** Local wall clock, never a timestamp. */
    opensAt: time('opens_at').default('09:00').notNull(),
    closesAt: time('closes_at').default('21:00').notNull(),
    isClosed: boolean('is_closed').default(false).notNull(),
  },
  (t) => [uniqueIndex('salon_hours_salon_weekday_uq').on(t.salonId, t.weekday)],
)

export const services = pgTable(
  'services',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    nameBn: text('name_bn'),
    description: text('description'),
    /** Integer minor units (paisa). Never a float. */
    priceMinor: integer('price_minor').default(0).notNull(),
    durationMin: integer('duration_min').default(30).notNull(),
    category: serviceCategoryEnum('category').default('hair').notNull(),
    /** "Remove service" sets this false. NEVER hard-delete — it corrupts history. */
    isActive: boolean('is_active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('services_salon_active_idx').on(t.salonId, t.isActive)],
)

/** A staff row IS a chair. */
export const staff = pgTable(
  'staff',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    name: text('name').notNull(),
    avatarUrl: text('avatar_url'),
    isActive: boolean('is_active').default(true).notNull(),
    sortOrder: integer('sort_order').default(0).notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('staff_salon_active_idx').on(t.salonId, t.isActive)],
)

/** Optional per-chair override of salon_hours. */
export const staffHours = pgTable(
  'staff_hours',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'cascade' }),
    weekday: smallint('weekday').notNull(),
    startsAt: time('starts_at').notNull(),
    endsAt: time('ends_at').notNull(),
  },
  (t) => [uniqueIndex('staff_hours_staff_weekday_uq').on(t.staffId, t.weekday)],
)

/** Break, leave, lunch, machine down. `staffId` null = the whole salon. */
export const blocks = pgTable(
  'blocks',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id').references(() => staff.id, { onDelete: 'cascade' }),
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    reason: text('reason'),
  },
  (t) => [index('blocks_salon_starts_idx').on(t.salonId, t.startsAt)],
)

export const appointments = pgTable(
  'appointments',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    staffId: uuid('staff_id')
      .notNull()
      .references(() => staff.id, { onDelete: 'restrict' }),
    /** null = the owner added a walk-in by name, with no account behind it. */
    customerId: text('customer_id').references(() => user.id, { onDelete: 'set null' }),
    /** Snapshot — survives account deletion, and is what the shop actually calls. */
    customerName: text('customer_name').notNull(),
    customerPhone: text('customer_phone'),
    kind: appointmentKindEnum('kind').default('booking').notNull(),
    status: appointmentStatusEnum('status').default('confirmed').notNull(),
    /** For walk-ins these are the ESTIMATE, but they still occupy the chair. */
    startsAt: timestamp('starts_at', { withTimezone: true }).notNull(),
    endsAt: timestamp('ends_at', { withTimezone: true }).notNull(),
    /** Salon-local calendar date, set on insert. Serial numbers reset per day. */
    localDate: date('local_date').notNull(),
    /** The human token number. This is the product. */
    serial: integer('serial').notNull(),
    totalMinor: integer('total_minor').default(0).notNull(),
    notes: text('notes'),
    /** ACTUALS. These are what a future wait-time estimator would learn from. */
    startedAt: timestamp('started_at', { withTimezone: true }),
    completedAt: timestamp('completed_at', { withTimezone: true }),
    cancelReason: text('cancel_reason'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [
    uniqueIndex('appointments_salon_date_serial_uq').on(t.salonId, t.localDate, t.serial),
    index('appointments_salon_date_idx').on(t.salonId, t.localDate),
    index('appointments_customer_idx').on(t.customerId, t.startsAt),
    index('appointments_staff_idx').on(t.staffId, t.startsAt),
    index('appointments_status_idx').on(t.status),
  ],
)

/** An appointment is 1..n services. Snapshots so a price edit never rewrites history. */
export const appointmentItems = pgTable(
  'appointment_items',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    appointmentId: uuid('appointment_id')
      .notNull()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    serviceId: uuid('service_id').references(() => services.id, { onDelete: 'set null' }),
    nameSnapshot: text('name_snapshot').notNull(),
    priceMinorSnapshot: integer('price_minor_snapshot').notNull(),
    durationMinSnapshot: integer('duration_min_snapshot').notNull(),
  },
  (t) => [index('appointment_items_appt_idx').on(t.appointmentId)],
)

export const reviews = pgTable(
  'reviews',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    salonId: uuid('salon_id')
      .notNull()
      .references(() => salons.id, { onDelete: 'cascade' }),
    /** One review per visit. */
    appointmentId: uuid('appointment_id')
      .notNull()
      .unique()
      .references(() => appointments.id, { onDelete: 'cascade' }),
    customerId: text('customer_id').references(() => user.id, { onDelete: 'set null' }),
    customerName: text('customer_name').notNull(),
    rating: smallint('rating').notNull(),
    comment: text('comment'),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('reviews_salon_idx').on(t.salonId)],
)

export const notifications = pgTable(
  'notifications',
  {
    id: uuid('id').defaultRandom().primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    type: text('type').notNull(),
    title: text('title').notNull(),
    body: text('body'),
    data: jsonb('data').$type<Record<string, string | number | null>>(),
    readAt: timestamp('read_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
  },
  (t) => [index('notifications_user_idx').on(t.userId, t.createdAt)],
)

/* ═══════════════════════════════════════════════════════════════════════
   Relations
   ═══════════════════════════════════════════════════════════════════════ */

export const userRelations = relations(user, ({ many }) => ({
  salons: many(salons),
  appointments: many(appointments),
  notifications: many(notifications),
}))

export const salonRelations = relations(salons, ({ one, many }) => ({
  owner: one(user, { fields: [salons.ownerId], references: [user.id] }),
  hours: many(salonHours),
  services: many(services),
  staff: many(staff),
  appointments: many(appointments),
  reviews: many(reviews),
  blocks: many(blocks),
}))

export const salonHoursRelations = relations(salonHours, ({ one }) => ({
  salon: one(salons, { fields: [salonHours.salonId], references: [salons.id] }),
}))

export const serviceRelations = relations(services, ({ one }) => ({
  salon: one(salons, { fields: [services.salonId], references: [salons.id] }),
}))

export const staffRelations = relations(staff, ({ one, many }) => ({
  salon: one(salons, { fields: [staff.salonId], references: [salons.id] }),
  hours: many(staffHours),
  appointments: many(appointments),
}))

export const staffHoursRelations = relations(staffHours, ({ one }) => ({
  staff: one(staff, { fields: [staffHours.staffId], references: [staff.id] }),
}))

export const blockRelations = relations(blocks, ({ one }) => ({
  salon: one(salons, { fields: [blocks.salonId], references: [salons.id] }),
  staff: one(staff, { fields: [blocks.staffId], references: [staff.id] }),
}))

export const appointmentRelations = relations(appointments, ({ one, many }) => ({
  salon: one(salons, { fields: [appointments.salonId], references: [salons.id] }),
  staff: one(staff, { fields: [appointments.staffId], references: [staff.id] }),
  customer: one(user, { fields: [appointments.customerId], references: [user.id] }),
  items: many(appointmentItems),
  review: one(reviews),
}))

export const appointmentItemRelations = relations(appointmentItems, ({ one }) => ({
  appointment: one(appointments, {
    fields: [appointmentItems.appointmentId],
    references: [appointments.id],
  }),
  service: one(services, {
    fields: [appointmentItems.serviceId],
    references: [services.id],
  }),
}))

export const reviewRelations = relations(reviews, ({ one }) => ({
  salon: one(salons, { fields: [reviews.salonId], references: [salons.id] }),
  appointment: one(appointments, {
    fields: [reviews.appointmentId],
    references: [appointments.id],
  }),
  customer: one(user, { fields: [reviews.customerId], references: [user.id] }),
}))

export const notificationRelations = relations(notifications, ({ one }) => ({
  user: one(user, { fields: [notifications.userId], references: [user.id] }),
}))

/* ═══════════════════════════════════════════════════════════════════════
   Inferred types
   ═══════════════════════════════════════════════════════════════════════ */

export type User = typeof user.$inferSelect
export type Role = User['role']
export type Salon = typeof salons.$inferSelect
export type NewSalon = typeof salons.$inferInsert
export type SalonStatus = Salon['status']
export type SalonHour = typeof salonHours.$inferSelect
export type Service = typeof services.$inferSelect
export type NewService = typeof services.$inferInsert
export type ServiceCategory = Service['category']
export type Staff = typeof staff.$inferSelect
export type StaffHour = typeof staffHours.$inferSelect
export type Block = typeof blocks.$inferSelect
export type Appointment = typeof appointments.$inferSelect
export type NewAppointment = typeof appointments.$inferInsert
export type AppointmentStatus = Appointment['status']
export type AppointmentKind = Appointment['kind']
export type AppointmentItem = typeof appointmentItems.$inferSelect
export type Review = typeof reviews.$inferSelect
export type Notification = typeof notifications.$inferSelect

/** Reusable SQL fragment for "this row is holding a chair". */
export const occupyingStatusSql = sql`('pending','confirmed','in_progress')`
