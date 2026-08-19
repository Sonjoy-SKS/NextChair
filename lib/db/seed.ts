/**
 * NextChair seed — "an empty map is a dead demo" (blueprint §9 step 7).
 *
 * Run with `npm run seed`. PGlite is single-process, so stop `npm run dev` first.
 *
 * Three rules this file lives by:
 *
 *  1. **Idempotent.** Every seeded table is emptied first, in FK-safe order, then
 *     rewritten. Running it twice leaves the same database, not twice the data.
 *
 *  2. **Never fake live data** (blueprint §11.10). History is seeded freely — it
 *     already happened. Anything that would still be *happening* is only written
 *     when the wall clock says it could be: no `in_progress` haircut at 3 a.m.,
 *     no booking placed after closing time. If the seed runs at night it lays the
 *     upcoming bookings on the next open day and says so in the summary.
 *
 *  3. **Respect `appointments_no_overlap`.** Two occupying rows (pending /
 *     confirmed / in_progress) on one chair with overlapping `[startsAt, endsAt)`
 *     are rejected by Postgres with 23P01. Every appointment is laid out through
 *     `reserve()`, which walks a per-chair cursor forward and never hands back an
 *     interval that touches the previous one.
 */

import { randomUUID } from 'node:crypto'
import { hashPassword } from 'better-auth/crypto'
import { count } from 'drizzle-orm'
import type { PgTable } from 'drizzle-orm/pg-core'
import { closeDb, db } from './index'
import {
  account,
  appointmentItems,
  appointments,
  blocks,
  notifications,
  reviews,
  salonHours,
  salons,
  services,
  session,
  staff,
  staffHours,
  user,
  verification,
  type AppointmentKind,
  type AppointmentStatus,
  type SalonStatus,
  type ServiceCategory,
} from './schema'
import { DEFAULT_TIMEZONE, SEED_CENTER } from '../constants'
import {
  addLocalDays,
  addMinutes,
  instantFromLocal,
  localDateFor,
  MINUTE_MS,
  weekdayOfLocalDate,
} from '../utils/time'

/* ═══════════════════════════════════════════════════════════════════════
   Deterministic randomness — the same seed produces the same demo, so a
   screenshot taken today still matches the data tomorrow.
   ═══════════════════════════════════════════════════════════════════════ */

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const random = mulberry32(20260817)

function randInt(min: number, max: number): number {
  return min + Math.floor(random() * (max - min + 1))
}

function pick<T>(items: readonly T[]): T {
  return items[randInt(0, items.length - 1)]
}

function chance(probability: number): boolean {
  return random() < probability
}

