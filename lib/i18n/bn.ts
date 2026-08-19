import type { MessageKey } from './en'

/**
 * Bangla now covers every key in `en.ts` — customer, owner, admin and marketing
 * alike. Bangladesh is the whole market, so an English-only owner dashboard was
 * a gap, not a decision: the person tapping `শুরু` and `শেষ` is a Dhaka shop
 * owner, not an English-first operator.
 *
 * The dictionary stays `Partial<...>` and `index.ts` keeps its `bn[key] ?? en[key]`
 * fallback for one reason: a key added to `en.ts` before its Bangla lands must
 * render in English, never as a raw `some.key` in front of a customer. That is a
 * safety net, not a policy — a new key should be translated in the same commit.
 *
 * Register: the Bangla a Dhaka salon customer actually speaks. Loanwords people
 * genuinely use stay as loanwords in Bangla script — সিরিয়াল, বুক, ক্যান্সেল,
 * চেয়ার, সেটিংস — instead of Sanskritised coinages nobody says out loud.
 * Owner action verbs stay one word (শুরু, শেষ, নিন) because they sit on 64px
 * buttons read from across the shop.
 *
 * Digits: customer screens render numerals through `toBnDigits`, so numbers
 * written into customer strings are Bangla (৫, ৬০, ৩). Owner and admin screens
 * pin `OWNER_DIGITS = 'en'`, so numbers written into those strings stay Latin
 * (5, 480, 10:15) and match the inputs and clocks beside them.
 */