/** Prices in a Dhaka salon are round numbers. Nobody charges ৳187. */
function roundTaka(taka: number): number {
  return Math.round(taka / 10) * 10
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

/* ═══════════════════════════════════════════════════════════════════════
   Geo — offsets from SEED_CENTER.
   ⚠ `lat` and `lng` are plain double precision columns, and the distance
   query goes through `ll_to_earth(lat, lng)` — LATITUDE FIRST, the opposite
   order to PostGIS's `ST_MakePoint(lng, lat)`. Latitude in `lat`. Always.
   ═══════════════════════════════════════════════════════════════════════ */

const METRES_PER_DEGREE_LAT = 111_320

function offsetFromCentre(metres: number, bearingDeg: number): { lat: number; lng: number } {
  const bearing = (bearingDeg * Math.PI) / 180
  const dLat = (metres * Math.cos(bearing)) / METRES_PER_DEGREE_LAT
  const dLng =
    (metres * Math.sin(bearing)) /
    (METRES_PER_DEGREE_LAT * Math.cos((SEED_CENTER.lat * Math.PI) / 180))
  return {
    lat: Number((SEED_CENTER.lat + dLat).toFixed(6)),
    lng: Number((SEED_CENTER.lng + dLng).toFixed(6)),
  }
}

/* ═══════════════════════════════════════════════════════════════════════
   The catalogue
   ═══════════════════════════════════════════════════════════════════════ */

type ServiceKey = keyof typeof SERVICE_CATALOGUE

const SERVICE_CATALOGUE = {
  haircut: { name: 'Haircut', nameBn: 'চুল কাটা', taka: [150, 400], min: [25, 40], category: 'hair' },
  beard: { name: 'Beard trim', nameBn: 'দাড়ি ট্রিম', taka: [80, 150], min: [15, 20], category: 'beard' },
  shave: { name: 'Shave', nameBn: 'শেভ', taka: [100, 130], min: [15, 25], category: 'beard' },
  massage: { name: 'Head massage', nameBn: 'মাথা ম্যাসাজ', taka: [150, 300], min: [20, 30], category: 'spa' },
  facial: { name: 'Facial', nameBn: 'ফেসিয়াল', taka: [500, 1200], min: [40, 60], category: 'facial' },
  colour: { name: 'Hair colour', nameBn: 'চুল রং', taka: [800, 2500], min: [60, 90], category: 'color' },
  kids: { name: 'Kids haircut', nameBn: 'বাচ্চাদের চুল কাটা', taka: [150, 220], min: [20, 30], category: 'hair' },
  wash: { name: 'Hair wash', nameBn: 'চুল ধোয়া', taka: [100, 160], min: [15, 20], category: 'hair' },
  spa: { name: 'Hair spa', nameBn: 'হেয়ার স্পা', taka: [700, 1400], min: [50, 70], category: 'spa' },
  threading: { name: 'Threading', nameBn: 'থ্রেডিং', taka: [100, 150], min: [15, 20], category: 'other' },
} as const satisfies Record<
  string,
  {
    name: string
    nameBn: string
    taka: readonly [number, number]
    min: readonly [number, number]
    category: ServiceCategory
  }
>

const COVERS = [
  'https://images.unsplash.com/photo-1585747860715-2ba37e788b70?w=800&q=70',
  'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=800&q=70',
  'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?w=800&q=70',
  'https://images.unsplash.com/photo-1560066984-138dadb4c035?w=800&q=70',
  'https://images.unsplash.com/photo-1562322140-8baeececf3df?w=800&q=70',
  'https://images.unsplash.com/photo-1599351431202-1e0f0137899a?w=800&q=70',
  'https://images.unsplash.com/photo-1595476108010-b4d1f102b1b1?w=800&q=70',
  'https://images.unsplash.com/photo-1622286342621-4bd786c2447c?w=800&q=70',
  'https://images.unsplash.com/photo-1580618672591-eb180b1a973f?w=800&q=70',
  'https://images.unsplash.com/photo-1519415943484-9fa1873496d4?w=800&q=70',
  'https://images.unsplash.com/photo-1493256338651-d82f7acb2b38?w=800&q=70',
  'https://images.unsplash.com/photo-1567894340315-735d7c361db0?w=800&q=70',
  'https://images.unsplash.com/photo-1605497788044-5a32c7078486?w=800&q=70',
] as const

/**
 * Chair portraits. Square crops, small — these render at ~40px on the owner
 * board and in the calendar column headers, so anything larger is wasted bytes
 * on a shop's mobile data.
 *
 * Deliberately barbers at work rather than headshots: the owner board is read
 * from across the room, and a face in context is easier to tell apart at 40px
 * than fifteen near-identical portrait crops.
 */
const CHAIR_PORTRAITS = [
  'https://images.unsplash.com/photo-1503443207922-dff7d543fd0e?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1531427186611-ecfd6d936c79?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1544723795-3fb6469f5b39?w=160&h=160&fit=crop&q=70',
  'https://images.unsplash.com/photo-1492562080023-ab3db95bfbce?w=160&h=160&fit=crop&q=70',
] as const

type SalonSpec = {
  name: string
  area: string
  addressLine: string
  about: string
  /** Metres and bearing from SEED_CENTER. Area names are the labels customers use. */
  metres: number
  bearing: number
  status: SalonStatus
  isOpenNow: boolean
  acceptsWalkins: boolean
  autoConfirm: boolean
  slotStepMin: number
  bufferMin: number
  minLeadMin: number
  cover: string | null
  /** 0 = Sunday … 6 = Saturday. The one weekday the shop shuts. */
  closedWeekday: number
  opens: string
  /** `closes` before `opens` means the shop runs past midnight — stored as the
      wall clock on the sign ('01:00'), never as a timestamp. */
  closes: string
  menu: ServiceKey[]
  /** The service seeded with `isActive: false`, so "Hidden services" has content. */
  hidden: ServiceKey
  chairs: string[]
}

const SALON_SPECS: SalonSpec[] = [
  {
    name: 'Shukhi Hair Studio',
    area: 'Bashundhara C-Block',
    addressLine: 'House 41, Road 5, Block C, Bashundhara R/A',
    about: 'Three chairs, no waiting room shouting. Take a serial and come back when it is your turn.',
    metres: 420,
    bearing: 55,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[0],
    closedWeekday: 2,
    opens: '10:00',
    closes: '22:00',
    menu: ['haircut', 'beard', 'shave', 'massage', 'colour'],
    hidden: 'wash',
    chairs: ['Rakib', 'Sohel', 'Jony'],
  },
  {
    name: 'New Look Gents Parlour',
    area: 'Jamuna Future Park',
    addressLine: 'Level 4, Jamuna Future Park, Kuril',
    about: 'Inside the mall, next to the food court escalator.',
    metres: 220,
    bearing: 110,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[1],
    closedWeekday: 3,
    opens: '10:00',
    closes: '21:00',
    menu: ['haircut', 'beard', 'kids', 'massage'],
    hidden: 'shave',
    chairs: ['Nasir', 'Rifat'],
  },
  {
    name: 'Rupali Beauty Lounge',
    area: 'Gulshan 1',
    addressLine: 'Road 11, Gulshan 1 Circle',
    about: 'Ladies parlour. Facial, colour and hair spa by appointment.',
    metres: 2300,
    bearing: 200,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: false,
    autoConfirm: true,
    slotStepMin: 30,
    bufferMin: 10,
    minLeadMin: 60,
    cover: COVERS[2],
    closedWeekday: 1,
    opens: '10:00',
    closes: '20:00',
    menu: ['haircut', 'facial', 'colour', 'spa', 'threading'],
    hidden: 'wash',
    chairs: ['Tanvir', 'Imran'],
  },
  {
    name: 'Style Zone Gents',
    area: 'Banani 11',
    addressLine: 'Road 11, Banani',
    about: 'Every booking is accepted by hand, so the chair is really there when you arrive.',
    metres: 1800,
    bearing: 250,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: false,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 45,
    cover: COVERS[3],
    closedWeekday: 0,
    opens: '09:00',
    closes: '21:00',
    menu: ['haircut', 'beard', 'shave', 'massage'],
    hidden: 'kids',
    chairs: ['Shakil', 'Jony'],
  },
  {
    name: 'Priyo Barber Shop',
    area: 'Mohakhali DOHS',
    addressLine: 'Road 9, Mohakhali DOHS',
    about: 'One chair, one barber, thirty years of it.',
    metres: 3200,
    bearing: 235,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 0,
    minLeadMin: 15,
    cover: null,
    closedWeekday: 5,
    opens: '09:00',
    closes: '21:00',
    menu: ['haircut', 'shave', 'beard'],
    hidden: 'massage',
    chairs: ['Sohel'],
  },
  {
    name: 'Chhoya Hair & Care',
    area: 'Uttara Sector 7',
    addressLine: 'Road 12, Sector 7, Uttara',
    about: 'Family salon. Kids on Saturday morning, so come early.',
    metres: 5800,
    bearing: 350,
    status: 'active',
    isOpenNow: false,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 30,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[4],
    closedWeekday: 1,
    opens: '10:00',
    closes: '21:00',
    menu: ['haircut', 'kids', 'facial', 'massage', 'wash'],
    hidden: 'colour',
    chairs: ['Imran', 'Rakib'],
  },
  {
    name: 'Nokshi Beauty Parlour',
    area: 'Dhanmondi 27',
    addressLine: 'Road 27, Dhanmondi',
    about: 'Bridal and colour work. Bookings are accepted one by one.',
    metres: 5200,
    bearing: 225,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: false,
    slotStepMin: 30,
    bufferMin: 10,
    minLeadMin: 60,
    cover: COVERS[5],
    closedWeekday: 2,
    opens: '10:00',
    closes: '20:00',
    menu: ['haircut', 'facial', 'colour', 'threading', 'spa', 'massage'],
    hidden: 'wash',
    chairs: ['Tanvir', 'Nasir'],
  },
  {
    name: 'Bondhu Hair Cutting',
    area: 'Mirpur 10',
    addressLine: 'Mirpur 10 roundabout, shop 14',
    about: 'Cheap, fast and busy from four o clock.',
    metres: 5900,
    bearing: 290,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[6],
    closedWeekday: 4,
    opens: '09:00',
    closes: '22:00',
    menu: ['haircut', 'beard', 'shave', 'kids'],
    hidden: 'wash',
    chairs: ['Jony', 'Shakil', 'Rifat'],
  },
  {
    name: 'Raat Din Gents Salon',
    area: 'Baridhara',
    addressLine: 'Block J, Baridhara diplomatic zone gate',
    about: 'Opens at two in the afternoon and works through to one in the morning.',
    metres: 1500,
    bearing: 40,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[7],
    closedWeekday: 2,
    // ⚠ The cross-midnight shop: opens 14:00, closes 01:00 the NEXT morning.
    //   `closes_at` is stored as '01:00' and the close minute rolls past 1440,
    //   which is what keeps a 00:30 haircut on the right `localDate`.
    opens: '14:00',
    closes: '01:00',
    menu: ['haircut', 'beard', 'massage', 'shave', 'wash'],
    hidden: 'kids',
    chairs: ['Nasir', 'Imran'],
  },
  {
    name: 'Alo Hair Studio',
    area: 'Rampura',
    addressLine: 'Rampura TV Centre road',
    about: 'Cut, colour and a proper head massage.',
    metres: 4100,
    bearing: 160,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 30,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[8],
    closedWeekday: 2,
    opens: '10:00',
    closes: '21:00',
    menu: ['haircut', 'colour', 'massage', 'beard'],
    hidden: 'spa',
    chairs: ['Rakib', 'Tanvir'],
  },
  {
    name: 'Modern Gents Care',
    area: 'Badda',
    addressLine: 'Middle Badda main road',
    about: 'Small shop, two chairs, no appointment needed.',
    metres: 3000,
    bearing: 140,
    status: 'active',
    isOpenNow: false,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: null,
    closedWeekday: 6,
    opens: '10:00',
    closes: '21:00',
    menu: ['haircut', 'beard', 'shave'],
    hidden: 'massage',
    chairs: ['Sohel', 'Shakil'],
  },
  {
    name: 'Shanti Hair & Beauty',
    area: 'Khilgaon',
    addressLine: 'Khilgaon Taltola market',
    about: 'Separate ladies floor upstairs.',
    metres: 5600,
    bearing: 175,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 10,
    minLeadMin: 30,
    cover: COVERS[9],
    closedWeekday: 3,
    opens: '10:00',
    closes: '21:00',
    menu: ['haircut', 'facial', 'threading', 'massage'],
    hidden: 'colour',
    chairs: ['Rifat', 'Imran'],
  },
  {
    name: 'Tarun Barber Point',
    area: 'Farmgate',
    addressLine: 'Indira Road, Farmgate',
    about: 'Student prices, five minutes from the Tejgaon college gate.',
    metres: 5400,
    bearing: 240,
    status: 'active',
    isOpenNow: true,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[10],
    closedWeekday: 0,
    opens: '09:00',
    closes: '21:00',
    menu: ['haircut', 'beard', 'shave', 'wash'],
    hidden: 'kids',
    chairs: ['Shakil', 'Jony'],
  },
  {
    name: 'Sonali Beauty Care',
    area: 'Shyamoli',
    addressLine: 'Shyamoli square, second floor',
    about: 'New shop, waiting to be checked before it goes live.',
    metres: 5950,
    bearing: 262,
    // Waiting for the admin to approve — /admin/salons needs something to do.
    status: 'pending',
    isOpenNow: false,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 30,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[11],
    closedWeekday: 1,
    opens: '10:00',
    closes: '20:00',
    menu: ['haircut', 'facial', 'threading'],
    hidden: 'spa',
    chairs: ['Tanvir'],
  },
  {
    name: 'Nagorik Hair Lounge',
    area: 'Motijheel',
    addressLine: 'Dilkusha C/A, Motijheel',
    about: 'Half set up. The owner has not sent it for review yet.',
    metres: 5700,
    bearing: 195,
    status: 'draft',
    isOpenNow: false,
    acceptsWalkins: true,
    autoConfirm: true,
    slotStepMin: 15,
    bufferMin: 5,
    minLeadMin: 30,
    cover: COVERS[12],
    closedWeekday: 5,
    opens: '09:00',
    closes: '20:00',
    menu: ['haircut', 'beard', 'massage'],
    hidden: 'shave',
    chairs: ['Nasir'],
  },
]

/**
 * Eight named regulars the demo talks about, then a wider bench.
 *
 * The bench is not padding. Five days of history across thirteen salons is a few
 * hundred visits, and with only eight accounts every one of them would show up
 * having had fifteen haircuts in a week — which is exactly the kind of detail
 * that makes a reviewer stop trusting the rest of the data.
 */
const CUSTOMER_SPECS = [
  { name: 'Karim Uddin', email: 'karim@demo.test', phone: '01712345601' },
  { name: 'Rahim Mia', email: 'rahim@demo.test', phone: '01712345602' },
  { name: 'Shahin Alam', email: 'shahin@demo.test', phone: '01812345603' },
  { name: 'Mizanur Rahman', email: 'mizan@demo.test', phone: '01912345604' },
  { name: 'Faisal Ahmed', email: 'faisal@demo.test', phone: '01612345605' },
  { name: 'Tanjila Akter', email: 'tanjila@demo.test', phone: '01512345606' },
  { name: 'Nusrat Jahan', email: 'nusrat@demo.test', phone: '01312345607' },
  { name: 'Sabbir Hossain', email: 'sabbir@demo.test', phone: '01412345608' },
  { name: 'Ruhul Amin', email: 'ruhul@demo.test', phone: '01712345609' },
  { name: 'Jahid Hasan', email: 'jahid@demo.test', phone: '01712345610' },
  { name: 'Masud Parvez', email: 'masud@demo.test', phone: '01812345611' },
  { name: 'Sumaiya Islam', email: 'sumaiya@demo.test', phone: '01912345612' },
  { name: 'Ashraful Islam', email: 'ashraful@demo.test', phone: '01612345613' },
  { name: 'Rezaul Karim', email: 'rezaul@demo.test', phone: '01512345614' },
  { name: 'Farhana Yasmin', email: 'farhana@demo.test', phone: '01312345615' },
  { name: 'Emran Chowdhury', email: 'emran@demo.test', phone: '01412345616' },
  { name: 'Shafiqul Bari', email: 'shafiq@demo.test', phone: '01712345617' },
  { name: 'Delwar Hossain', email: 'delwar@demo.test', phone: '01812345618' },
  { name: 'Papia Sultana', email: 'papia@demo.test', phone: '01912345619' },
  { name: 'Kamrul Hasan', email: 'kamrul@demo.test', phone: '01612345620' },
  { name: 'Nazmul Huda', email: 'nazmul@demo.test', phone: '01712345621' },
  { name: 'Rokeya Begum', email: 'rokeya@demo.test', phone: '01512345622' },
  { name: 'Tofazzal Hossain', email: 'tofazzal@demo.test', phone: '01312345623' },
  { name: 'Ariful Islam', email: 'arif.i@demo.test', phone: '01412345624' },
]

/** Walk-ins the owner typed in by hand — no account behind the name. */
const WALKIN_NAMES = ['Jashim', 'Anwar', 'Babul', 'Hasan', 'Rony', 'Milon', 'Selim', 'Tuhin']

const REVIEW_COMMENTS_GOOD = [
  'Fast, clean cut. Took the serial and walked in on time.',
  'Best beard trim in the area. No waiting at all.',
  'Good work, fair price, clean towels.',
  'Took me exactly at my time. That never happens here.',
  'Neat shop and the AC actually works.',
  'Rakib knows what he is doing. Coming back next month.',
  'Serial number saved me an hour of standing around.',
  'Friendly, quick, and they did not push extra services.',
]

const REVIEW_COMMENTS_MIXED = [
  'Cut was fine but I waited about fifteen minutes past my time.',
  'Decent for the price. The shop was very crowded.',
  'Good cut, but the head massage was rushed.',
]

/* ═══════════════════════════════════════════════════════════════════════
   Types used while planning
   ═══════════════════════════════════════════════════════════════════════ */

type SeededService = {
  id: string
  name: string
  nameBn: string
  priceMinor: number
  durationMin: number
}

type SeededSalon = {
  id: string
  spec: SalonSpec
  slug: string
  timezone: string
  staffIds: string[]
  activeServices: SeededService[]
}

type DayWindow = { openAt: Date; closeAt: Date } | null

type Interval = { start: Date; end: Date }

type PlannedItem = {
  serviceId: string
  nameSnapshot: string
  priceMinorSnapshot: number
  durationMinSnapshot: number
}

type PlannedAppointment = {
  id: string
  salonId: string
  staffId: string
  customerId: string | null
  customerName: string
  customerPhone: string | null
  kind: AppointmentKind
  status: AppointmentStatus
  startsAt: Date
  endsAt: Date
  localDate: string
  totalMinor: number
  notes: string | null
  startedAt: Date | null
  completedAt: Date | null
  cancelReason: string | null
  items: PlannedItem[]
  /** Filled in later so the demo customer's newest visit can stay unreviewed. */
  review?: { rating: number; comment: string | null }
}

/** One chair, one moving cursor. This is what keeps 23P01 from ever firing. */
type Chair = { staffId: string; cursor: Date }

/**
 * One cursor per chair per local date, shared by every planning pass. Without a
 * single registry the "later today" pass and the "next open day" pass would each
 * start a fresh cursor for the same chair and eventually hand out two overlapping
 * intervals — which the exclusion constraint would reject with 23P01.
 */
const chairRegistry = new Map<string, Chair>()

function chairFor(staffId: string, localDate: string, start: Date): Chair {
  const key = `${staffId}|${localDate}`
  const existing = chairRegistry.get(key)
  if (existing) return existing
  const chair: Chair = { staffId, cursor: start }
  chairRegistry.set(key, chair)
  return chair
}

/* ═══════════════════════════════════════════════════════════════════════
   Layout helpers
   ═══════════════════════════════════════════════════════════════════════ */

function timeToMin(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + (m || 0)
}

/**
 * The salon's open window on a local date, as real instants. A shop that closes
 * at 01:00 gets a close minute past 1440, which `instantFromLocal` rolls into the
 * next calendar day while `localDate` stays put.
 */
function windowFor(salon: SeededSalon, localDate: string): DayWindow {
  const weekday = weekdayOfLocalDate(localDate)
  const { spec } = salon
  if (weekday === spec.closedWeekday) return null
  const openMin = timeToMin(spec.opens)
  // A close time at or before the open time means the shop runs past midnight.
  const closeMin = timeToMin(spec.closes) <= openMin ? timeToMin(spec.closes) + 1440 : timeToMin(spec.closes)
  return {
    openAt: instantFromLocal(localDate, openMin, salon.timezone),
    closeAt: instantFromLocal(localDate, closeMin, salon.timezone),
  }
}

/** The next local date on or after `from` that this salon is actually open. */
function nextOpenDate(salon: SeededSalon, from: string, maxDays = 8): string | null {
  for (let i = 0; i < maxDays; i += 1) {
    const date = addLocalDays(from, i)
    if (windowFor(salon, date)) return date
  }
  return null
}

/**
 * Walk the chair's cursor forward and hand back a free interval, or null when the
 * day has no room left. Blocked intervals are jumped over rather than booked
 * through, so a seeded lunch break and a seeded booking never contradict.
 */
function reserve(
  chair: Chair,
  earliest: Date,
  durationMin: number,
  hardEnd: Date,
  blocked: Interval[],
): Interval | null {
  let start = new Date(Math.max(chair.cursor.getTime(), earliest.getTime()))
  for (let guard = 0; guard < 8; guard += 1) {
    const end = addMinutes(start, durationMin)
    const hit = blocked.find((b) => start < b.end && end > b.start)
    if (!hit) break
    start = new Date(hit.end)
  }
  const end = addMinutes(start, durationMin)
  if (end.getTime() > hardEnd.getTime()) return null
  chair.cursor = end
  return { start, end }
}

/* ═══════════════════════════════════════════════════════════════════════
   Appointment construction
   ═══════════════════════════════════════════════════════════════════════ */

function pickServices(salon: SeededSalon): SeededService[] {
  const menu = salon.activeServices
  const first = menu[randInt(0, menu.length - 1)]
  if (menu.length > 1 && chance(0.35)) {
    const second = menu[randInt(0, menu.length - 1)]
    if (second.id !== first.id) return [first, second]
  }
  return [first]
}

function itemsFor(chosen: SeededService[]): PlannedItem[] {
  return chosen.map((s) => ({
    serviceId: s.id,
    nameSnapshot: s.name,
    priceMinorSnapshot: s.priceMinor,
    durationMinSnapshot: s.durationMin,
  }))
}

function serviceMinutes(chosen: SeededService[]): number {
  return chosen.reduce((total, s) => total + s.durationMin, 0)
}

function totalMinorOf(items: PlannedItem[]): number {
  return items.reduce((total, i) => total + i.priceMinorSnapshot, 0)
}

type CustomerRef = { id: string | null; name: string; phone: string | null }

function makeAppointment(
  salon: SeededSalon,
  staffId: string,
  slot: Interval,
  chosen: SeededService[],
  customer: CustomerRef,
  status: AppointmentStatus,
  kind: AppointmentKind = 'booking',
): PlannedAppointment {
  const items = itemsFor(chosen)
  return {
    id: randomUUID(),
    salonId: salon.id,
    staffId,
    customerId: customer.id,
    customerName: customer.name,
    customerPhone: customer.phone,
    kind,
    status,
    startsAt: slot.start,
    endsAt: slot.end,
    localDate: localDateFor(slot.start, salon.timezone),
    totalMinor: totalMinorOf(items),
    notes: null,
    startedAt: null,
    completedAt: null,
    cancelReason: null,
    items,
  }
}

/**
 * ACTUALS. Some cuts run over the estimate and some run under — that spread is
 * exactly what a future wait-time estimator would learn from, so it is seeded
 * rather than made perfect.
 */
function applyCompletedActuals(appointment: PlannedAppointment, expectedMin: number): void {
  const startDrift = randInt(-4, 12)
  const startedAt = addMinutes(appointment.startsAt, startDrift)
  const factor = 0.75 + random() * 0.6
  const actualMin = Math.max(10, Math.round((expectedMin * factor) / 5) * 5)
  appointment.startedAt = startedAt
  appointment.completedAt = addMinutes(startedAt, actualMin)
  appointment.status = 'completed'
}

/* ═══════════════════════════════════════════════════════════════════════
   The seed
   ═══════════════════════════════════════════════════════════════════════ */

async function seed(): Promise<void> {
  const now = new Date()
  const notes: string[] = []

  /* ── 1. Wipe, FK-safe ─────────────────────────────────────────────
     Children before parents. This is what makes a second run a no-op
     rather than a doubling. It also clears any account created by hand
     in the browser — this database is a demo fixture, not a home. */
  await db.delete(appointmentItems)
  await db.delete(reviews)
  await db.delete(appointments)
  await db.delete(blocks)
  await db.delete(staffHours)
  await db.delete(staff)
  await db.delete(services)
  await db.delete(salonHours)
  await db.delete(salons)
  await db.delete(notifications)
  await db.delete(account)
  await db.delete(session)
  await db.delete(verification)
  await db.delete(user)
  console.log('▸ cleared previous seed data')

  /* ── 2. Accounts ──────────────────────────────────────────────────
     Better Auth v1.6 hashes with scrypt. Reaching for its own helper is
     the only way the hash is guaranteed to match what `verifyPassword`
     expects — hand-rolling scrypt here would fail silently at login. */
  const passwordHash = await hashPassword('demo1234')

  type SeededUser = { id: string; name: string; email: string; phone: string | null }

  const userRows: (typeof user.$inferInsert)[] = []
  const accountRows: (typeof account.$inferInsert)[] = []

  function addUser(
    name: string,
    email: string,
    role: 'customer' | 'owner' | 'admin',
    phone: string | null,
  ): SeededUser {
    const id = randomUUID()
    userRows.push({
      id,
      name,
      email,
      emailVerified: true,
      role,
      phone,
      createdAt: new Date(now.getTime() - 60 * 24 * 3600_000),
      updatedAt: now,
    })
    accountRows.push({
      id: randomUUID(),
      accountId: id,
      providerId: 'credential',
      userId: id,
      password: passwordHash,
      createdAt: new Date(now.getTime() - 60 * 24 * 3600_000),
      updatedAt: now,
    })
    return { id, name, email, phone }
  }

  const demoOwner = addUser('Kamal Ahmed', 'owner@demo.test', 'owner', '01711000001')
  const demoCustomer = addUser('Arif Hossain', 'customer@demo.test', 'customer', '01711000002')
  addUser('NextChair Admin', 'admin@demo.test', 'admin', '01711000003')

  const customers: SeededUser[] = [
    demoCustomer,
    ...CUSTOMER_SPECS.map((c) => addUser(c.name, c.email, 'customer', c.phone)),
  ]

  /** Every salon but the first belongs to its own owner, so the demo owner's
      dashboard shows exactly one shop. */
  const owners = SALON_SPECS.map((spec, i) =>
    i === 0
      ? demoOwner
      : addUser(
          `${spec.name} owner`,
          `owner${i + 1}@demo.test`,
          'owner',
          `0171100${String(1000 + i).slice(-4)}`,
        ),
  )

  await db.insert(user).values(userRows)
  await db.insert(account).values(accountRows)

  /* ── 3. Salons, hours, services, chairs ───────────────────────────── */
  const salonRows: (typeof salons.$inferInsert)[] = []
  const hourRows: (typeof salonHours.$inferInsert)[] = []
  const serviceRows: (typeof services.$inferInsert)[] = []
  const staffRows: (typeof staff.$inferInsert)[] = []
  const seeded: SeededSalon[] = []
  const usedSlugs = new Set<string>()

  SALON_SPECS.forEach((spec, index) => {
    const id = randomUUID()
    const { lat, lng } = offsetFromCentre(spec.metres, spec.bearing)

    let slug = slugify(`${spec.name} ${spec.area}`)
    while (usedSlugs.has(slug)) slug = `${slug}-2`
    usedSlugs.add(slug)

    salonRows.push({
      id,
      ownerId: owners[index].id,
      name: spec.name,
      slug,
      phone: `0195500${String(1000 + index).slice(-4)}`,
      about: spec.about,
      addressLine: spec.addressLine,
      area: spec.area,
      city: 'Dhaka',
      timezone: DEFAULT_TIMEZONE,
      // ⚠ latitude into `lat`, longitude into `lng`. Never the other way round.
      lat,
      lng,
      coverImageUrl: spec.cover,
      status: spec.status,
      isOpenNow: spec.isOpenNow,
      acceptsWalkins: spec.acceptsWalkins,
      autoConfirm: spec.autoConfirm,
      slotStepMin: spec.slotStepMin,
      bufferMin: spec.bufferMin,
      minLeadMin: spec.minLeadMin,
      createdAt: new Date(now.getTime() - (40 - index) * 24 * 3600_000),
      updatedAt: now,
    })

    for (let weekday = 0; weekday <= 6; weekday += 1) {
      hourRows.push({
        id: randomUUID(),
        salonId: id,
        weekday,
        opensAt: spec.opens,
        // Stored as the wall clock the sign says — '01:00' for the late shop.
        closesAt: spec.closes,
        isClosed: weekday === spec.closedWeekday,
      })
    }

    const activeServices: SeededService[] = spec.menu.map((key, i) => {
      const def = SERVICE_CATALOGUE[key]
      const priceMinor = roundTaka(randInt(def.taka[0], def.taka[1])) * 100
      const durationMin = Math.round(randInt(def.min[0], def.min[1]) / 5) * 5
      const serviceId = randomUUID()
      serviceRows.push({
        id: serviceId,
        salonId: id,
        name: def.name,
        nameBn: def.nameBn,
        description: null,
        priceMinor,
        durationMin,
        category: def.category,
        isActive: true,
        sortOrder: i,
      })
      return { id: serviceId, name: def.name, nameBn: def.nameBn, priceMinor, durationMin }
    })

    // One hidden service per salon, so "Hidden services" is never an empty group.
    const hiddenDef = SERVICE_CATALOGUE[spec.hidden]
    serviceRows.push({
      id: randomUUID(),
      salonId: id,
      name: hiddenDef.name,
      nameBn: hiddenDef.nameBn,
      description: null,
      priceMinor: roundTaka(randInt(hiddenDef.taka[0], hiddenDef.taka[1])) * 100,
      durationMin: Math.round(randInt(hiddenDef.min[0], hiddenDef.min[1]) / 5) * 5,
      category: hiddenDef.category,
      isActive: false,
      sortOrder: spec.menu.length,
    })

    const staffIds = spec.chairs.map((name, i) => {
      const staffId = randomUUID()
      // Deterministic so a reseed doesn't reshuffle every face, and offset by
      // salon so two neighbouring shops don't show the same barber.
      const portrait = CHAIR_PORTRAITS[(index * 3 + i) % CHAIR_PORTRAITS.length]
      staffRows.push({
        id: staffId,
        salonId: id,
        name,
        // Every fifth chair has no photo on purpose. Most real shops will never
        // upload one, so the initials fallback is the common case, not the edge
        // case — seeding it means the UI is exercised in the state it will
        // actually ship in.
        avatarUrl: (index + i) % 5 === 0 ? null : portrait,
        isActive: true,
        sortOrder: i,
      })
      return staffId
    })

    seeded.push({ id, spec, slug, timezone: DEFAULT_TIMEZONE, staffIds, activeServices })
  })

  await db.insert(salons).values(salonRows)
  await db.insert(salonHours).values(hourRows)
  await db.insert(services).values(serviceRows)
  await db.insert(staff).values(staffRows)

  /* ── 4. Blocks — the Friday prayer break, on the next Friday ────────
     Seeded on a future day only, so it can never contradict a booking
     that has already happened. */
  const blockRows: (typeof blocks.$inferInsert)[] = []
  const blockedBySalon = new Map<string, Interval[]>()
  const todayLocal = localDateFor(now, DEFAULT_TIMEZONE)

  for (const salon of seeded.filter((s) => s.spec.status === 'active').slice(0, 4)) {
    for (let i = 1; i <= 8; i += 1) {
      const date = addLocalDays(todayLocal, i)
      if (weekdayOfLocalDate(date) !== 5) continue // 5 = Friday
      if (!windowFor(salon, date)) break
      const start = instantFromLocal(date, 12 * 60 + 30, salon.timezone)
      const end = instantFromLocal(date, 14 * 60, salon.timezone)
      blockRows.push({
        id: randomUUID(),
        salonId: salon.id,
        staffId: null,
        startsAt: start,
        endsAt: end,
        reason: 'Jumma prayer',
      })
      blockedBySalon.set(salon.id, [{ start, end }])
      break
    }
  }
  if (blockRows.length > 0) await db.insert(blocks).values(blockRows)

  /* ── 5. Appointments ──────────────────────────────────────────────── */
  const planned: PlannedAppointment[] = []
  const activeSalons = seeded.filter((s) => s.spec.status === 'active')

  function customerRef(u: SeededUser): CustomerRef {
    return { id: u.id, name: u.name, phone: u.phone }
  }

  /**
   * The demo customer is never picked at random. Nine accounts spread over five
   * days of history would otherwise give every one of them a haircut every
   * second day — and `customer@demo.test` needs a history that was chosen, not
   * one that happened to fall out of a dice roll.
   */
  const otherCustomers = customers.slice(1)

  function walkinRef(): CustomerRef {
    return { id: null, name: pick(WALKIN_NAMES), phone: chance(0.6) ? `0171${randInt(1000000, 9999999)}` : null }
  }

  // ── 5a. History. Yesterday is the densest day; three more open days
  //        behind it give every active salon enough finished visits for
  //        reviews and for an honest average duration.
  const HISTORY_DAYS = 4

  for (const salon of activeSalons) {
    const blockedHere = blockedBySalon.get(salon.id) ?? []
    let cursorDate = addLocalDays(todayLocal, -1)
    let daysDone = 0
    let lookback = 0

    while (daysDone < HISTORY_DAYS && lookback < 12) {
      lookback += 1
      const window = windowFor(salon, cursorDate)
      if (!window) {
        cursorDate = addLocalDays(cursorDate, -1)
        continue
      }

      const target = daysDone === 0 ? randInt(4, 10) : randInt(3, 6)
      const chairs: Chair[] = salon.staffIds.map((staffId) =>
        chairFor(staffId, cursorDate, addMinutes(window.openAt, randInt(0, 40))),
      )

      for (let i = 0; i < target; i += 1) {
        const chair = chairs[i % chairs.length]
        const chosen = pickServices(salon)
        const duration = serviceMinutes(chosen) + salon.spec.bufferMin
        const slot = reserve(
          chair,
          addMinutes(chair.cursor, randInt(0, 25)),
          duration,
          window.closeAt,
          blockedHere,
        )
        if (!slot) continue

        const customer = chance(0.3) ? customerRef(pick(otherCustomers)) : walkinRef()
        const kind: AppointmentKind = customer.id ? 'booking' : 'walkin'
        const appointment = makeAppointment(
          salon,
          chair.staffId,
          slot,
          chosen,
          customer,
          'completed',
          kind,
        )

        const roll = random()
        if (roll < 0.08) {
          appointment.status = 'no_show'
        } else if (roll < 0.14) {
          appointment.status = 'cancelled_by_customer'
          appointment.cancelReason = 'Could not make it'
        } else {
          applyCompletedActuals(appointment, serviceMinutes(chosen))
        }
        planned.push(appointment)
      }

      daysDone += 1
      cursorDate = addLocalDays(cursorDate, -1)
    }
  }

  // ── 5b. Today. Only what the clock can honestly support: finished
  //        visits from earlier today always, a chair in progress and
  //        upcoming bookings only while the shop is actually open.
  const LIVE_SALON_COUNT = 5
  const liveSalons = activeSalons.slice(0, LIVE_SALON_COUNT)
  const pendingSalons = activeSalons.filter((s) => !s.spec.autoConfirm)
  /** Whatever the hour, every shop that is genuinely open right now gets a
      live picture — including the late-night one at midnight. */
  const openRightNow = activeSalons.filter((s) => {
    const w = windowFor(s, todayLocal)
    return (
      w !== null &&
      s.spec.isOpenNow &&
      now.getTime() >= w.openAt.getTime() &&
      now.getTime() < w.closeAt.getTime()
    )
  })
  const todaySalons = [...new Set([...liveSalons, ...pendingSalons, ...openRightNow])]

  let inProgressCount = 0
  let upcomingToday = 0

  for (const salon of todaySalons) {
    const window = windowFor(salon, todayLocal)
    if (!window) continue
    const blockedHere = blockedBySalon.get(salon.id) ?? []

    const chairs: Chair[] = salon.staffIds.map((staffId) =>
      chairFor(staffId, todayLocal, addMinutes(window.openAt, randInt(0, 30))),
    )

    // Finished earlier today. Stops 25 minutes short of now, leaving room for
    // a chair that is genuinely still in progress.
    const doneCutoff = new Date(Math.min(now.getTime() - 25 * MINUTE_MS, window.closeAt.getTime()))
    for (const chair of chairs) {
      const howMany = randInt(1, 4)
      for (let i = 0; i < howMany; i += 1) {
        const chosen = pickServices(salon)
        const duration = serviceMinutes(chosen) + salon.spec.bufferMin
        const slot = reserve(
          chair,
          addMinutes(chair.cursor, randInt(0, 30)),
          duration,
          doneCutoff,
          blockedHere,
        )
        if (!slot) break
        const customer = chance(0.4) ? customerRef(pick(otherCustomers)) : walkinRef()
        const appointment = makeAppointment(
          salon,
          chair.staffId,
          slot,
          chosen,
          customer,
          'completed',
          customer.id ? 'booking' : 'walkin',
        )
        if (chance(0.1)) {
          appointment.status = 'no_show'
        } else {
          applyCompletedActuals(appointment, serviceMinutes(chosen))
        }
        planned.push(appointment)
      }
    }

    const isOpenRightNow =
      salon.spec.isOpenNow &&
      now.getTime() >= window.openAt.getTime() &&
      now.getTime() < window.closeAt.getTime()

    if (!isOpenRightNow) continue

    // One chair in the middle of a cut, started 5–20 minutes ago.
    const busyChair = chairs[0]
    const chosen = pickServices(salon)
    const duration = serviceMinutes(chosen) + salon.spec.bufferMin
    const wantedStart = addMinutes(now, -randInt(5, 20))
    if (busyChair.cursor.getTime() <= wantedStart.getTime()) {
      const slot = reserve(busyChair, wantedStart, duration, window.closeAt, blockedHere)
      if (slot) {
        const customer = chance(0.5) ? customerRef(pick(otherCustomers)) : walkinRef()
        const appointment = makeAppointment(
          salon,
          busyChair.staffId,
          slot,
          chosen,
          customer,
          'in_progress',
          customer.id ? 'booking' : 'walkin',
        )
        appointment.startedAt = slot.start
        planned.push(appointment)
        inProgressCount += 1
      }
    }

    // Walk-ins waiting their turn — they hold the chair like anything else.
    if (salon.spec.acceptsWalkins) {
      for (let i = 0; i < randInt(1, 2); i += 1) {
        const chair = chairs[i % chairs.length]
        const walkinServices = pickServices(salon)
        const walkinDuration = serviceMinutes(walkinServices) + salon.spec.bufferMin
        const slot = reserve(
          chair,
          addMinutes(now, 5),
          walkinDuration,
          window.closeAt,
          blockedHere,
        )
        if (!slot) break
        planned.push(
          makeAppointment(
            salon,
            chair.staffId,
            slot,
            walkinServices,
            walkinRef(),
            'confirmed',
            'walkin',
          ),
        )
        upcomingToday += 1
      }
    }

    // Booked times later today.
    const earliest = addMinutes(now, salon.spec.minLeadMin)
    for (let i = 0; i < randInt(2, 4); i += 1) {
      const chair = chairs[i % chairs.length]
      const bookedServices = pickServices(salon)
      const bookedDuration = serviceMinutes(bookedServices) + salon.spec.bufferMin
      const slot = reserve(
        chair,
        addMinutes(earliest, i * randInt(10, 35)),
        bookedDuration,
        window.closeAt,
        blockedHere,
      )
      if (!slot) break
      const status: AppointmentStatus = salon.spec.autoConfirm ? 'confirmed' : 'pending'
      planned.push(
        makeAppointment(
          salon,
          chair.staffId,
          slot,
          bookedServices,
          customerRef(pick(otherCustomers)),
          status,
        ),
      )
      upcomingToday += 1
    }
  }

  // ── 5c. The demo customer's upcoming booking. Today if the shop still has
  //        room, otherwise the next day it opens — never a booking placed in
  //        a closed shop.
  const demoSalon = seeded[0]
  let demoBookingDate = todayLocal
  let demoBooking: PlannedAppointment | null = null

  for (let attempt = 0; attempt < 8 && !demoBooking; attempt += 1) {
    const date = attempt === 0 ? todayLocal : addLocalDays(todayLocal, attempt)
    const window = windowFor(demoSalon, date)
    if (!window) continue

    const chairs = demoSalon.staffIds.map((staffId) =>
      chairFor(staffId, date, window.openAt),
    )

    const chosen = [demoSalon.activeServices[0], demoSalon.activeServices[1]]
    const duration = serviceMinutes(chosen) + demoSalon.spec.bufferMin
    const earliest =
      date === todayLocal
        ? addMinutes(now, demoSalon.spec.minLeadMin + 20)
        : addMinutes(window.openAt, 90)

    for (const chair of chairs) {
      const slot = reserve(
        chair,
        earliest,
        duration,
        window.closeAt,
        blockedBySalon.get(demoSalon.id) ?? [],
      )
      if (!slot) continue
      demoBooking = makeAppointment(
        demoSalon,
        chair.staffId,
        slot,
        chosen,
        customerRef(demoCustomer),
        'confirmed',
      )
      demoBooking.notes = 'Short on the sides, no gel.'
      demoBookingDate = date
      planned.push(demoBooking)
      break
    }
  }

  if (!demoBooking) {
    notes.push('No upcoming booking could be placed for customer@demo.test.')
  } else if (demoBookingDate !== todayLocal) {
    notes.push(
      `The demo customer's booking is on ${demoBookingDate}, not today — ` +
        `${demoSalon.spec.name} is already closed at this hour, and a booking inside a ` +
        'closed shop would be a lie.',
    )
  }

  // ── 5d. A couple of booked times on the next open day for a few salons,
  //        so the owner's calendar is not empty tomorrow.
  for (const salon of activeSalons.slice(0, 6)) {
    const date = nextOpenDate(salon, addLocalDays(todayLocal, 1))
    if (!date) continue
    const window = windowFor(salon, date)
    if (!window) continue
    const chairs: Chair[] = salon.staffIds.map((staffId) =>
      chairFor(staffId, date, addMinutes(window.openAt, randInt(30, 120))),
    )
    for (let i = 0; i < randInt(2, 3); i += 1) {
      const chair = chairs[i % chairs.length]
      const chosen = pickServices(salon)
      const duration = serviceMinutes(chosen) + salon.spec.bufferMin
      const slot = reserve(
        chair,
        addMinutes(chair.cursor, randInt(15, 60)),
        duration,
        window.closeAt,
        blockedBySalon.get(salon.id) ?? [],
      )
      if (!slot) break
      planned.push(
        makeAppointment(
          salon,
          chair.staffId,
          slot,
          chosen,
          customerRef(pick(otherCustomers)),
          salon.spec.autoConfirm ? 'confirmed' : 'pending',
        ),
      )
    }
  }

  // ── 5e. Give the demo customer a history. Three finished visits are
  //        re-attributed from the seeded past, so the layout stays valid.
  const demoPastCandidates = planned
    .filter(
      (a) =>
        a.status === 'completed' &&
        a.customerId !== demoCustomer.id &&
        a.completedAt !== null &&
        a.completedAt.getTime() < now.getTime(),
    )
    .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())

  const demoPast: PlannedAppointment[] = []
  const usedDays = new Set<string>()
  for (const candidate of demoPastCandidates) {
    if (demoPast.length >= 3) break
    if (usedDays.has(candidate.localDate)) continue
    usedDays.add(candidate.localDate)
    candidate.customerId = demoCustomer.id
    candidate.customerName = demoCustomer.name
    candidate.customerPhone = demoCustomer.phone
    candidate.kind = 'booking'
    demoPast.push(candidate)
  }

  /* ── 6. Serials — from 1, per salon, per local date, in the order the
         customers actually arrived. `unique(salonId, localDate, serial)`
         is the backstop. */
  const byDay = new Map<string, PlannedAppointment[]>()
  for (const appointment of planned) {
    const key = `${appointment.salonId}|${appointment.localDate}`
    const list = byDay.get(key)
    if (list) list.push(appointment)
    else byDay.set(key, [appointment])
  }

  const appointmentRows: (typeof appointments.$inferInsert)[] = []
  const itemRows: (typeof appointmentItems.$inferInsert)[] = []

  for (const list of byDay.values()) {
    list.sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime())
    list.forEach((appointment, index) => {
      appointmentRows.push({
        id: appointment.id,
        salonId: appointment.salonId,
        staffId: appointment.staffId,
        customerId: appointment.customerId,
        customerName: appointment.customerName,
        customerPhone: appointment.customerPhone,
        kind: appointment.kind,
        status: appointment.status,
        startsAt: appointment.startsAt,
        endsAt: appointment.endsAt,
        localDate: appointment.localDate,
        serial: index + 1,
        totalMinor: appointment.totalMinor,
        notes: appointment.notes,
        startedAt: appointment.startedAt,
        completedAt: appointment.completedAt,
        cancelReason: appointment.cancelReason,
        createdAt: addMinutes(appointment.startsAt, -randInt(30, 600)),
        updatedAt: appointment.completedAt ?? appointment.startsAt,
      })
      for (const item of appointment.items) {
        itemRows.push({ id: randomUUID(), appointmentId: appointment.id, ...item })
      }
    })
  }

  await insertInChunks((chunk) => db.insert(appointments).values(chunk), appointmentRows)
  await insertInChunks((chunk) => db.insert(appointmentItems).values(chunk), itemRows)

  /* ── 7. Reviews. Attached to finished visits only, one per visit, skewed
         positive the way real ones are. The demo customer's newest visit is
         deliberately left unreviewed so the review prompt has a job. */
  const reviewRows: (typeof reviews.$inferInsert)[] = []
  const newestDemoVisit = demoPast[0]

  for (const salon of activeSalons) {
    // Only account-backed visits. A walk-in the owner typed in by hand has
    // nobody behind it who could log in and write a review, so seeding one
    // would be inventing a customer.
    const finished = planned
      .filter(
        (a) =>
          a.salonId === salon.id &&
          a.status === 'completed' &&
          a.customerId !== null &&
          a !== newestDemoVisit,
      )
      .sort((a, b) => b.startsAt.getTime() - a.startsAt.getTime())

    const target = Math.min(finished.length, randInt(3, 8))
    for (let i = 0; i < target; i += 1) {
      const visit = finished[i]
      const rating = chance(0.55) ? 5 : chance(0.7) ? 4 : 3
      const comment =
        rating >= 4
          ? chance(0.8)
            ? pick(REVIEW_COMMENTS_GOOD)
            : null
          : pick(REVIEW_COMMENTS_MIXED)
      reviewRows.push({
        id: randomUUID(),
        salonId: salon.id,
        appointmentId: visit.id,
        customerId: visit.customerId,
        customerName: visit.customerName,
        rating,
        comment,
        createdAt: addMinutes(visit.completedAt ?? visit.endsAt, randInt(30, 600)),
      })
    }
  }

  // The demo customer's two older visits carry a review; the newest does not.
  for (const visit of demoPast.slice(1)) {
    if (reviewRows.some((r) => r.appointmentId === visit.id)) continue
    reviewRows.push({
      id: randomUUID(),
      salonId: visit.salonId,
      appointmentId: visit.id,
      customerId: demoCustomer.id,
      customerName: demoCustomer.name,
      rating: 5,
      comment: pick(REVIEW_COMMENTS_GOOD),
      createdAt: addMinutes(visit.completedAt ?? visit.endsAt, randInt(60, 400)),
    })
  }

  await insertInChunks((chunk) => db.insert(reviews).values(chunk), reviewRows)

  /* ── 8. Notifications for the demo customer ───────────────────────── */
  const notificationRows: (typeof notifications.$inferInsert)[] = []

  if (demoBooking) {
    notificationRows.push({
      id: randomUUID(),
      userId: demoCustomer.id,
      type: 'booking_confirmed',
      title: 'Booking confirmed',
      body: `${demoSalon.spec.name} confirmed your booking.`,
      data: { salonSlug: demoSalon.slug, appointmentId: demoBooking.id },
      readAt: null,
      createdAt: addMinutes(demoBooking.startsAt, -120),
    })
  }

  if (newestDemoVisit) {
    const salonOfVisit = seeded.find((s) => s.id === newestDemoVisit.salonId)
    notificationRows.push({
      id: randomUUID(),
      userId: demoCustomer.id,
      type: 'review_prompt',
      title: 'How was your visit?',
      body: `Leave a review for ${salonOfVisit?.spec.name ?? 'the salon'}.`,
      data: { appointmentId: newestDemoVisit.id },
      readAt: null,
      createdAt: addMinutes(newestDemoVisit.completedAt ?? newestDemoVisit.endsAt, 30),
    })
  }

  for (const visit of demoPast.slice(1)) {
    const salonOfVisit = seeded.find((s) => s.id === visit.salonId)
    notificationRows.push({
      id: randomUUID(),
      userId: demoCustomer.id,
      type: 'booking_confirmed',
      title: 'Booking confirmed',
      body: `${salonOfVisit?.spec.name ?? 'The salon'} confirmed your booking.`,
      data: { appointmentId: visit.id },
      readAt: addMinutes(visit.startsAt, -60),
      createdAt: addMinutes(visit.startsAt, -180),
    })
  }

  if (notificationRows.length > 0) await db.insert(notifications).values(notificationRows)

  /* ── 9. Summary ───────────────────────────────────────────────────── */
  const counts = await tableCounts()
  const line = (label: string, value: string | number) =>
    console.log(`  ${label.padEnd(20)}${value}`)

  console.log('\n─────────────────────────────────────────────')
  console.log('Seed complete')
  console.log('─────────────────────────────────────────────')
  for (const [table, n] of counts) line(table, n)

  console.log('\n  Demo logins (password: demo1234)')
  line('  owner', 'owner@demo.test')
  line('  customer', 'customer@demo.test')
  line('  admin', 'admin@demo.test')

  console.log('\n  First salon')
  line('  name', demoSalon.spec.name)
  line('  url', `/salon/${demoSalon.slug}`)

  console.log('\n  Live state at seed time')
  line('  now (Dhaka)', `${todayLocal} ${new Intl.DateTimeFormat('en-GB', { timeZone: DEFAULT_TIMEZONE, timeStyle: 'short' }).format(now)}`)
  line('  in progress', inProgressCount)
  line('  upcoming today', upcomingToday)

  if (notes.length > 0) {
    console.log('\n  Notes')
    for (const note of notes) console.log(`  · ${note}`)
  }
  console.log('')
}

/* ═══════════════════════════════════════════════════════════════════════
   Plumbing
   ═══════════════════════════════════════════════════════════════════════ */

/** Postgres caps bind parameters per statement; chunking keeps well under it. */
async function insertInChunks<R>(
  write: (chunk: R[]) => Promise<unknown>,
  rows: R[],
  size = 150,
): Promise<void> {
  for (let i = 0; i < rows.length; i += size) {
    const chunk = rows.slice(i, i + size)
    if (chunk.length === 0) continue
    await write(chunk)
  }
}

async function tableCounts(): Promise<[string, number][]> {
  const n = async (table: PgTable): Promise<number> => {
    const [row] = await db.select({ n: count() }).from(table)
    return row?.n ?? 0
  }
  return [
    ['user', await n(user)],
    ['account', await n(account)],
    ['salons', await n(salons)],
    ['salon_hours', await n(salonHours)],
    ['services', await n(services)],
    ['staff', await n(staff)],
    ['blocks', await n(blocks)],
    ['appointments', await n(appointments)],
    ['appointment_items', await n(appointmentItems)],
    ['reviews', await n(reviews)],
    ['notifications', await n(notifications)],
  ]
}

seed()
  .then(async () => {
    await closeDb()
    process.exit(0)
  })
  .catch(async (error) => {
    console.error('\nSeed failed:', error)
    await closeDb().catch(() => {})
    process.exit(1)
  })