export const bn: Partial<Record<MessageKey, string>> = {
  // ── app shell ────────────────────────────────────────────────
  /** Product name. Never translated, never transliterated. */
  'app.name': 'NextChair',
  'app.description': 'আপনার কাছের কোন সেলুনে এখন চেয়ার ফাঁকা, দেখে নিন।',

  // ── marketing ────────────────────────────────────────────────
  'marketing.tagline': 'আপনার পালা, অপেক্ষা ছাড়াই',
  'marketing.lede': 'কাছের কোন সেলুনে এখন চেয়ার ফাঁকা — আর কতক্ষণে কাজ শেষ হবে, দেখে নিন।',
  'marketing.ctaCustomer': 'কাছের চেয়ার খুঁজুন',
  'marketing.ctaOwner': 'আমার সেলুন যোগ করুন',
  'marketing.how': 'কীভাবে কাজ করে',
  'marketing.step1Title': 'অপেক্ষা দেখুন',
  'marketing.step1Body': 'কাছের সেলুনগুলো সাজানো থাকে — কোথায় সবচেয়ে তাড়াতাড়ি কাজ শেষ হবে সেই অনুযায়ী।',
  'marketing.step2Title': 'সিরিয়াল নিন',
  'marketing.step2Body': 'সময় বুক করুন বা লাইনে দাঁড়ান। আপনি একটি সিরিয়াল নম্বর পাবেন।',
  'marketing.step3Title': 'সময়মতো যান',
  'marketing.step3Body': 'দোকান কাজ করার সাথে সাথে আপনার নম্বর আপডেট হয়। দোকানে পেমেন্ট।',
  'marketing.forOwners': 'সেলুন মালিকদের জন্য',
  'marketing.forOwnersBody':
    'দুটি বাটন: শুরু আর শেষ। সারাদিনের কাজ এটুকুই। অপেক্ষার সময় নিজে থেকেই ঠিক থাকে, আর কাস্টমাররা ফোন করে জিজ্ঞেস করা বন্ধ করে দেয়।',
  'marketing.honest': 'দোকানে নগদ পেমেন্ট। অনলাইন পেমেন্ট নেই, কমিশন নেই।',

  // ── generic actions ──────────────────────────────────────────
  'action.save': 'সেভ করুন',
  'action.saved': 'সেভ হয়েছে',
  'action.cancel': 'বাতিল',
  'action.back': 'পেছনে',
  'action.continue': 'এগিয়ে যান',
  'action.retry': 'আবার চেষ্টা করুন',
  'action.close': 'বন্ধ করুন',
  'action.add': 'যোগ করুন',
  'action.remove': 'সরান',
  /** Toast action: puts back what the last tap took away. */
  'action.undo': 'ফিরিয়ে আনুন',
  'action.change': 'বদলান',
  'action.confirm': 'নিশ্চিত করুন',
  'action.next': 'পরের ধাপ',
  'action.done': 'হয়ে গেছে',
  'action.edit': 'এডিট',
  'action.logout': 'লগ আউট',

  // ── status badges (§2 table) ─────────────────────────────────
  'status.free': 'এখনই ফাঁকা',
  'status.wait': '~{n} মিনিট',
  'status.closed': 'বন্ধ',
  'status.closedNow': 'এখন বন্ধ',
  'status.stale': '{n} আগে দেখা',
  'status.staleShort': 'লাইভ নয়',
  'status.open': 'খোলা',
  'status.openTill': '{time} পর্যন্ত খোলা',
  'status.opensAt': '{time} খুলবে',
  'status.chairsOpen': '{m}টির মধ্যে {n}টি চেয়ার ফাঁকা',
  'status.waiting': '{n} জন অপেক্ষায়',
  'status.noneWaiting': 'কেউ অপেক্ষায় নেই',
  'status.minUnit': 'মিনিট',

  // ── ticket (printed voice) ───────────────────────────────────
  'ticket.serial': 'আপনার সিরিয়াল',
  'ticket.nowServing': 'এখন চলছে',
  'ticket.yourTurn': 'আপনার পালা',
  'ticket.payAtShop': 'দোকানে পেমেন্ট',
  'ticket.awayMin': 'আনুমানিক {n} মিনিট বাকি',
  'ticket.nextUp': 'আপনিই পরের জন',
  'ticket.chair': 'চেয়ার {n}',
  'ticket.notStarted': 'এখনো শুরু হয়নি',
  'ticket.walkin': 'সরাসরি',
  'ticket.booking': 'বুকিং',
  'ticket.getDirections': 'পথ দেখুন',
  'ticket.callShop': 'দোকানে ফোন',
  'ticket.cancelBooking': 'বুকিং বাতিল',
  'ticket.cancelTitle': 'বুকিং বাতিল করবেন?',
  'ticket.cancelBody': 'আপনার সিরিয়াল ছেড়ে দেওয়া হবে এবং সময়টি অন্য কেউ নিতে পারবে।',
  'ticket.cancelKeep': 'থাক',
  'ticket.cancelConfirm': 'বুকিং বাতিল করুন',
  'ticket.cancelled': 'বুকিং বাতিল হয়েছে',
  'ticket.cancelTooLate':
    'শুরুর ৬০ মিনিট আগে পর্যন্ত বুকিং বাতিল করা যায়। এখন দোকানে ফোন করুন।',
  'ticket.completed': 'শেষ হয়েছে',
  'ticket.noShow': 'আসেননি হিসেবে রাখা হয়েছে',
  'ticket.rejected': 'সেলুন এই বুকিংটি নিতে পারেনি',
  'ticket.pending': 'সেলুন কনফার্ম করার অপেক্ষায়',
  'ticket.inProgress': 'এখন চেয়ারে আছেন',

  // ── customer home / wait board (§5.1) ────────────────────────
  'home.title': 'কাছের ফাঁকা চেয়ার',
  'home.near': '{area} এর কাছে',
  'home.radius': '{n} কিমি',
  'home.sortSoonest': 'দ্রুততম',
  'home.sortNearest': 'নিকটতম',
  'home.sortCheapest': 'সস্তা',
  'home.map': 'ম্যাপ',
  'home.list': 'তালিকা',
  'home.closedGroup': 'এখন বন্ধ ({n})',
  'home.bookNow': 'বুক করুন',
  'home.joinQueue': 'সিরিয়াল নিন',
  'home.details': 'বিস্তারিত',
  'home.fromPrice': 'চুল কাটা {price}',
  'home.noPrice': 'দাম দোকানে',
  'home.empty': '{n} কিমির মধ্যে কোনো সেলুন নেই।',
  'home.emptyAction': 'আরও দূর পর্যন্ত খুঁজুন',
  'home.error': 'সেলুন লোড করা গেল না। ইন্টারনেট দেখুন।',
  'home.offline': 'আপনি অফলাইনে আছেন। সর্বশেষ তালিকা দেখানো হচ্ছে।',
  'home.updated': '{n} আগে আপডেট',
  'home.justNow': 'এইমাত্র',
  'home.mapLoading': 'ম্যাপ লোড হচ্ছে…',
  'home.nearYou': 'আপনার কাছে',

  // ── location gate ────────────────────────────────────────────
  'loc.title': 'আপনি এখন কোথায়?',
  'loc.why': 'কোথায় সবচেয়ে তাড়াতাড়ি কাজ শেষ হবে তা সাজাতে আমরা আপনার লোকেশন ব্যবহার করি।',
  'loc.allow': 'আমার লোকেশন ব্যবহার করুন',
  'loc.pickArea': 'এর বদলে এলাকা বাছুন',
  'loc.denied': 'লোকেশন বন্ধ আছে। এলাকা বেছে নিন।',
  'loc.unavailable': 'আপনার ফোন লোকেশন পায়নি। এলাকা বেছে নিন।',
  'loc.areaTitle': 'আপনার এলাকা বাছুন',
  'loc.locating': 'খুঁজছি…',

  // ── salon page (§5.2) ────────────────────────────────────────
  'salon.services': 'সেবা',
  'salon.contact': 'যোগাযোগ',
  'salon.hours': 'সময়',
  'salon.map': 'ম্যাপ',
  'salon.reviews': 'রিভিউ',
  'salon.about': 'পরিচিতি',
  'salon.noServices': 'এই সেলুন এখনো কোনো সেবা যোগ করেনি।',
  'salon.noReviews': 'এখনো কোনো রিভিউ নেই।',
  'salon.reviewCount': '{n}টি রিভিউ',
  'salon.ratingNone': 'এখনো রেটিং নেই',
  'salon.selected': '{n}টি সেবা · {min} মিনিট · {price}',
  'salon.selectedPlural': '{n}টি সেবা · {min} মিনিট · {price}',
  'salon.notFound': 'এই সেলুন আর তালিকায় নেই।',
  'salon.notFoundAction': 'কাছের সেলুন দেখুন',
  'salon.closedToday': 'আজ বন্ধ',
  'salon.acceptsWalkins': 'সরাসরি এলেও হবে',
  'salon.noWalkins': 'শুধু বুকিং',
  'salon.callToBook': 'ফোন করে বুক করুন',
  'salon.directions': 'পথ দেখুন',
  'salon.durationMin': '{n} মিনিট',

  // ── booking flow (§5.3) ──────────────────────────────────────
  'book.title': 'চেয়ার বুক করুন',
  'book.step': 'ধাপ {n} / ৩',
  'book.step1': 'সেবা বাছুন',
  'book.step2': 'সময় বাছুন',
  'book.step3': 'নিশ্চিত করুন',
  'book.today': 'আজ',
  'book.morning': 'সকাল',
  'book.afternoon': 'দুপুর',
  'book.evening': 'সন্ধ্যা',
  'book.noSlots': 'এই দিনে আর কোনো সময় খালি নেই।',
  'book.noSlotsMorning': 'আজ সকালে আর কোনো সময় খালি নেই।',
  'book.seeTomorrow': 'আগামীকাল দেখুন',
  'book.joinWalkin': 'লাইনে দাঁড়ান',
  'book.slotsError': 'সময় লোড করা গেল না। আবার চেষ্টা করুন।',
  'book.total': 'মোট',
  'book.payAtShop': 'দোকানে নগদ পেমেন্ট।',
  'book.notes': 'সেলুনকে কিছু জানাতে চান? (ঐচ্ছিক)',
  'book.notesPlaceholder': 'দাড়ি ছোট করে ছাঁটবেন, জেল দেবেন না',
  'book.confirmCta': 'বুকিং নিশ্চিত করুন',
  'book.booked': 'বুক হয়েছে',
  'book.bookedBody': 'আপনার সিরিয়াল {serial}।',
  'book.slotTaken': 'সময়টি এইমাত্র কেউ নিয়ে নিয়েছে। বাকিগুলো দেখুন।',
  'book.needService': 'আগে অন্তত একটি সেবা বাছুন।',
  'book.needSlot': 'আগে একটি সময় বাছুন।',
  'book.tooSoon': 'সময়টি খুব কাছে। এই সেলুনে অন্তত {n} মিনিট আগে বুক করতে হয়।',
  'book.closed': 'ওই সময়ে সেলুন বন্ধ থাকে।',
  'book.notActive': 'এই সেলুন এখন বুকিং নিচ্ছে না।',
  'book.rateLimited': 'একটু আগেই আপনি কয়েকটি বুকিং করেছেন। এক মিনিট পরে আবার চেষ্টা করুন।',
  'book.loginFirst': 'বুক করতে লগ ইন করুন',
  'book.loginFirstBody': 'অ্যাকাউন্ট লাগবে, যাতে দরকারে সেলুন আপনাকে ফোন করতে পারে।',

  // ── my bookings ──────────────────────────────────────────────
  'bookings.title': 'আমার বুকিং',
  'bookings.upcoming': 'আসন্ন',
  'bookings.past': 'আগের',
  'bookings.empty': 'এখনো কোনো বুকিং নেই।',
  'bookings.emptyAction': 'কাছের সেলুন খুঁজুন',
  'bookings.emptyPast': 'এখনো কিছু শেষ হয়নি।',
  'bookings.viewTicket': 'সিরিয়াল দেখুন',

  // ── reviews ──────────────────────────────────────────────────
  'review.title': 'কেমন হলো?',
  'review.body': 'প্রতি ভিজিটে একটি রিভিউ। এটি সেলুনের পাতায় দেখা যাবে।',
  'review.rating': 'রেটিং',
  'review.comment': 'মন্তব্য (ঐচ্ছিক)',
  'review.commentPlaceholder': 'তাড়াতাড়ি, পরিষ্কার, কাটাও ভালো',
  'review.submit': 'রিভিউ দিন',
  'review.posted': 'রিভিউ জমা হয়েছে',
  'review.already': 'আপনি এই ভিজিটের রিভিউ আগেই দিয়েছেন।',
  'review.notYours': 'শুধু নিজের শেষ হওয়া ভিজিটের রিভিউ দিতে পারবেন।',
  'review.stars': '৫-এর মধ্যে {n}',
  'review.needRating': 'আগে রেটিং বেছে নিন।',
  'review.notNow': 'এখন নয়',

  // ── notifications ────────────────────────────────────────────
  'notif.title': 'নোটিফিকেশন',
  'notif.empty': 'এখনো কিছু নেই।',
  'notif.markAllRead': 'সব পড়া হিসেবে চিহ্নিত করুন',
  'notif.bookingConfirmed': 'বুকিং কনফার্ম হয়েছে',
  'notif.bookingConfirmedBody': '{salon} আপনার বুকিং কনফার্ম করেছে। সিরিয়াল {serial}।',
  'notif.bookingCancelled': 'বুকিং বাতিল হয়েছে',
  'notif.bookingCancelledBody': '{salon} আপনার বুকিং বাতিল করেছে।',
  'notif.yourTurn': 'আপনার পালা',
  'notif.yourTurnBody': '{salon} সিরিয়াল {serial} ডাকছে। ভেতরে যান।',
  'notif.reviewPrompt': 'ভিজিট কেমন হলো?',
  'notif.reviewPromptBody': '{salon} সম্পর্কে একটি রিভিউ দিন।',

  // ── auth ─────────────────────────────────────────────────────
  'auth.login': 'লগ ইন',
  'auth.signup': 'সাইন আপ',
  'auth.signupOwner': 'আপনার সেলুন যোগ করুন',
  'auth.email': 'ইমেইল',
  'auth.password': 'পাসওয়ার্ড',
  'auth.name': 'আপনার নাম',
  'auth.phone': 'ফোন',
  'auth.phoneHint': 'কিছু বদলালে সেলুন এই নম্বরে ফোন করবে।',
  'auth.passwordHint': 'কমপক্ষে ৮টি অক্ষর।',
  'auth.haveAccount': 'অ্যাকাউন্ট আছে?',
  'auth.noAccount': 'অ্যাকাউন্ট নেই?',
  'auth.asOwner': 'আমার একটি সেলুন আছে',
  'auth.asCustomer': 'আমি চেয়ার খুঁজছি',
  'auth.invalid': 'ইমেইল আর পাসওয়ার্ড মিলছে না।',
  'auth.emailTaken': 'এই ইমেইলে অ্যাকাউন্ট আছে। লগ ইন করুন।',
  'auth.weakPassword': 'কমপক্ষে ৮টি অক্ষর দিন।',
  /** The example number stays in Latin digits — it is what gets typed in. */
  'auth.badPhone': 'বাংলাদেশি মোবাইল নম্বর দিন, যেমন 01712345678।',
  'auth.required': 'এটি পূরণ করুন।',
  'auth.badEmail': 'সঠিক ইমেইল ঠিকানা দিন।',
  'auth.badOrigin': 'লগ ইন করতে http://localhost:3000 ঠিকানায় অ্যাপটি খুলুন।',
  'auth.failed': 'লগ ইন করা গেল না। আবার চেষ্টা করুন।',
  'auth.loggedOut': 'লগ আউট হয়েছে',

  // ── profile ──────────────────────────────────────────────────
  'profile.title': 'প্রোফাইল',
  'profile.account': 'অ্যাকাউন্ট',
  'profile.language': 'ভাষা',
  /** Language names print in their own language, both ways. */
  'profile.english': 'English',
  'profile.bangla': 'বাংলা',
  // Deliberately NOT translated: each label is already written in its own
  // target language, which is the point of a language switcher.
  'lang.switchToBn': 'বাংলায় দেখুন',
  'lang.switchToEn': 'Switch to English',
  'profile.role': 'অ্যাকাউন্টের ধরন',
  'profile.roleCustomer': 'কাস্টমার',
  'profile.roleOwner': 'সেলুন মালিক',
  'profile.roleAdmin': 'অ্যাডমিন',
  'profile.myDashboard': 'আমার সেলুন ড্যাশবোর্ড',
  'profile.adminPanel': 'অ্যাডমিন প্যানেল',

  // ── owner: shell ─────────────────────────────────────────────
  'owner.today': 'আজ',
  'owner.calendar': 'ক্যালেন্ডার',
  'owner.services': 'সেবা',
  'owner.staff': 'চেয়ার',
  'owner.hours': 'সময়',
  'owner.settings': 'সেটিংস',
  'owner.dashboard': 'ড্যাশবোর্ড',
  'owner.openSwitch': 'খোলা',
  'owner.closedSwitch': 'বন্ধ',
  'owner.openedToast': 'সেলুন খোলা',
  'owner.closedToast': 'সেলুন বন্ধ',
  'owner.switchFailed': 'বদলানো গেল না। ইন্টারনেট দেখুন।',
  'owner.noSalon': 'আপনি এখনো সেলুন সেট আপ করেননি।',
  'owner.createSalon': 'আমার সেলুন সেট আপ করুন',

  // ── owner: today board (§5.5) ────────────────────────────────
  // One word each: these sit on 64px buttons read from three metres away.
  'owner.start': 'শুরু',
  'owner.done': 'শেষ',
  'owner.noShow': 'আসেনি',
  'owner.addWalkin': 'নতুন কাস্টমার',
  'owner.chairLabel': 'চেয়ার {n} — {name}',
  'owner.chairIdle': '{n} মিনিট ফাঁকা',
  'owner.chairIdleLong': 'ফাঁকা',
  'owner.chairNext': 'পরে: {serial} {name} · {time}',
  'owner.chairFree': 'ফাঁকা — কারও বুকিং নেই',
  'owner.startedAgo': 'শুরু {time} · {n} মিনিট চলছে',
  'owner.waitingHead': 'অপেক্ষায় ({n})',
  'owner.waitingEmpty': 'কেউ অপেক্ষায় নেই।',
  'owner.dayTotals': '{done} জন শেষ · {money}',
  'owner.started': 'শুরু হয়েছে',
  'owner.completed': 'শেষ হয়েছে',
  'owner.markedNoShow': 'আসেনি হিসেবে রাখা হলো',
  'owner.walkinAdded': 'কাস্টমার যোগ হয়েছে — সিরিয়াল {serial}',
  'owner.walkinName': 'কাস্টমারের নাম',
  'owner.walkinNamePlaceholder': 'করিম',
  'owner.walkinPhone': 'ফোন (ঐচ্ছিক)',
  'owner.walkinPickService': 'সেবা বাছুন',
  'owner.walkinNoServices': 'আগে একটি সেবা যোগ করুন, তারপর নতুন কাস্টমার তুলতে পারবেন।',
  'owner.walkinsOff': 'সেটিংসে সরাসরি কাস্টমার নেওয়া বন্ধ আছে।',
  'owner.noChairs': 'এখনো কোনো চেয়ার নেই।',
  'owner.noChairsAction': 'চেয়ার যোগ করুন',
  'owner.actionFailed': 'কাজটি হয়নি। আবার চেষ্টা করুন।',
  'owner.illegalTransition': 'এই বুকিং আগেই পরের ধাপে চলে গেছে। বোর্ড রিফ্রেশ করুন।',
  'owner.accept': 'নিন',
  'owner.reject': 'ফেরান',
  'owner.pendingHead': 'আপনার অনুমতির অপেক্ষায় ({n})',
  'owner.accepted': 'নেওয়া হয়েছে',
  'owner.rejected': 'ফেরানো হয়েছে',
  'owner.cancelAppt': 'এই বুকিং বাতিল করুন',
  'owner.outsideHours': 'আপনি খোলা আছেন, কিন্তু আজকের সময় শেষ হয়ে গেছে।',
  'owner.closedBoard': 'আপনার সেলুন বন্ধ করা আছে। কাস্টমাররা আপনাকে দেখতে পাচ্ছে না।',
  'owner.closedBoardAction': 'সেলুন খুলুন',

  // ── owner: calendar ──────────────────────────────────────────
  'owner.calendarTitle': 'দিনের হিসাব',
  'owner.calendarEmpty': 'এই দিনে কোনো বুকিং নেই।',
  'owner.prevDay': 'আগের দিন',
  'owner.nextDay': 'পরের দিন',
  'owner.todayChip': 'আজ',

  // ── owner: onboarding ────────────────────────────────────────
  'onb.title': 'আপনার সেলুন সেট আপ করুন',
  'onb.step1': 'আপনার সেলুন',
  'onb.step2': 'কোথায় আছে',
  'onb.name': 'সেলুনের নাম',
  'onb.namePlaceholder': 'সুখী হেয়ার স্টুডিও',
  'onb.phone': 'দোকানের ফোন',
  'onb.area': 'এলাকা',
  'onb.areaHint': 'কাস্টমাররা যে নামে চেনে — বসুন্ধরা সি-ব্লক, ধানমন্ডি 27।',
  'onb.city': 'শহর',
  'onb.address': 'ঠিকানা',
  'onb.about': 'সেলুন সম্পর্কে (ঐচ্ছিক)',
  'onb.pinTitle': 'ম্যাপে দোকানের পিন বসান',
  'onb.pinHint': 'মার্কারটি টেনে দোকানের দরজায় বসান। "400 মিটার দূরে" এখান থেকেই মাপা হয়।',
  'onb.useMyLocation': 'আমার লোকেশন ব্যবহার করুন',
  'onb.mapLoading': 'ম্যাপ লোড হচ্ছে…',
  'onb.latitude': 'অক্ষাংশ',
  'onb.longitude': 'দ্রাঘিমাংশ',
  'onb.created': 'সেলুন তৈরি হয়েছে',
  'onb.finish': 'সেলুন তৈরি করুন',
  'onb.slugTaken': 'প্রায় একই নামের একটি সেলুন আছে। নামের সাথে এলাকার নাম যোগ করুন।',

  // ── owner: publish checklist ─────────────────────────────────
  // Moderation is যাচাই, never রিভিউ — রিভিউ is what a customer leaves.
  'pub.title': 'কাস্টমাররা দেখার আগে',
  'pub.service': 'অন্তত একটি সেবা যোগ করুন',
  'pub.staff': 'অন্তত একটি চেয়ার যোগ করুন',
  'pub.hours': 'খোলার সময় ঠিক করুন',
  'pub.pin': 'ম্যাপে পিন বসান',
  'pub.ready': 'সব ঠিক আছে। যাচাইয়ের জন্য পাঠান।',
  'pub.submit': 'যাচাইয়ের জন্য পাঠান',
  'pub.submitted': 'যাচাইয়ের জন্য পাঠানো হয়েছে',
  'pub.pending': 'যাচাইয়ের অপেক্ষায়। নতুন সেলুন লাইভ হওয়ার আগে আমরা দেখে নিই।',
  'pub.active': 'লাইভ — কাস্টমাররা আপনাকে খুঁজে পাবে।',
  'pub.suspended': 'বন্ধ রাখা হয়েছে। সাপোর্টে যোগাযোগ করুন।',
  'pub.draft': 'ড্রাফট — কাস্টমাররা এখনো দেখতে পাচ্ছে না।',
  'pub.incomplete': 'আগে উপরের তালিকাটি শেষ করুন।',

  // ── owner: services (§5.6) ───────────────────────────────────
  'svc.title': 'সেবা',
  'svc.add': 'সেবা যোগ করুন',
  'svc.name': 'সেবার নাম',
  'svc.namePlaceholder': 'চুল কাটা',
  'svc.nameBn': 'বাংলা নাম (ঐচ্ছিক)',
  'svc.duration': 'মিনিট',
  'svc.price': 'দাম',
  'svc.category': 'ধরন',
  'svc.catHair': 'চুল',
  'svc.catBeard': 'দাড়ি',
  'svc.catFacial': 'ফেসিয়াল',
  'svc.catColor': 'কালার',
  'svc.catSpa': 'স্পা',
  'svc.catOther': 'অন্যান্য',
  'svc.hide': 'লুকান',
  'svc.hidden': 'লুকানো সেবা ({n})',
  'svc.hiddenNote': 'কাস্টমাররা আর দেখবে না। আগের বুকিংয়ের হিসাব ঠিক থাকবে।',
  'svc.restore': 'আবার দেখান',
  'svc.empty': 'এখনো কোনো সেবা নেই। বুক করতে অন্তত একটি লাগবে।',
  'svc.added': 'সেবা যোগ হয়েছে',
  'svc.updated': 'সেবা আপডেট হয়েছে',
  'svc.hiddenToast': 'সেবা লুকানো হয়েছে',
  'svc.restoredToast': 'সেবা আবার দেখা যাচ্ছে',
  'svc.nameRequired': 'সেবার একটি নাম দিন।',
  'svc.durationRange': '5 থেকে 480 মিনিটের মধ্যে।',
  'svc.priceRange': '৳0 থেকে ৳50,000 এর মধ্যে।',

  // ── owner: staff ─────────────────────────────────────────────
  'staff.title': 'চেয়ার',
  'staff.body': 'একটি চেয়ার মানে একজন, যিনি একই সময়ে একজন কাস্টমারকে সামলাতে পারেন।',
  'staff.add': 'চেয়ার যোগ করুন',
  'staff.name': 'চেয়ারের নাম',
  'staff.namePlaceholder': 'রাকিব',
  'staff.empty': 'এখনো কোনো চেয়ার নেই। একটি যোগ করুন, তবেই কাস্টমাররা বুক করতে পারবে।',
  'staff.hidden': 'সরানো চেয়ার ({n})',
  'staff.added': 'চেয়ার যোগ হয়েছে',
  'staff.updated': 'চেয়ার আপডেট হয়েছে',
  'staff.removed': 'চেয়ার সরানো হয়েছে',
  'staff.restored': 'চেয়ার ফিরে এসেছে',
  'staff.remove': 'সরান',
  'staff.restore': 'ফিরিয়ে আনুন',
  'staff.hasWork': 'ওই চেয়ারে আজ এখনো বুকিং আছে। আগে সেগুলো শেষ করুন বা সরান।',

  // ── owner: hours ─────────────────────────────────────────────
  'hours.title': 'খোলার সময়',
  'hours.opens': 'খোলে',
  'hours.closes': 'বন্ধ হয়',
  'hours.closed': 'বন্ধ',
  'hours.copyToAll': 'সব দিনে বসান',
  'hours.copied': 'সব দিনে বসানো হয়েছে',
  'hours.saved': 'সময় সেভ হয়েছে',
  'hours.invalid': 'বন্ধের সময় খোলার সময়ের পরে হতে হবে।',
  'hours.mon': 'সোমবার',
  'hours.tue': 'মঙ্গলবার',
  'hours.wed': 'বুধবার',
  'hours.thu': 'বৃহস্পতিবার',
  'hours.fri': 'শুক্রবার',
  'hours.sat': 'শনিবার',
  'hours.sun': 'রবিবার',
  'hours.monShort': 'সোম',
  'hours.tueShort': 'মঙ্গল',
  'hours.wedShort': 'বুধ',
  'hours.thuShort': 'বৃহঃ',
  'hours.friShort': 'শুক্র',
  'hours.satShort': 'শনি',
  'hours.sunShort': 'রবি',

  // ── owner: settings ──────────────────────────────────────────
  'set.title': 'সেটিংস',
  'set.autoConfirm': 'বুকিং নিজে থেকেই কনফার্ম হোক',
  'set.autoConfirmHint': 'বন্ধ রাখলে প্রতিটি বুকিং আপনাকে নিজে নিতে হবে।',
  'set.acceptsWalkins': 'সরাসরি কাস্টমার নিন',
  'set.acceptsWalkinsHint': 'কাস্টমাররা সময় বুক না করেই লাইনে দাঁড়াতে পারবে।',
  'set.slotStep': 'বুকিংয়ের সময় প্রতি',
  'set.slotStepHint': 'এই হিসাবে সময় দেখানো হবে — 15 মানে 10:00, 10:15, 10:30।',
  'set.buffer': 'প্রতি কাস্টমারের পরে বিরতি',
  'set.bufferHint': 'পরিষ্কার আর গোছানোর সময়। প্রতিটি বুকিংয়ের সাথে যোগ হয়।',
  'set.minLead': 'বুকিংয়ের জন্য কমপক্ষে আগাম সময়',
  'set.minLeadHint': 'এর চেয়ে কাছের কোনো সময় কেউ বুক করতে পারবে না।',
  'set.minutes': 'মিনিট',
  'set.cover': 'কভার ছবি',
  'set.coverHint': 'দোকানের সামনের একটি চওড়া ছবি। আপনার পাতার উপরে দেখানো হয়।',
  'set.coverUrl': 'ছবির লিংক',
  'set.coverHostInvalid': 'এই হোস্টের ছবি চলবে না। Unsplash-এর লিংক দিন।',
  'set.details': 'সেলুনের তথ্য',
  'set.danger': 'কারা দেখবে',
  'set.saved': 'সেটিংস সেভ হয়েছে',

  // ── admin ────────────────────────────────────────────────────
  'admin.title': 'সেলুন',
  'admin.pending': 'যাচাইয়ের অপেক্ষায় ({n})',
  'admin.active': 'লাইভ ({n})',
  'admin.other': 'ড্রাফট ও বন্ধ ({n})',
  'admin.approve': 'অনুমোদন',
  'admin.suspend': 'বন্ধ করুন',
  'admin.restore': 'ফিরিয়ে আনুন',
  'admin.approved': 'সেলুন লাইভ হয়েছে',
  'admin.suspended': 'সেলুন বন্ধ করা হয়েছে',
  'admin.restored': 'সেলুন আবার লাইভ',
  'admin.approveTitle': 'এই সেলুন অনুমোদন করবেন?',
  'admin.approveBody': 'কাস্টমাররা সাথে সাথেই এটি খুঁজে পাবে আর বুক করতে পারবে।',
  'admin.suspendTitle': 'এই সেলুন বন্ধ করবেন?',
  'admin.suspendBody': 'সাথে সাথেই সার্চ থেকে সরে যাবে। চলতি বুকিংগুলো থাকবে।',
  'admin.empty': 'যাচাই করার কিছু নেই।',
  'admin.owner': 'মালিক: {name}',
  'admin.forbidden': 'শুধু অ্যাডমিনদের জন্য।',

  // ── shared errors / empty states (§9) ────────────────────────
  'err.generic': 'কাজটি হয়নি। আবার চেষ্টা করুন।',
  'err.network': 'ইন্টারনেট নেই। সংযোগ দেখে আবার চেষ্টা করুন।',
  'err.notFound': 'খুঁজে পাওয়া যায়নি।',
  'err.forbidden': 'এটি বদলানোর অনুমতি আপনার নেই।',
  'err.unauthorised': 'এগোতে লগ ইন করুন।',
  'err.validation': 'চিহ্নিত ঘরগুলো দেখুন।',
  'err.conflict': 'একটু আগে কেউ এটি বদলেছে। রিফ্রেশ করে আবার চেষ্টা করুন।',
  'err.slotTaken': 'সময়টি এইমাত্র কেউ নিয়ে নিয়েছে।',
  'err.rateLimited': 'অনেকবার চেষ্টা হয়েছে। এক মিনিট পরে দেখুন।',
  'err.serverTitle': 'আমাদের দিকে কিছু একটা ভেঙেছে',
  'err.serverBody': 'আমরা জেনেছি। আবার চেষ্টা করুন, বা বোর্ডে ফিরে যান।',
  'err.notFoundTitle': 'এই পাতাটি নেই',
  'err.notFoundBody': 'লিংকটি পুরনো হতে পারে, বা সেলুনটি সরিয়ে ফেলা হয়েছে।',
  'err.goHome': 'তালিকায় ফিরে যান',

  'empty.loading': 'লোড হচ্ছে',

  // ── time / units ─────────────────────────────────────────────
  'time.minShort': '{n} মি',
  'time.hourShort': '{n} ঘ',
  'time.hourMin': '{h} ঘ {m} মি',
  'time.dayShort': '{n} দি',
  'time.now': 'এখন',
  'time.metres': '{n} মিটার',
  'time.km': '{n} কিমি',

  /* ── owner (agent: owner) ── */

  // owner: board chrome
  'owner.boardServing': 'এখন চলছে',
  'owner.boardDone': 'আজ শেষ',
  'owner.boardTaken': 'আজকের আয়',
  'owner.refresh': 'রিফ্রেশ',

  // owner: services — the Bangla name, gap #3
  'svc.nameBnPlaceholder': 'চুল কাটা',
  'svc.nameBnHint': 'যাঁরা বাংলায় দেখেন তাঁদের এটি দেখানো হবে। খালি রাখলে ইংরেজি নামটিই যাবে।',

  // owner: cover photo
  'set.coverPreview': 'কভারের প্রিভিউ',
  'set.coverRemove': 'ছবি সরান',
  'set.coverEmpty': 'এখনো কভার নেই — আপনার পাতায় সাদামাটা হেডার দেখাবে।',
  'set.coverHosts': 'images.unsplash.com বা Vercel Blob আপলোডের লিংক বসান।',
  'set.coverBadUrl': 'এটি পুরো https:// লিংক নয়।',
  'set.coverBadHost':
    'এই হোস্টের ছবি এখনো দেখানো যায় না। images.unsplash.com বা Vercel Blob-এর লিংক দিন।',
  'set.coverFailed': 'লিংকটি থেকে কোনো ছবি এলো না।',
  'set.coverWide': 'চওড়া ছবি সবচেয়ে ভালো বসে — হেডার 16:9।',

  // owner: breaks and time off — gap #4
  'blk.title': 'বিরতি ও ছুটি',
  'blk.body': 'বন্ধ রাখা সময় বুকিং থেকে সরে যায়। খোলার সময় যেমন আছে তেমনই থাকে।',
  'blk.add': 'বিরতি যোগ করুন',
  'blk.upcoming': 'সামনে যা আছে ({n})',
  'blk.empty': 'সামনে কোনো বিরতি নেই।',
  'blk.date': 'তারিখ',
  'blk.from': 'থেকে',
  'blk.to': 'পর্যন্ত',
  'blk.allDay': 'সারাদিন',
  'blk.chair': 'কার জন্য',
  'blk.allChairs': 'পুরো সেলুন',
  'blk.wholeSalon': 'পুরো সেলুন',
  'blk.reason': 'কারণ',
  'blk.reasonLunch': 'দুপুরের খাবার',
  'blk.reasonBreak': 'বিরতি',
  'blk.reasonLeave': 'ছুটি',
  'blk.reasonMaintenance': 'মেশিন নষ্ট',
  'blk.reasonOther': 'অন্য কিছু',
  'blk.note': 'কী নামে রাখবেন',
  'blk.notePlaceholder': 'জুম্মার নামাজ',
  'blk.added': 'বিরতি যোগ হয়েছে',
  'blk.removed': 'বিরতি সরানো হয়েছে',
  'blk.remove': 'সরান',
  'blk.removeLabel': '{date} তারিখের {reason} সরান',
  'blk.allDayRange': 'সারাদিন',
  'blk.badRange': 'শেষের সময় শুরুর সময় থেকে আলাদা হতে হবে।',
  'blk.badDate': 'আজ বা পরের কোনো তারিখ বাছুন।',
  'blk.badStaff': 'ওই চেয়ার এই সেলুনের নয়।',
  'blk.conflict': 'ওই সময়ে আগে থেকেই {n}টি বুকিং আছে। সেটি সরান বা বাতিল করুন।',
  'blk.conflictPlural': 'ওই সময়ে আগে থেকেই {n}টি বুকিং আছে। সেগুলো সরান বা বাতিল করুন।',

  /* ── customer (agent: customer) ── */

  // tab bar and header — short enough that four tabs fit at 360px
  'nav.nearMe': 'আশেপাশে',
  'nav.bookings': 'বুকিং',
  'nav.alerts': 'খবর',
  'nav.profile': 'প্রোফাইল',
  'nav.unread': 'নোটিফিকেশন, {n}টি পড়া হয়নি',

  // wait board
  'home.openHead': 'এখন খোলা',
  'home.showClosed': 'দেখুন',
  'home.hideClosed': 'লুকান',
  'home.sortLabel': 'বোর্ড সাজান',
  'home.radiusLabel': 'কত দূর পর্যন্ত খুঁজব',
  'home.coverAlt': '{salon} এর ভেতরটা',

  // salon page
  'salon.servicesLead': 'যা যা লাগবে বেছে নিন। মোট হিসাব সাথে সাথে যোগ হবে।',
  'salon.backToBoard': 'বোর্ডে ফিরে যান',
  'salon.detailsHead': 'সেলুনের তথ্য',

  // booking flow
  'book.stepShort1': 'সেবা',
  'book.stepShort2': 'সময়',
  'book.stepShort3': 'নিশ্চিত',
  'book.chosenTime': 'বাছাই করা সময়',
  'book.pickTimeHint': 'সময়গুলো সেলুনের নিজের ঘড়ি অনুযায়ী।',

  // live ticket
  'ticket.turnBody': 'ভেতরে গিয়ে এই নম্বরটি দেখান।',
  'ticket.liveLabel': 'লাইভ আপডেট হচ্ছে',

  // list screens
  'bookings.lead': 'আপনার নেওয়া সব সিরিয়াল, নতুনগুলো আগে।',
  'notif.lead': 'বুকিংয়ের খবর আর পালার ডাক।',
  'profile.lead': 'আপনার অ্যাকাউন্ট, আর অ্যাপ আপনার সাথে কীভাবে কথা বলবে।',

  // route-level failures — what broke, and the way back
  'err.retryBody': 'ইন্টারনেট দেখে আবার চেষ্টা করুন।',
  'err.customerTitle': 'এই পাতাটি লোড করা গেল না',
  'err.salonTitle': 'এই সেলুন লোড করা গেল না',
  'err.bookTitle': 'বুকিংয়ের সময় লোড করা গেল না',
  'err.ticketTitle': 'আপনার সিরিয়াল লোড করা গেল না',
  'err.bookingsTitle': 'আপনার বুকিং লোড করা গেল না',
  'err.profileTitle': 'আপনার প্রোফাইল লোড করা গেল না',
  'err.notifTitle': 'নোটিফিকেশন লোড করা গেল না',

  /* ── admin (agent: admin) ── */

  // chrome
  'admin.navSalons': 'সেলুন',
  'admin.navUsers': 'ইউজার',
  'admin.usersTitle': 'ইউজার',
  'admin.salonsLead': 'বোর্ডের প্রতিটি দোকান অনুমোদন করুন, বন্ধ করুন, বা দেখে নিন।',
  'admin.usersLead': 'কারা প্ল্যাটফর্মে আছে, আর কে কী করতে পারে।',
  'admin.loadFailed': 'তালিকাটি পড়া গেল না।',
  'admin.loadFailedBody': 'আমরা জেনেছি। একটু পরে আবার চেষ্টা করুন।',

  // list: search, filter, paging
  'admin.searchSalons': 'সেলুন, এলাকা বা মালিকের ইমেইল খুঁজুন',
  'admin.searchUsers': 'নাম, ইমেইল বা ফোন খুঁজুন',
  'admin.searchAction': 'খুঁজুন',
  'admin.clearSearch': 'মুছুন',
  'admin.statusAll': 'সব',
  'admin.statusDraft': 'ড্রাফট',
  'admin.statusPending': 'অপেক্ষায়',
  'admin.statusActive': 'লাইভ',
  'admin.statusSuspended': 'বন্ধ',
  'admin.roleAll': 'সবাই',
  'admin.countSalons': 'সেলুন',
  'admin.countUsers': 'ইউজার',
  'admin.pageOf': 'পাতা {page} / {pages}',
  'admin.prevPage': 'আগের',
  'admin.nextPage': 'পরের',
  'admin.noMatch': 'এর সাথে কিছু মিলছে না।',
  'admin.noMatchBody': 'ছোট করে খুঁজুন, বা ফিল্টার আবার সব করে দিন।',
  'admin.review': 'যাচাই',
  'admin.openSalon': '{name} খুলুন',

  // salon detail
  'admin.backToSalons': 'সব সেলুন',
  'admin.salonNotFound': 'এই সেলুনটি নেই।',
  'admin.salonNotFoundBody': 'হয়তো সরিয়ে ফেলা হয়েছে। তালিকায় ফিরে যান।',
  'admin.coverAlt': '{name} এর দোকানের সামনের ছবি',
  'admin.noCover': 'কভার ছবি নেই। সেলুনের পাতা সাদামাটা প্যানেল দিয়ে খুলবে।',
  'admin.contactHead': 'মালিক ও যোগাযোগ',
  'admin.ownerEmail': 'মালিকের ইমেইল',
  'admin.ownerPhone': 'মালিকের ফোন',
  'admin.shopPhone': 'দোকানের ফোন',
  'admin.addressHead': 'ঠিকানা',
  'admin.notSet': 'দেওয়া নেই',
  'admin.locationHead': 'ম্যাপে',
  'admin.noPin': 'ম্যাপে পিন বসানো নেই। কাস্টমাররা এই সেলুনের দূরত্ব কখনো দেখবে না।',
  'admin.checklistHead': 'লাইভ হওয়ার প্রস্তুতি',
  'admin.checkDone': 'হয়েছে',
  'admin.checkMissing': 'বাকি',
  'admin.rulesHead': 'বুকিংয়ের নিয়ম',
  'admin.autoConfirmOn': 'বুকিং নিজে থেকেই কনফার্ম হয়',
  'admin.autoConfirmOff': 'প্রতিটি বুকিং নিজে হাতে নেয়',
  'admin.slotStep': 'প্রতি {n} মিনিটে স্লট',
  'admin.buffer': 'প্রতি কাস্টমারের পরে {n} মিনিট বিরতি',
  'admin.minLead': 'কমপক্ষে {n} মিনিট আগে বুক করতে হয়',
  'admin.switchOn': 'মালিকের সুইচ চালু',
  'admin.switchOff': 'মালিকের সুইচ বন্ধ',
  'admin.noServices': 'কোনো সেবা নেই — কিছুই বুক করা যাবে না।',
  'admin.noChairs': 'কোনো চেয়ার নেই — কিছুই বুক করা যাবে না।',
  'admin.hiddenServices': '{n}টি কাস্টমারদের থেকে লুকানো',
  'admin.createdAt': 'তৈরি {date}',
  'admin.updatedAt': 'শেষ বদল {date}',
  'admin.historyHead': 'সিদ্ধান্তের ইতিহাস',
  'admin.historyNote':
    'মালিককে পাঠানো নোটিশ থেকে পড়া হয়েছে। আলাদা অডিট লগ এখনো নেই।',
  'admin.historyEmpty': 'এই সেলুন নিয়ে এখনো কোনো সিদ্ধান্ত হয়নি।',

  // decisions
  'admin.decisionHead': 'সিদ্ধান্ত',
  'admin.reject': 'ড্রাফটে ফেরত পাঠান',
  'admin.rejectTitle': 'এই সেলুন ড্রাফটে ফেরত পাঠাবেন?',
  'admin.rejectBody':
    'মালিক আপনার কারণটি পড়ে ঠিক করে আবার পাঠাবেন। কাস্টমাররা এটি কখনো দেখেনি।',
  'admin.rejected': 'ড্রাফটে ফেরত পাঠানো হয়েছে',
  'admin.restoreTitle': 'এই সেলুন আবার বোর্ডে ফেরাবেন?',
  'admin.restoreBody': 'কাস্টমাররা সাথে সাথেই এটি খুঁজে পাবে আর আবার বুক করতে পারবে।',
  'admin.reasonLabel': 'মালিক যে কারণটি পড়বেন',
  'admin.reasonPlaceholder': 'কোনো চেয়ার যোগ করা নেই, আর পিনটি ভুল রাস্তায়।',
  'admin.reasonOptional': 'কারণ (ঐচ্ছিক)। মালিক এটি পড়বেন।',
  'admin.reasonRequired': 'ছোট করে কারণ লিখুন — মালিক এটুকুই পাবেন।',
  'admin.reasonPrefix': 'কারণ: {reason}',
  'admin.draftNote':
    'ড্রাফট মালিকের নিজের। তিনি যাচাইয়ের জন্য না পাঠানো পর্যন্ত সিদ্ধান্তের কিছু নেই।',
  'admin.rejectedTitle': 'সেলুন ড্রাফটে ফেরত পাঠানো হয়েছে',

  // users
  'admin.usersEmpty': 'এর সাথে কোনো ইউজার মিলছে না।',
  'admin.userSalons': 'সেলুন',
  'admin.joined': 'যোগ দিয়েছেন {date}',
  'admin.you': 'আপনি',
  'admin.noPhone': 'ফোন নেই',
  'admin.manageUser': '{name} এর অ্যাকাউন্ট দেখুন',
  'admin.makeOwner': 'সেলুন মালিক করুন',
  'admin.makeCustomer': 'কাস্টমার করুন',
  'admin.makeOwnerTitle': 'এই ব্যক্তিকে সেলুন মালিক করবেন?',
  'admin.makeOwnerBody':
    'তিনি সেলুন ড্যাশবোর্ড পাবেন আর দোকান সেট আপ করতে পারবেন। আপনি অনুমোদন না দেওয়া পর্যন্ত কিছুই লাইভ হবে না।',
  'admin.makeCustomerTitle': 'এই ব্যক্তিকে কাস্টমার করবেন?',
  'admin.makeCustomerBody':
    'তিনি সেলুন ড্যাশবোর্ড হারাবেন। তাঁর বুকিং আর রিভিউ যেমন আছে তেমনই থাকবে।',
  'admin.roleChanged': 'অ্যাকাউন্টের ধরন বদলেছে',
  'admin.roleChangedTitle': 'আপনার অ্যাকাউন্টের ধরন বদলেছে',
  'admin.selfLocked': 'নিজের অ্যাকাউন্ট এখান থেকে বদলাতে পারবেন না। অন্য অ্যাডমিনকে বলুন।',
  'admin.adminLocked': 'অ্যাডমিন অ্যাকাউন্ট ডেটাবেজ থেকে তৈরি ও বাতিল হয়, ব্রাউজার থেকে নয়।',
  'admin.ownsSalons':
    'এই ব্যক্তির এখনো একটি সেলুন আছে। ধরন বদলালে সেটি চলে যায় না — আগে সেলুনটি বন্ধ করুন।',
  'admin.signOut': 'সব জায়গা থেকে লগ আউট',
  'admin.signOutTitle': 'এই ব্যক্তির সব সেশন বন্ধ করবেন?',
  'admin.signOutBody':
    'সব ডিভাইস থেকে তিনি লগ আউট হয়ে যাবেন। একই পাসওয়ার্ড দিয়ে আবার লগ ইন করতে পারবেন।',
  'admin.signedOut': 'সব জায়গা থেকে লগ আউট হয়েছে',
  'admin.noSessions': 'তিনি কোথাও লগ ইন করা ছিলেন না।',

  /* ── marketing/auth (agent: marketing) ── */

  // shell
  'mk.skipToContent': 'সরাসরি মূল অংশে যান',
  'mk.backToSite': 'প্রথম পাতায় ফিরে যান',

  // hero
  'mk.eyebrow': 'লাইভ অপেক্ষার বোর্ড · বাংলাদেশ',
  'mk.heroTitleA': 'অপেক্ষা দেখে নিন',
  'mk.heroTitleB': 'ঘর থেকে বেরোনোর আগেই',
  'mk.heroLead':
    'NextChair হলো সেলুন আর বারবার শপের লাইভ অপেক্ষার বোর্ড। খুলুন, দেখুন এখন কার চেয়ার ফাঁকা, আর রওনা দেওয়ার আগেই সিরিয়াল নিয়ে নিন।',
  'mk.ctaSecondary': 'কীভাবে কাজ করে দেখুন',
  'mk.heroNote': 'ব্যবহার করা ফ্রি। কার্ড লাগে না, অনলাইন পেমেন্ট নেই।',

  // the example board in the hero
  'mk.demoEyebrow': 'নমুনা বোর্ড',
  'mk.demoLive': 'আপডেট হচ্ছে',
  'mk.demoNote': 'বানানো একটি বোর্ডে নমুনা সংখ্যা। কোনো আসল দোকানের নয়।',
  'mk.demoRow1': 'বারবার শপ · ৪০০ মিটার দূরে',
  'mk.demoRow2': 'সেলুন · ১.২ কিমি দূরে',
  'mk.demoRow3': 'বারবার শপ · ২.১ কিমি দূরে',
  'mk.demoServingLabel': 'এখন চেয়ারে যে সিরিয়াল',

  // honest product stats
  /** Sits tight against the numeral, the way "20s" does. */
  'mk.statRefreshSuffix': 'সে',
  'mk.statRefreshLabel': 'পরপর লাইভ আপডেট',
  'mk.statCommissionSuffix': '%',
  'mk.statCommissionLabel': 'কমিশন, কখনোই নয়',
  'mk.statButtonsLabel': 'বাটনেই সারাদিনের কাজ',

  // how it works
  'mk.howEyebrow': 'তিন ধাপ',
  'mk.howLead': 'অ্যাপ খোলা থেকে চেয়ারে বসা — এর বাইরে শেখার কিছু নেই।',

  // for customers
  'mk.customersEyebrow': 'কাস্টমারদের জন্য',
  'mk.customersTitle': 'বোর্ড আপনাকে সত্যিটাই বলে',
  'mk.customersBody':
    'সেলুনগুলো সাজানো থাকে কত তাড়াতাড়ি আপনার কাজ শেষ হবে সেই অনুযায়ী — যাওয়ার সময় আর লাইন মিলিয়ে — কে টাকা দিয়ে উপরে বসেছে সেই অনুযায়ী নয়। দোকান বন্ধ থাকলে বন্ধই লেখা থাকে।',
  'mk.customerPoint1': 'সাজানো দ্রুততম হিসেবে, বিজ্ঞাপন দিয়ে নয়',
  'mk.customerPoint2': 'হেঁটে যেতে যেতেও আপনার সিরিয়াল আপডেট হতে থাকে',
  'mk.customerPoint3': 'বাংলা বা ইংরেজি, সিরিয়ালে বাংলা সংখ্যা',
  'mk.customerPoint4': 'ধীর ইন্টারনেটেও চলার মতো করে বানানো',

  // for owners
  'mk.ownersEyebrow': 'সেলুন মালিকদের জন্য',
  'mk.ownersTitle': 'দুটি বাটনেই সারাদিন চলে',
  'mk.ownerPoint1': 'কাস্টমার বসলে শুরু চাপুন, উঠলে শেষ',
  'mk.ownerPoint2': 'কাউকে টাইপ না করেই আপনার অপেক্ষার সময় ঠিক থাকে',
  'mk.ownerPoint3': 'সরাসরি আসা আর বুকিং — সবাই এক লাইনে',
  'mk.ownerPoint4': 'সেবা, দাম আর সময় একবার ঠিক করে নিন',
  'mk.ownersFootnote': 'তালিকায় থাকা ফ্রি। আপনার আয় থেকে আমরা কিছুই নিই না।',

  // photography
  'mk.galleryEyebrow': 'আসল দোকান',
  'mk.galleryTitle': 'বানানো চেয়ারের জন্য, বোর্ডরুমের জন্য নয়',
  'mk.galleryBody':
    'পাড়ার বারবার আর সেলুন — যেখানে মানুষ এমনিতেই হেঁটে যায়, আর যাদের লাইনের হিসাব এমনিতেই মাথায় থাকে।',

  // the honest scope note
  'mk.honestEyebrow': 'সোজা কথা',
  'mk.honestTitle': 'দোকানে নগদ পেমেন্ট। কোনো কমিশন নেই।',
  'mk.honestBody':
    'আগের মতোই চেয়ারে বসে বারবারকে নগদে টাকা দেবেন। NextChair দোকান থেকেও কিছু নেয় না, আপনার কাছ থেকেও নয় — আর অনলাইন পেমেন্ট নেই বলে গণ্ডগোলেরও কিছু নেই।',
  'mk.honestPoint1': 'কার্ডের তথ্য কখনোই লাগে না',
  'mk.honestPoint2': 'চুল কাটায় কোনো ফি নেই',
  'mk.honestPoint3': 'টাকা দিয়ে বোর্ডে উপরে ওঠা যায় না',

  // closing call to action
  'mk.closeTitle': 'কাছের ফাঁকা চেয়ার খুঁজুন',
  'mk.closeBody':
    'অ্যাকাউন্ট খুলুন, কাছের অপেক্ষা দেখুন, আর ঘর থেকে বেরোনোর আগেই সিরিয়াল নিয়ে নিন।',

  // footer
  'mk.footerRights': '© {year} NextChair। ঢাকায় বানানো।',
  'mk.footerNav': 'এই পাতায়',
  'mk.footerAccount': 'আপনার অ্যাকাউন্ট',

  // image alt text
  'mk.altHero': 'পাড়ার ছোট একটি সেলুনে আয়নার সামনে ফাঁকা একটি বারবার চেয়ার',
  'mk.altCustomers': 'একজন বারবার ক্লিপার দিয়ে বসে থাকা কাস্টমারের চুল ছাঁটছেন',
  'mk.altOwners': 'বারবার শপের কাউন্টারে ক্লিপার, চিরুনি আর আয়না ভরা দেয়াল',
  'mk.altGallery1': 'সেলুনের আয়না-ঢাকা দেয়াল ধরে সারি সারি স্টাইলিং চেয়ার',
  'mk.altGallery2': 'বারবার স্টেশনে সাজানো কাঁচি, চিরুনি আর ক্লিপার',
  'mk.altGallery3': 'একজন বারবার খুর দিয়ে কাস্টমারের দাড়ি কামাচ্ছেন',
  'mk.altGallery4': 'সন্ধ্যায় আলো জ্বলা ছোট একটি বারবার শপের সামনের অংশ',
  'mk.altAuthCustomer': 'পাড়ার আলো ঝলমলে সেলুনে একজন স্টাইলিস্ট চুল কাটা শেষ করছেন',
  'mk.altAuthOwner': 'নিজের দোকানের কাউন্টারের পেছনে একজন সেলুন মালিক',

  // auth — the side panel
  'mk.authCustomerEyebrow': 'কাস্টমার অ্যাকাউন্ট',
  'mk.authOwnerEyebrow': 'মালিকের অ্যাকাউন্ট',
  'mk.authCustomerPanelTitle': 'ফাঁকা চেয়ার, আন্দাজ ছাড়াই',
  'mk.authCustomerPanelBody':
    'একটি অ্যাকাউন্টেই সব ডিভাইসে আপনার সিরিয়াল থাকে, আর সব বুকিং এক জায়গায়।',
  'mk.authCustomerPoint1': 'কাছের লাইভ অপেক্ষা দেখুন',
  'mk.authCustomerPoint2': 'হেঁটে যাওয়ার সময়ও সিরিয়াল হাতে থাকে',
  'mk.authCustomerPoint3': 'দোকানে নগদে পেমেন্ট',
  'mk.authOwnerPanelTitle': 'আপনার দোকান বোর্ডে তুলুন',
  'mk.authOwnerPanelBody':
    'চেয়ার, সেবা আর সময় একবার ঠিক করে নিন। তারপর সারাদিন শুধু শুরু আর শেষ।',
  'mk.authOwnerPoint1': 'তালিকায় থাকা ফ্রি, কোনো কমিশন নেই',
  'mk.authOwnerPoint2': 'সরাসরি আসা আর বুকিং এক লাইনে',
  'mk.authOwnerPoint3': 'কাস্টমাররা অপেক্ষা জানতে ফোন করা বন্ধ করে দেয়',
  'mk.authOwnerSwitch': 'চুল কাটাতে এসেছেন?',
  'mk.authCustomerSwitch': 'সেলুনের মালিক?',

  // error / not-found screens
  'mk.notFoundEyebrow': 'পাতা পাওয়া যায়নি',
  'mk.errorEyebrow': 'কিছু একটা ভেঙেছে',
  'mk.errorDigest': 'রেফারেন্স {id}',

  /* ── backend/notifications (agent: backend) ── */
  // `lib/notifications/create.ts` writes these with `translate('en', …)`, so a
  // stored notice is frozen English and these Bangla strings sit unused until
  // that writer takes the recipient's locale. They are translated anyway: the
  // day it does, the dictionary is already there.
  'notify.confirmed.title': 'বুকিং কনফার্ম হয়েছে',
  'notify.confirmed.body': '{salon} আপনার বুকিং কনফার্ম করেছে। আপনার সিরিয়াল {serial}।',
  'notify.rejected.title': 'বুকিং নেওয়া হয়নি',
  'notify.rejected.body':
    '{salon} সিরিয়াল {serial} নিতে পারেনি। কোনো টাকা কাটা হয়নি — অন্য সময় বা অন্য সেলুন দেখুন।',
  'notify.cancelled.title': 'বুকিং বাতিল হয়েছে',
  'notify.cancelled.body':
    '{salon} সিরিয়াল {serial} বাতিল করেছে। অন্য সময় লাগলে দোকানে ফোন করুন।',
  'notify.yourTurn.title': 'আপনার চেয়ার তৈরি',
  'notify.yourTurn.body': '{salon} সিরিয়াল {serial} ডেকেছে। সোজা চেয়ারে চলে যান।',

  /* ── desktop polish (agent: polish) ── */

  // admin console shell
  'polish.adminSection': 'যাচাই',
  'polish.adminAccount': 'লগ ইন করেছেন',
  'polish.pendingBadge': '{n}টি সিদ্ধান্তের অপেক্ষায়',

  // admin toolbar
  'polish.toolbarFilter': 'ফিল্টার',
  'polish.showing': '{total} এর মধ্যে {from}–{to} দেখানো হচ্ছে',
  'polish.showingNone': 'এই পাতায় কিছু নেই',
  'polish.pagination': 'পাতা',

  // admin data table
  'polish.tableSalons': 'সেলুন',
  'polish.tableUsers': 'ইউজার',
  'polish.colSalon': 'সেলুন',
  'polish.colOwner': 'মালিক',
  'polish.colServices': 'সেবা',
  'polish.colChairs': 'চেয়ার',
  'polish.colPin': 'ম্যাপ পিন',
  'polish.colStatus': 'অবস্থা',
  'polish.colName': 'নাম',
  'polish.colEmail': 'ইমেইল',
  'polish.colPhone': 'ফোন',
  'polish.colSalonsOwned': 'সেলুন',
  'polish.colJoined': 'যোগ দিয়েছেন',
  'polish.colRole': 'ধরন',
  'polish.colActions': 'কাজ',
  'polish.sortedAscending': '{column} অনুযায়ী সাজানো, কম থেকে বেশি',
  'polish.sortedDescending': '{column} অনুযায়ী সাজানো, বেশি থেকে কম',
  'polish.pinDropped': 'বসানো আছে',

  // admin salon detail
  'polish.detailShop': 'দোকান',

  /* ── owner desktop (agent: own-desktop) ── */

  // the persistent sidebar
  'owner.navAria': 'ড্যাশবোর্ডের অংশ',
  'owner.publicPage': 'পাবলিক পাতা দেখুন',

  // the day grid
  'owner.calendarNow': 'এখন',
  'owner.calendarTime': 'সময়',
  'owner.calendarGrid': 'দিনের গ্রিড, প্রতি চেয়ারে একটি কলাম',
  'owner.calendarOpen': '{name} খুলুন, {time}',

  // desktop column headers
  'svc.actions': 'কাজ',
  'hours.day': 'দিন',

  /* ── customer desktop (agent: cust-desktop) ── */

  // the persistent left rail that replaces the phone tab bar from `lg` up
  'cust.menu': 'প্রধান মেনু',
  'cust.account': 'আপনার অ্যাকাউন্ট',
  'cust.unreadPill': '{n}টি নতুন',

  // wait board
  'cust.boardLead': 'লাইভ অপেক্ষা, প্রতি বিশ সেকেন্ডে আপডেট।',
  'cust.filters': 'ফিল্টার',
  'cust.openSummary': 'আপনার কাছে {n}টি সেলুন খোলা',
  'cust.openSummaryOne': 'আপনার কাছে ১টি সেলুন খোলা',
  'cust.mapPane': 'ম্যাপে সেলুন',

  // the sticky booking panel on /salon/[slug]
  'cust.panelTitle': 'আপনার ভিজিট',
  'cust.panelEmpty': 'সেবা বাছুন, মোট হিসাব এখানে দেখাবে।',
  'cust.panelCta': 'সময় বাছুন',
  'cust.noMap': 'এই সেলুন এখনো ম্যাপে পিন বসায়নি।',

  // the running summary on /salon/[slug]/book
  'cust.bookSummary': 'আপনার বুকিং',
  'cust.bookNoServices': 'এখনো কোনো সেবা বাছা হয়নি।',
  'cust.bookNoTime': 'এখনো কোনো সময় বাছা হয়নি।',

  // /notifications aside
  'cust.alertsUnread': '{n}টি পড়া হয়নি',
  'cust.alertsAllRead': 'সব পড়া হয়ে গেছে',
  'cust.alertsAboutTitle': 'খবর সম্পর্কে',
  'cust.alertsAboutBody':
    'পালার ডাক আর বুকিংয়ের খবর এখানে আসে। একটিতে চাপ দিলে সরাসরি সেই সিরিয়ালে চলে যাবেন।',

  // /profile column heads
  'cust.profileYou': 'আপনি',
  'cust.profileSettings': 'সেটিংস',

  /* ── profile (agent: profile) ── */

  // identity plate
  'profile.memberSince': 'যোগ দিয়েছেন',
  'profile.memberSinceShort': '{date} থেকে নেক্সটচেয়ারে আছেন',
  'profile.emailLocked': 'এটাই আপনার লগইন। এখান থেকে বদলানো যায় না।',
  'profile.notSet': 'দেওয়া হয়নি',

  // activity — every number is a row that exists
  'profile.activity': 'আপনার কার্যক্রম',
  'profile.activityLead': 'আপনার নিজের বুকিং আর রিভিউ থেকে গোনা।',
  'profile.activityEmpty':
    'এখনো কোনো ভিজিট নেই। একটি চেয়ার বুক করুন, এখান থেকেই আপনার ইতিহাস শুরু হবে।',
  'profile.findChair': 'চেয়ার খুঁজুন',
  'profile.statVisits': 'সম্পন্ন ভিজিট',
  'profile.statBookings': 'মোট বুকিং',
  'profile.statUpcoming': 'সামনে আছে',
  'profile.statSalons': 'যত সেলুনে গেছেন',
  'profile.statReviews': 'দেওয়া রিভিউ',
  'profile.statSpent': 'খরচ',

  // name and phone
  'profile.details': 'আপনার তথ্য',
  'profile.detailsLead': 'বুকিংয়ে সেলুন যে নাম আর নম্বর দেখে।',
  'profile.unsaved': 'এখনো সেভ হয়নি',

  // password
  'profile.password': 'পাসওয়ার্ড',
  'profile.passwordLead': 'ইমেইলের সাথে এটি দিয়েই আপনি লগইন করেন।',
  'profile.passwordIdle': 'কারো সাথে শেয়ার করে থাকলে বদলে ফেলুন।',
  'profile.changePassword': 'পাসওয়ার্ড বদলান',
  'profile.currentPassword': 'বর্তমান পাসওয়ার্ড',
  'profile.newPassword': 'নতুন পাসওয়ার্ড',
  'profile.confirmPassword': 'নতুন পাসওয়ার্ড আবার',
  'profile.pwRule': '{min} থেকে {max} অক্ষরের মধ্যে।',
  'profile.pwShow': 'দেখান',
  'profile.pwHide': 'লুকান',
  'profile.pwSignOutOthers': 'আমার অন্য ডিভাইসগুলো থেকেও লগ আউট করুন',
  'profile.pwChanged': 'পাসওয়ার্ড বদলে গেছে',
  'profile.pwChangedAndSignedOut': 'পাসওয়ার্ড বদলে গেছে। আরও {n}টি ডিভাইস লগ আউট হয়েছে।',
  'profile.pwWrong': 'এটি আপনার বর্তমান পাসওয়ার্ড নয়।',
  'profile.pwMismatch': 'নতুন দুটি পাসওয়ার্ড এক হয়নি।',
  'profile.pwSame': 'নতুন পাসওয়ার্ডটি আগেরটার মতোই হয়ে গেছে।',
  'profile.pwNoCredential':
    'এই অ্যাকাউন্ট পাসওয়ার্ড দিয়ে লগইন করে না, তাই এখানে বদলানোর কিছু নেই।',

  // signed-in devices
  'profile.devices': 'লগইন করা ডিভাইস',
  'profile.devicesLead': 'এই অ্যাকাউন্টে লগইন করা সব ফোন আর কম্পিউটার।',
  'profile.deviceOn': '{platform}-এ {browser}',
  'profile.deviceUnknown': 'অচেনা ডিভাইস',
  'profile.thisDevice': 'এইটা',
  'profile.deviceSeen': 'শেষ ব্যবহার {when}',
  'profile.deviceSince': 'লগইন {when}',
  'profile.deviceSinceIp': 'লগইন {when} · {ip}',
  'profile.signOutDevice': 'লগ আউট',
  'profile.signOutDeviceTitle': 'এই ডিভাইস লগ আউট করবেন?',
  'profile.signOutDeviceBody':
    '{device}-কে আবার লগইন করতে হবে। অ্যাকাউন্টের আর কিছু বদলাবে না।',
  'profile.deviceRevoked': 'ডিভাইস লগ আউট হয়েছে',
  'profile.deviceIsThisOne': 'এটি আপনি এখন যেটি ব্যবহার করছেন। এর জন্য লগ আউট বোতামটি ব্যবহার করুন।',
  'profile.signOutOthers': 'বাকি সব জায়গা থেকে লগ আউট',
  'profile.signOutOthersTitle': 'অন্য সব ডিভাইস লগ আউট করবেন?',
  'profile.signOutOthersBody':
    'অন্য সব ফোন আর কম্পিউটারকে আবার লগইন করতে হবে। এই ডিভাইসটি লগইন থাকবে।',
  'profile.signedOutNone': 'অন্য কোনো ডিভাইস লগইন ছিল না।',
  'profile.signedOutOne': 'আরও ১টি ডিভাইস লগ আউট হয়েছে।',
  'profile.signedOutMany': 'আরও {n}টি ডিভাইস লগ আউট হয়েছে।',
  'profile.devicesOnlyThis': 'শুধু এই ডিভাইসটিই লগইন আছে।',
  'profile.devicesCaveat': 'সদ্য লগ আউট করা ডিভাইস তা বুঝতে পাঁচ মিনিট পর্যন্ত সময় নিতে পারে।',

  // preferences
  'profile.preferences': 'পছন্দ',
  'profile.preferencesLead': 'আপনার জন্য অপেক্ষার বোর্ড কীভাবে খুলবে।',
  'profile.languageHint': 'আপনার অ্যাকাউন্টের সাথে সব ডিভাইসে যায়।',
  'profile.defaultRadius': 'কত দূর পর্যন্ত খুঁজব',
  'profile.defaultRadiusHint': 'বোর্ড এখান থেকে শুরু করবে। সেখানে গিয়েও বাড়াতে পারবেন।',
  'profile.rememberedArea': 'মনে রাখা এলাকা',
  'profile.rememberedAreaHint': 'না বদলানো পর্যন্ত বোর্ড এখানেই খুলবে।',
  'profile.areaNone': 'এখনো ঠিক করা হয়নি',
  'profile.areaUnnamed': 'নাম বলা যায় না এমন জায়গা',
  'profile.areaFromDevice': 'ডিভাইস থেকে',
  'profile.areaPick': 'এলাকা বাছুন',
  'profile.areaForget': 'ভুলে যান',
  'profile.areaForgotten': 'এলাকা ভুলে যাওয়া হয়েছে',
  'profile.deviceOnly': 'শুধু এই ডিভাইসে সেভ থাকে।',

  // shortcuts
  'profile.shortcuts': 'যেখানে যাবেন',
  'profile.myBookings': 'আমার বুকিং',

  // danger zone
  'profile.danger': 'অ্যাকাউন্ট মুছে ফেলা',
  'profile.dangerLead': 'এটি আর ফেরানো যাবে না।',
  'profile.deleteAccount': 'আমার অ্যাকাউন্ট মুছুন',
  'profile.deleteWhatGoes':
    'আপনার লগইন, এই অ্যাকাউন্টের নাম ও নম্বর, আপনার সব খবর এবং লগইন করা প্রতিটি ডিভাইস চিরতরে মুছে যাবে।',
  'profile.deleteWhatStays':
    'আগে যে ভিজিটগুলো হয়ে গেছে, সেলুন তার নিজের হিসাব রেখে দেবে — তারিখ, সিরিয়াল, কোন সেবা কত টাকা, আর তখন দোকানকে দেওয়া নাম ও নম্বর। ওই হিসাব সেলুনের, পরে সেটি বদলানো চলে না।',
  'profile.deleteTitle': 'এই অ্যাকাউন্ট মুছে ফেলবেন?',
  'profile.deleteConfirmLabel': 'নিশ্চিত করতে {email} লিখুন',
  'profile.deleteMismatch': 'এটি আপনার ইমেইলের সাথে মিলছে না।',
  'profile.deleteConfirm': 'চিরতরে মুছুন',
  'profile.deleted': 'আপনার অ্যাকাউন্ট মুছে ফেলা হয়েছে।',
  'profile.deleteBlockedOwner':
    'এই অ্যাকাউন্টের একটি সেলুন আছে। মুছলে সেলুন, তার চেয়ার আর পুরো ইতিহাসও চলে যাবে, তাই এটি অ্যাডমিনকে দেখতে হবে।',
  'profile.deleteBlockedUpcoming':
    'এখনো আপনার জন্য একটি চেয়ার রাখা আছে। আগে সেই বুকিং বাতিল করুন, তারপর আবার আসুন।',

  /* ── profile v2 (agent: prof2) ── */

  // hero
  'profile.greetMorning': 'সুপ্রভাত, {name}',
  'profile.greetAfternoon': 'শুভ দুপুর, {name}',
  'profile.greetEvening': 'শুভ সন্ধ্যা, {name}',
  'profile.greetNight': 'এখনো জেগে আছেন, {name}?',
  'profile.heroNew':
    'আপনি {date}-এ যোগ দিয়েছেন। একটি চেয়ার বুক করুন, আপনার ইতিহাস এখান থেকেই শুরু।',
  'profile.heroVisitsOne': '{date}-এ যোগ দেওয়ার পর একটি ভিজিট হয়েছে।',
  'profile.heroVisitsMany': '{date}-এ যোগ দেওয়ার পর {n}টি ভিজিট হয়েছে।',
  'profile.heroOwner': '{date} থেকে এখানে {salon} চালাচ্ছেন।',
  'profile.heroOwnerNoSalon': 'আপনি {date}-এ যোগ দিয়েছেন। আপনার সেলুন এখনো বোর্ডে ওঠেনি।',
  'profile.heroAdmin': '{date} থেকে আপনি NextChair দেখাশোনা করছেন।',
  'profile.heroUpcomingOne': 'একটি বুকিং সামনে আছে',
  'profile.heroUpcomingMany': '{n}টি বুকিং সামনে আছে',

  // মালিকের নিজের সেলুন
  'profile.ownerBand': 'আপনার সেলুন',
  'profile.ownerOpen': 'এখন খোলা',
  'profile.ownerClosed': 'এখন বন্ধ',
  'profile.ownerDraft': 'এখনো প্রকাশ করা হয়নি',
  'profile.ownerPending': 'পর্যালোচনার অপেক্ষায়',
  'profile.ownerSuspended': 'সাময়িক বন্ধ',
  'profile.ownerTodayNone': 'আজ বোর্ডে এখনো কেউ নেই।',
  'profile.ownerTodayOne': 'আজ বোর্ডে একজন আছেন।',
  'profile.ownerTodayMany': 'আজ বোর্ডে {n} জন আছেন।',
  'profile.ownerOpenBoard': 'আজকের বোর্ড খুলুন',
  'profile.ownerSalonSettings': 'সেলুন সেটিংস',
  'profile.ownerNoSalon': 'এখনো কোনো সেলুন সেট করা হয়নি',
  'profile.ownerNoSalonLead':
    'আপনার দোকান, চেয়ার আর সময় যোগ করুন, তাহলেই এটি বোর্ডে উঠবে।',
  'profile.ownerSetUp': 'আমার সেলুন সেট করুন',

  // অ্যাডমিনের দায়িত্ব
  'profile.adminBand': 'আপনার দায়িত্ব',
  'profile.adminBandTitle': 'আপনি NextChair দেখাশোনা করেন',
  'profile.adminBandLead': 'প্রতিটি সেলুন, প্রতিটি মালিক, আর যারা চেয়ার বুক করেন সবাই।',
  'profile.adminStatLive': 'চালু সেলুন',
  'profile.adminStatWaiting': 'পর্যালোচনার অপেক্ষায়',
  'profile.adminStatPeople': 'মানুষ',
  'profile.adminGoSalons': 'সেলুন দেখুন',
  'profile.adminGoUsers': 'কাউকে খুঁজুন',

  // আগের ভিজিটের সিরিয়াল
  'profile.recent': 'আপনার শেষ কয়েকটি চেয়ার',
  'profile.recentLead': 'যে সিরিয়ালগুলোতে আপনি সত্যিই বসেছেন।',
  'profile.recentSerial': 'সিরিয়াল',
  'profile.recentAll': 'সব বুকিং দেখুন',

  // নরম করা সংযোগের কথা
  'profile.activityV2': 'এ পর্যন্ত আপনার ভিজিট',
  'profile.activityLeadV2': 'এখানকার প্রতিটি সংখ্যা আপনার সত্যিকারের বসা চেয়ার থেকে আসা।',
  'profile.shortcutsV2': 'যেখানে যাবেন',
  'profile.myBookingsHint': 'সিরিয়াল, আসন্ন আর আগের',
  'profile.alertsHint': 'সেলুন যা জানিয়েছে',
  'profile.emailRow': 'লগইনের ইমেইল',
  'profile.logoutHint': 'শুধু এই ডিভাইস। আপনার অন্য ডিভাইসগুলো লগইন থাকবে।',
  'profile.settingsLead': 'শান্ত অংশ — অ্যাপ কেমন চলে, আর কে কে লগইন আছে।',

  // শান্ত অংশ — না খুলেই পড়া যায়
  'profile.tierSecurity': 'অ্যাকাউন্ট ও নিরাপত্তা',
  'profile.tierSecurityLead': 'যেগুলো মাঝেমধ্যে একবার লাগে।',
  'profile.devicesCountMany': '{n}টি ডিভাইসে লগইন আছে',
  'profile.devicesHere': '{device}, এখানে',
  'profile.deviceSeenIp': 'শেষ ব্যবহার {when} · {ip}',
}
