/**
 * Every user-facing string in the app lives here. No hardcoded English in JSX,
 * even in phase 0 — retrofitting a dictionary is miserable (design-system §3).
 *
 * Copy rules (§7): a button says what happens; errors state what happened and
 * what to do without apologising; sentence case everywhere except the ticket's
 * printed labels.
 */
export const en = {
  // ── app shell ────────────────────────────────────────────────
  'app.name': 'NextChair',
  'app.description': 'See which salon near you has a free chair right now.',

  // ── marketing ────────────────────────────────────────────────
  'marketing.tagline': 'Your turn, without the wait',
  'marketing.lede':
    'See which salon near you has a free chair right now — and how long until you walk out.',
  'marketing.ctaCustomer': 'Find a chair near me',
  'marketing.ctaOwner': 'List my salon',
  'marketing.how': 'How it works',
  'marketing.step1Title': 'See the wait',
  'marketing.step1Body': 'Salons near you, ranked by how soon you would be done — not by name.',
  'marketing.step2Title': 'Take a serial',
  'marketing.step2Body': 'Book a time or join the walk-in queue. You get a token number.',
  'marketing.step3Title': 'Walk in on time',
  'marketing.step3Body': 'Your number updates live as the shop works. Pay at the shop.',
  'marketing.forOwners': 'For salon owners',
  'marketing.forOwnersBody':
    'Two buttons: Start and Done. That is the whole daily job. Your wait time stays honest and customers stop calling to ask.',
  'marketing.honest': 'Cash at the shop. No online payment, no commission.',

  // ── generic actions ──────────────────────────────────────────
  'action.save': 'Save changes',
  'action.saved': 'Saved',
  'action.cancel': 'Cancel',
  'action.back': 'Back',
  'action.continue': 'Continue',
  'action.retry': 'Try again',
  'action.close': 'Close',
  'action.add': 'Add',
  'action.remove': 'Remove',
  'action.undo': 'Undo',
  'action.change': 'Change',
  'action.confirm': 'Confirm',
  'action.next': 'Next',
  'action.done': 'Done',
  'action.edit': 'Edit',
  'action.logout': 'Log out',

  // ── status badges (§2 table) ─────────────────────────────────
  'status.free': 'Free now',
  'status.wait': '~{n} min',
  'status.closed': 'Closed',
  'status.closedNow': 'Closed now',
  'status.stale': 'Last seen {n} ago',
  'status.staleShort': 'Not live',
  'status.open': 'Open',
  'status.openTill': 'Open till {time}',
  'status.opensAt': 'Opens {time}',
  'status.chairsOpen': '{n} of {m} chairs open',
  'status.waiting': '{n} waiting',
  'status.noneWaiting': 'Nobody waiting',
  'status.minUnit': 'min',

  // ── ticket (printed voice, ALL CAPS allowed inside the ticket) ─
  'ticket.serial': 'Your serial',
  'ticket.nowServing': 'Now serving',
  'ticket.yourTurn': 'Your turn — go in',
  'ticket.payAtShop': 'Pay at the shop',
  'ticket.awayMin': 'About {n} min away',
  'ticket.nextUp': 'You are next',
  'ticket.chair': 'Chair {n}',
  'ticket.notStarted': 'Not started yet',
  'ticket.walkin': 'Walk-in',
  'ticket.booking': 'Booking',
  'ticket.getDirections': 'Get directions',
  'ticket.callShop': 'Call shop',
  'ticket.cancelBooking': 'Cancel booking',
  'ticket.cancelTitle': 'Cancel this booking?',
  'ticket.cancelBody': 'Your serial number is given up and the slot opens for someone else.',
  'ticket.cancelKeep': 'Keep it',
  'ticket.cancelConfirm': 'Cancel booking',
  'ticket.cancelled': 'Booking cancelled',
  'ticket.cancelTooLate': 'Bookings can only be cancelled up to 60 minutes before the start time. Call the shop instead.',
  'ticket.completed': 'Finished',
  'ticket.noShow': 'Marked as no-show',
  'ticket.rejected': 'The salon could not take this booking',
  'ticket.pending': 'Waiting for the salon to accept',
  'ticket.inProgress': 'In the chair now',

  // ── customer home / wait board (§5.1) ────────────────────────
  'home.title': 'Free chairs near you',
  'home.near': 'Near {area}',
  'home.radius': '{n} km',
  'home.sortSoonest': 'Soonest',
  'home.sortNearest': 'Nearest',
  'home.sortCheapest': 'Cheapest',
  'home.map': 'Map',
  'home.list': 'List',
  'home.closedGroup': 'Closed now ({n})',
  'home.bookNow': 'Book now',
  'home.joinQueue': 'Join queue',
  'home.details': 'Details',
  'home.fromPrice': 'Haircut {price}',
  'home.noPrice': 'Prices at the shop',
  'home.empty': 'No salons within {n} km yet.',
  'home.emptyAction': 'Search a wider area',
  'home.error': 'Could not load salons. Check your connection.',
  'home.offline': 'You are offline. Showing the last list we loaded.',
  'home.updated': 'Updated {n} ago',
  'home.justNow': 'just now',
  'home.mapLoading': 'Loading map…',
  /** Used when the fix is far from every area we know the name of. */
  'home.nearYou': 'Near you',

  // ── location gate ────────────────────────────────────────────
  'loc.title': 'Where are you right now?',
  'loc.why': 'We use your location to sort salons by how soon you would be done — travel time plus the queue.',
  'loc.allow': 'Use my location',
  'loc.pickArea': 'Pick my area instead',
  'loc.denied': 'Location is off. Pick your area instead.',
  'loc.unavailable': 'Your device could not get a location. Pick your area instead.',
  'loc.areaTitle': 'Pick your area',
  'loc.locating': 'Finding you…',

  // ── salon page (§5.2) ────────────────────────────────────────
  'salon.services': 'Services',
  'salon.contact': 'Contact',
  'salon.hours': 'Hours',
  'salon.map': 'Map',
  'salon.reviews': 'Reviews',
  'salon.about': 'About',
  'salon.noServices': 'This salon has not listed services yet.',
  'salon.noReviews': 'No reviews yet. The first one comes after a finished visit.',
  'salon.reviewCount': '{n} reviews',
  'salon.ratingNone': 'Not rated yet',
  'salon.selected': '{n} service · {min} min · {price}',
  'salon.selectedPlural': '{n} services · {min} min · {price}',
  'salon.notFound': 'That salon is not listed any more.',
  'salon.notFoundAction': 'See salons near you',
  'salon.closedToday': 'Closed today',
  'salon.acceptsWalkins': 'Walk-ins welcome',
  'salon.noWalkins': 'Booking only',
  'salon.callToBook': 'Call to book',
  'salon.directions': 'Get directions',
  'salon.durationMin': '{n} min',

  // ── booking flow (§5.3) ──────────────────────────────────────
  'book.title': 'Book a chair',
  'book.step': 'Step {n} of 3',
  'book.step1': 'Pick services',
  'book.step2': 'Pick a time',
  'book.step3': 'Confirm',
  'book.today': 'Today',
  'book.morning': 'Morning',
  'book.afternoon': 'Afternoon',
  'book.evening': 'Evening',
  'book.noSlots': 'No slots left on this day.',
  'book.noSlotsMorning': 'No morning slots left today.',
  'book.seeTomorrow': 'See tomorrow',
  'book.joinWalkin': 'Join walk-in queue',
  'book.slotsError': 'Could not load times. Try again.',
  'book.total': 'Total',
  'book.payAtShop': 'Pay at the shop, in cash.',
  'book.notes': 'Anything the salon should know? (optional)',
  'book.notesPlaceholder': 'Short beard trim, no gel',
  'book.confirmCta': 'Confirm booking',
  'book.booked': 'Booked',
  'book.bookedBody': 'Your serial is {serial}.',
  'book.slotTaken': 'That slot just got taken. Here is what is still open.',
  'book.needService': 'Pick at least one service first.',
  'book.needSlot': 'Pick a time first.',
  'book.tooSoon': 'That time is too close. This salon needs {n} minutes notice.',
  'book.closed': 'The salon is closed at that time.',
  'book.notActive': 'This salon is not taking bookings right now.',
  'book.rateLimited': 'You have made several bookings just now. Wait a minute and try again.',
  'book.loginFirst': 'Log in to book',
  'book.loginFirstBody': 'You need an account so the salon can call you back.',

  // ── my bookings ──────────────────────────────────────────────
  'bookings.title': 'My bookings',
  'bookings.upcoming': 'Upcoming',
  'bookings.past': 'Past',
  'bookings.empty': 'No bookings yet.',
  'bookings.emptyAction': 'Find a salon near you',
  'bookings.emptyPast': 'Nothing finished yet.',
  'bookings.viewTicket': 'View serial',

  // ── reviews ──────────────────────────────────────────────────
  'review.title': 'How was it?',
  'review.body': 'One review per visit. It shows on the salon page.',
  'review.rating': 'Rating',
  'review.comment': 'Comment (optional)',
  'review.commentPlaceholder': 'Fast, clean, good cut',
  'review.submit': 'Post review',
  'review.posted': 'Review posted',
  'review.already': 'You already reviewed this visit.',
  'review.notYours': 'You can only review your own finished visits.',
  'review.stars': '{n} of 5',
  'review.needRating': 'Pick a rating first.',
  'review.notNow': 'Not now',

  // ── notifications ────────────────────────────────────────────
  'notif.title': 'Notifications',
  'notif.empty': 'Nothing yet.',
  'notif.markAllRead': 'Mark all read',
  'notif.bookingConfirmed': 'Booking confirmed',
  'notif.bookingConfirmedBody': '{salon} confirmed your booking. Serial {serial}.',
  'notif.bookingCancelled': 'Booking cancelled',
  'notif.bookingCancelledBody': '{salon} cancelled your booking.',
  'notif.yourTurn': 'Your turn',
  'notif.yourTurnBody': '{salon} is ready for serial {serial}. Go in.',
  'notif.reviewPrompt': 'How was your visit?',
  'notif.reviewPromptBody': 'Leave a review for {salon}.',

  // ── auth ─────────────────────────────────────────────────────
  'auth.login': 'Log in',
  'auth.signup': 'Sign up',
  'auth.signupOwner': 'List your salon',
  'auth.email': 'Email',
  'auth.password': 'Password',
  'auth.name': 'Your name',
  'auth.phone': 'Phone',
  'auth.phoneHint': 'The salon calls this number if something changes.',
  'auth.passwordHint': 'At least 8 characters.',
  'auth.haveAccount': 'Already have an account?',
  'auth.noAccount': 'No account yet?',
  'auth.asOwner': 'I own a salon',
  'auth.asCustomer': 'I am looking for a chair',
  'auth.invalid': 'That email and password do not match.',
  'auth.emailTaken': 'That email is already registered. Log in instead.',
  'auth.weakPassword': 'Use at least 8 characters.',
  'auth.badPhone': 'Enter a Bangladeshi mobile number, like 01712345678.',
  'auth.required': 'Fill this in.',
  'auth.badEmail': 'Enter a valid email address.',
  /** Not a credential problem: the app was opened on a host the auth server
      does not trust. Open it at the address in BETTER_AUTH_URL. */
  'auth.badOrigin': 'Open the app at http://localhost:3000 to log in.',
  'auth.failed': 'Could not sign you in. Try again.',
  'auth.loggedOut': 'Logged out',

  // ── profile ──────────────────────────────────────────────────
  'profile.title': 'Profile',
  'profile.account': 'Account',
  'profile.language': 'Language',
  'profile.english': 'English',
  'profile.bangla': 'বাংলা',

  /* ── language toggle (a11y label; the visible control is two letters) ── */
  // Each is written in the language it switches TO, and the control carries a
  // matching `lang` attribute so a screen reader changes voice for it.
  'lang.switchToBn': 'বাংলায় দেখুন',
  'lang.switchToEn': 'Switch to English',
  'profile.role': 'Account type',
  'profile.roleCustomer': 'Customer',
  'profile.roleOwner': 'Salon owner',
  'profile.roleAdmin': 'Admin',
  'profile.myDashboard': 'My salon dashboard',
  'profile.adminPanel': 'Admin panel',

  // ── owner: shell ─────────────────────────────────────────────
  'owner.today': 'Today',
  'owner.calendar': 'Calendar',
  'owner.services': 'Services',
  'owner.staff': 'Chairs',
  'owner.hours': 'Hours',
  'owner.settings': 'Settings',
  'owner.dashboard': 'Dashboard',
  'owner.openSwitch': 'Open',
  'owner.closedSwitch': 'Closed',
  'owner.openedToast': 'Salon is open',
  'owner.closedToast': 'Salon is closed',
  'owner.switchFailed': 'Could not change that. Check your connection.',
  'owner.noSalon': 'You have not set up a salon yet.',
  'owner.createSalon': 'Set up my salon',

  // ── owner: today board (§5.5) ────────────────────────────────
  'owner.start': 'Start',
  'owner.done': 'Done',
  'owner.noShow': 'No-show',
  'owner.addWalkin': 'Add walk-in',
  'owner.chairLabel': 'Chair {n} — {name}',
  'owner.chairIdle': 'idle {n} min',
  'owner.chairIdleLong': 'idle',
  'owner.chairNext': 'Next: {serial} {name} · {time}',
  'owner.chairFree': 'Free — nobody booked',
  'owner.startedAgo': 'started {time} · {n} min in',
  'owner.waitingHead': 'Waiting ({n})',
  'owner.waitingEmpty': 'Nobody waiting.',
  'owner.dayTotals': '{done} done · {money}',
  'owner.started': 'Started',
  'owner.completed': 'Done',
  'owner.markedNoShow': 'Marked no-show',
  'owner.walkinAdded': 'Walk-in added — serial {serial}',
  'owner.walkinName': 'Customer name',
  'owner.walkinNamePlaceholder': 'Karim',
  'owner.walkinPhone': 'Phone (optional)',
  'owner.walkinPickService': 'Pick services',
  'owner.walkinNoServices': 'Add a service first, then you can add walk-ins.',
  'owner.walkinsOff': 'Walk-ins are turned off in settings.',
  'owner.noChairs': 'No chairs yet.',
  'owner.noChairsAction': 'Add a chair',
  'owner.actionFailed': 'That did not go through. Try again.',
  'owner.illegalTransition': 'That booking has already moved on. Refresh the board.',
  'owner.accept': 'Accept',
  'owner.reject': 'Reject',
  'owner.pendingHead': 'Waiting for you to accept ({n})',
  'owner.accepted': 'Accepted',
  'owner.rejected': 'Rejected',
  'owner.cancelAppt': 'Cancel this booking',
  /** Switched on, but today's opening hours have already ended. */
  'owner.outsideHours': "You're switched on, but today's hours have ended.",
  'owner.closedBoard': 'Your salon is switched off. Customers cannot see you.',
  'owner.closedBoardAction': 'Open the salon',

  // ── owner: calendar ──────────────────────────────────────────
  'owner.calendarTitle': 'Day view',
  'owner.calendarEmpty': 'Nothing booked on this day.',
  'owner.prevDay': 'Previous day',
  'owner.nextDay': 'Next day',
  'owner.todayChip': 'Today',

  // ── owner: onboarding ────────────────────────────────────────
  'onb.title': 'Set up your salon',
  'onb.step1': 'Your salon',
  'onb.step2': 'Where it is',
  'onb.name': 'Salon name',
  'onb.namePlaceholder': 'Shukhi Hair Studio',
  'onb.phone': 'Shop phone',
  'onb.area': 'Area',
  'onb.areaHint': 'What customers call it — Bashundhara C-Block, Dhanmondi 27.',
  'onb.city': 'City',
  'onb.address': 'Address',
  'onb.about': 'About the salon (optional)',
  'onb.pinTitle': 'Drop a pin on your shop',
  'onb.pinHint': 'Drag the marker onto your door. This is what "400 m away" is measured from.',
  'onb.useMyLocation': 'Use my location',
  'onb.mapLoading': 'Loading map…',
  /** A Leaflet marker cannot be dragged with a keyboard, so the pin also has
      numeric inputs. Without these it is unreachable without a mouse. */
  'onb.latitude': 'Latitude',
  'onb.longitude': 'Longitude',
  'onb.created': 'Salon created',
  'onb.finish': 'Create salon',
  'onb.slugTaken': 'A salon with a very similar name exists. Try adding the area.',

  // ── owner: publish checklist ─────────────────────────────────
  'pub.title': 'Before customers can see you',
  'pub.service': 'Add at least one service',
  'pub.staff': 'Add at least one chair',
  'pub.hours': 'Set your opening hours',
  'pub.pin': 'Drop your pin on the map',
  'pub.ready': 'Everything is set. Send it for review.',
  'pub.submit': 'Submit for review',
  'pub.submitted': 'Sent for review',
  'pub.pending': 'Waiting for review. We check new salons before they go live.',
  'pub.active': 'Live — customers can find you.',
  'pub.suspended': 'Suspended. Contact support.',
  'pub.draft': 'Draft — not visible to customers yet.',
  'pub.incomplete': 'Finish the list above first.',

  // ── owner: services (§5.6) ───────────────────────────────────
  'svc.title': 'Services',
  'svc.add': 'Add a service',
  'svc.name': 'Service name',
  'svc.namePlaceholder': 'Haircut',
  'svc.nameBn': 'Bangla name (optional)',
  'svc.duration': 'Minutes',
  'svc.price': 'Price',
  'svc.category': 'Category',
  'svc.catHair': 'Hair',
  'svc.catBeard': 'Beard',
  'svc.catFacial': 'Facial',
  'svc.catColor': 'Colour',
  'svc.catSpa': 'Spa',
  'svc.catOther': 'Other',
  'svc.hide': 'Hide',
  'svc.hidden': 'Hidden services ({n})',
  'svc.hiddenNote': 'Hidden from customers. Past bookings keep their record.',
  'svc.restore': 'Show again',
  'svc.empty': 'No services yet. Customers need at least one to book.',
  'svc.added': 'Service added',
  'svc.updated': 'Service updated',
  'svc.hiddenToast': 'Service hidden',
  'svc.restoredToast': 'Service is visible again',
  'svc.nameRequired': 'Give the service a name.',
  'svc.durationRange': 'Between 5 and 480 minutes.',
  'svc.priceRange': 'Between ৳0 and ৳50,000.',

  // ── owner: staff ─────────────────────────────────────────────
  'staff.title': 'Chairs',
  'staff.body': 'One chair is one person who can serve a customer at the same time.',
  'staff.add': 'Add a chair',
  'staff.name': 'Name on the chair',
  'staff.namePlaceholder': 'Rakib',
  'staff.empty': 'No chairs yet. Add one so customers can book.',
  'staff.hidden': 'Removed chairs ({n})',
  'staff.added': 'Chair added',
  'staff.updated': 'Chair updated',
  'staff.removed': 'Chair removed',
  'staff.restored': 'Chair is back',
  'staff.remove': 'Remove',
  'staff.restore': 'Bring back',
  'staff.hasWork': 'That chair still has bookings today. Finish or move them first.',

  // ── owner: hours ─────────────────────────────────────────────
  'hours.title': 'Opening hours',
  'hours.opens': 'Opens',
  'hours.closes': 'Closes',
  'hours.closed': 'Closed',
  'hours.copyToAll': 'Copy to all days',
  'hours.copied': 'Copied to every day',
  'hours.saved': 'Hours saved',
  'hours.invalid': 'Closing time must be after opening time.',
  'hours.mon': 'Monday',
  'hours.tue': 'Tuesday',
  'hours.wed': 'Wednesday',
  'hours.thu': 'Thursday',
  'hours.fri': 'Friday',
  'hours.sat': 'Saturday',
  'hours.sun': 'Sunday',
  'hours.monShort': 'Mon',
  'hours.tueShort': 'Tue',
  'hours.wedShort': 'Wed',
  'hours.thuShort': 'Thu',
  'hours.friShort': 'Fri',
  'hours.satShort': 'Sat',
  'hours.sunShort': 'Sun',

  // ── owner: settings ──────────────────────────────────────────
  'set.title': 'Settings',
  'set.autoConfirm': 'Confirm bookings automatically',
  'set.autoConfirmHint': 'Off means you accept each booking by hand.',
  'set.acceptsWalkins': 'Accept walk-ins',
  'set.acceptsWalkinsHint': 'Customers can join the queue without booking a time.',
  'set.slotStep': 'Booking times every',
  'set.slotStepHint': 'Slots appear on this rhythm — 15 means 10:00, 10:15, 10:30.',
  'set.buffer': 'Break after each customer',
  'set.bufferHint': 'Cleaning and setup time. Added to every booking.',
  'set.minLead': 'Least notice for a booking',
  'set.minLeadHint': 'Nobody can book a time closer than this.',
  'set.minutes': 'minutes',
  'set.cover': 'Cover photo',
  'set.coverHint': 'A wide photo of the shop front. Shown at the top of your page.',
  'set.coverUrl': 'Photo URL',
  // Rejected at the form because next/image throws at render for an unlisted
  // host — which would take the public salon page down, not just the image.
  'set.coverHostInvalid': 'That photo host is not supported. Use an Unsplash link.',
  'set.details': 'Salon details',
  'set.danger': 'Visibility',
  'set.saved': 'Settings saved',

  // ── admin ────────────────────────────────────────────────────
  'admin.title': 'Salons',
  'admin.pending': 'Waiting for review ({n})',
  'admin.active': 'Live ({n})',
  'admin.other': 'Draft and suspended ({n})',
  'admin.approve': 'Approve',
  'admin.suspend': 'Suspend',
  'admin.restore': 'Restore',
  'admin.approved': 'Salon is live',
  'admin.suspended': 'Salon suspended',
  'admin.restored': 'Salon is live again',
  'admin.approveTitle': 'Approve this salon?',
  'admin.approveBody': 'Customers will be able to find it and book straight away.',
  'admin.suspendTitle': 'Suspend this salon?',
  'admin.suspendBody': 'It disappears from search immediately. Existing bookings are kept.',
  'admin.empty': 'Nothing to review.',
  'admin.owner': 'Owner: {name}',
  'admin.forbidden': 'Admins only.',

  // ── shared errors / empty states (§9) ────────────────────────
  'err.generic': 'That did not work. Try again.',
  'err.network': 'No connection. Check your internet and try again.',
  'err.notFound': 'We could not find that.',
  'err.forbidden': 'That is not yours to change.',
  'err.unauthorised': 'Log in to continue.',
  'err.validation': 'Check the highlighted fields.',
  'err.conflict': 'Someone changed that a moment ago. Refresh and try again.',
  'err.slotTaken': 'That slot just got taken.',
  'err.rateLimited': 'Too many tries. Wait a minute.',
  'err.serverTitle': 'Something broke on our side',
  'err.serverBody': 'It is logged. Try again, or go back to the wait board.',
  'err.notFoundTitle': 'That page is not here',
  'err.notFoundBody': 'The link may be old, or the salon may have been removed.',
  'err.goHome': 'Go to the wait board',

  'empty.loading': 'Loading',

  // ── time / units ─────────────────────────────────────────────
  'time.minShort': '{n}m',
  'time.hourShort': '{n}h',
  'time.hourMin': '{h}h {m}m',
  'time.dayShort': '{n}d',
  'time.now': 'now',
  'time.metres': '{n} m',
  'time.km': '{n} km',

  /* ── owner (agent: owner) ── */

  // owner: board chrome
  'owner.boardServing': 'Serving now',
  'owner.boardDone': 'Done today',
  'owner.boardTaken': 'Taken today',
  'owner.refresh': 'Refresh',

  // owner: services — the Bangla name, gap #3
  'svc.nameBnPlaceholder': 'চুল কাটা',
  'svc.nameBnHint': 'Shown to customers reading Bangla. Leave it empty to use the English name.',

  // owner: cover photo
  'set.coverPreview': 'Cover preview',
  'set.coverRemove': 'Remove photo',
  'set.coverEmpty': 'No cover yet — your page shows a plain header.',
  'set.coverHosts': 'Paste a link from images.unsplash.com or a Vercel Blob upload.',
  'set.coverBadUrl': 'That is not a full https:// link.',
  'set.coverBadHost': 'We cannot show that host yet. Use images.unsplash.com or a Vercel Blob link.',
  'set.coverFailed': 'That link did not load an image.',
  'set.coverWide': 'A wide photo works best — the header is 16:9.',

  // owner: breaks and time off — gap #4
  'blk.title': 'Breaks & time off',
  'blk.body':
    'Blocked time disappears from booking. Your opening hours stay exactly as they are.',
  'blk.add': 'Add a break',
  'blk.upcoming': 'Coming up ({n})',
  'blk.empty': 'No breaks coming up.',
  'blk.date': 'Date',
  'blk.from': 'From',
  'blk.to': 'To',
  'blk.allDay': 'All day',
  'blk.chair': 'Applies to',
  'blk.allChairs': 'The whole salon',
  'blk.wholeSalon': 'Whole salon',
  'blk.reason': 'Reason',
  'blk.reasonLunch': 'Lunch',
  'blk.reasonBreak': 'Break',
  'blk.reasonLeave': 'Leave',
  'blk.reasonMaintenance': 'Machine down',
  'blk.reasonOther': 'Something else',
  'blk.note': 'What to call it',
  'blk.notePlaceholder': 'Jumma prayer',
  'blk.added': 'Break added',
  'blk.removed': 'Break removed',
  'blk.remove': 'Remove',
  'blk.removeLabel': 'Remove {reason} on {date}',
  'blk.allDayRange': 'All day',
  'blk.badRange': 'The end time has to be different from the start.',
  'blk.badDate': 'Pick today or a later date.',
  'blk.badStaff': 'That chair is not on this salon.',
  'blk.conflict': '{n} booking already sits in that time. Move or cancel it.',
  'blk.conflictPlural': '{n} bookings already sit in that time. Move or cancel them.',

  /* ── customer (agent: customer) ── */

  // tab bar and header — short enough that four tabs fit at 360px
  'nav.nearMe': 'Near me',
  'nav.bookings': 'Bookings',
  'nav.alerts': 'Alerts',
  'nav.profile': 'Profile',
  'nav.unread': 'Notifications, {n} unread',

  // wait board
  'home.openHead': 'Open now',
  'home.showClosed': 'Show',
  'home.hideClosed': 'Hide',
  'home.sortLabel': 'Sort the board',
  'home.radiusLabel': 'How far to look',
  'home.coverAlt': 'Inside {salon}',

  // salon page
  'salon.servicesLead': 'Pick what you need. The total adds up as you go.',
  'salon.backToBoard': 'Back to the board',
  'salon.detailsHead': 'Salon details',

  // booking flow
  'book.stepShort1': 'Services',
  'book.stepShort2': 'Time',
  'book.stepShort3': 'Confirm',
  'book.chosenTime': 'Chosen time',
  'book.pickTimeHint': 'Times are the salon’s local clock.',

  // live ticket
  'ticket.turnBody': 'Walk in and show this number.',
  'ticket.liveLabel': 'Updating live',

  // list screens
  'bookings.lead': 'Every serial you have taken, newest first.',
  'notif.lead': 'Booking updates and turn alerts.',
  'profile.lead': 'Your account, and how the app talks to you.',

  // route-level failures — what broke, and the way back
  'err.retryBody': 'Check your connection, then try again.',
  'err.customerTitle': 'Could not load this screen',
  'err.salonTitle': 'Could not load this salon',
  'err.bookTitle': 'Could not load booking times',
  'err.ticketTitle': 'Could not load your serial',
  'err.bookingsTitle': 'Could not load your bookings',
  'err.profileTitle': 'Could not load your profile',
  'err.notifTitle': 'Could not load notifications',

  /* ── admin (agent: admin) ── */

  // chrome
  'admin.navSalons': 'Salons',
  'admin.navUsers': 'Users',
  'admin.usersTitle': 'Users',
  'admin.salonsLead': 'Approve, suspend and read every shop on the board.',
  'admin.usersLead': 'Who is on the platform, and what they are allowed to do.',
  'admin.loadFailed': 'Could not read that list.',
  'admin.loadFailedBody': 'It is logged. Try again in a moment.',

  // list: search, filter, paging
  'admin.searchSalons': 'Search a salon, an area or an owner email',
  'admin.searchUsers': 'Search a name, an email or a phone',
  'admin.searchAction': 'Search',
  'admin.clearSearch': 'Clear',
  'admin.statusAll': 'All',
  'admin.statusDraft': 'Draft',
  'admin.statusPending': 'Waiting',
  'admin.statusActive': 'Live',
  'admin.statusSuspended': 'Suspended',
  'admin.roleAll': 'Everyone',
  'admin.countSalons': 'salons',
  'admin.countUsers': 'users',
  'admin.pageOf': 'Page {page} of {pages}',
  'admin.prevPage': 'Previous',
  'admin.nextPage': 'Next',
  'admin.noMatch': 'Nothing matches that.',
  'admin.noMatchBody': 'Try a shorter search, or set the filter back to All.',
  'admin.review': 'Review',
  'admin.openSalon': 'Open {name}',

  // salon detail
  'admin.backToSalons': 'All salons',
  'admin.salonNotFound': 'That salon is not here.',
  'admin.salonNotFoundBody': 'It may have been removed. Go back to the list.',
  'admin.coverAlt': 'Shop front of {name}',
  'admin.noCover': 'No cover photo. The salon page opens on a plain panel.',
  'admin.contactHead': 'Owner and contact',
  'admin.ownerEmail': 'Owner email',
  'admin.ownerPhone': 'Owner phone',
  'admin.shopPhone': 'Shop phone',
  'admin.addressHead': 'Address',
  'admin.notSet': 'Not set',
  'admin.locationHead': 'On the map',
  'admin.noPin': 'No pin dropped. Customers will never see a distance for this salon.',
  'admin.checklistHead': 'Ready to go live',
  'admin.checkDone': 'Done',
  'admin.checkMissing': 'Missing',
  'admin.rulesHead': 'Booking rules',
  'admin.autoConfirmOn': 'Confirms bookings automatically',
  'admin.autoConfirmOff': 'Accepts each booking by hand',
  'admin.slotStep': 'Slots every {n} min',
  'admin.buffer': 'Break of {n} min after each customer',
  'admin.minLead': 'Needs {n} min notice',
  'admin.switchOn': 'Owner switch is on',
  'admin.switchOff': 'Owner switch is off',
  'admin.noServices': 'No services listed — nothing is bookable.',
  'admin.noChairs': 'No chairs listed — nothing is bookable.',
  'admin.hiddenServices': '{n} hidden from customers',
  'admin.createdAt': 'Created {date}',
  'admin.updatedAt': 'Last change {date}',
  'admin.historyHead': 'Moderation history',
  'admin.historyNote':
    'Read back from the notices sent to the owner. There is no separate audit log yet.',
  'admin.historyEmpty': 'No decision has been made on this salon yet.',

  // decisions
  'admin.decisionHead': 'Decision',
  'admin.reject': 'Send back to draft',
  'admin.rejectTitle': 'Send this salon back to draft?',
  'admin.rejectBody':
    'The owner reads your reason, fixes it and submits again. Customers never saw it.',
  'admin.rejected': 'Sent back to draft',
  'admin.restoreTitle': 'Put this salon back on the board?',
  'admin.restoreBody': 'Customers can find it and book again straight away.',
  'admin.reasonLabel': 'Reason the owner will read',
  'admin.reasonPlaceholder': 'No chairs listed, and the pin is on the wrong street.',
  'admin.reasonOptional': 'Reason (optional). The owner reads this.',
  'admin.reasonRequired': 'Write a short reason — it is all the owner gets.',
  'admin.reasonPrefix': 'Reason: {reason}',
  'admin.draftNote':
    'A draft belongs to the owner. There is nothing to decide until they submit it for review.',
  'admin.rejectedTitle': 'Salon sent back to draft',

  // users
  'admin.usersEmpty': 'No users match that.',
  'admin.userSalons': 'Salons',
  'admin.joined': 'Joined {date}',
  'admin.you': 'You',
  'admin.noPhone': 'No phone',
  'admin.manageUser': 'Manage {name}',
  'admin.makeOwner': 'Make salon owner',
  'admin.makeCustomer': 'Make customer',
  'admin.makeOwnerTitle': 'Make this person a salon owner?',
  'admin.makeOwnerBody':
    'They get the salon dashboard and can set up a shop. Nothing goes live until you approve it.',
  'admin.makeCustomerTitle': 'Make this person a customer?',
  'admin.makeCustomerBody':
    'They lose the salon dashboard. Their bookings and reviews are untouched.',
  'admin.roleChanged': 'Role changed',
  'admin.roleChangedTitle': 'Your account type changed',
  'admin.selfLocked': 'You cannot change your own account here. Ask another admin.',
  'admin.adminLocked': 'Admin accounts are made and unmade in the database, never in the browser.',
  'admin.ownsSalons':
    'This person still owns a salon. Changing the role does not take it away — suspend the salon first.',
  'admin.signOut': 'Sign out everywhere',
  'admin.signOutTitle': 'End every session for this person?',
  'admin.signOutBody':
    'They are signed out on every device. They can sign in again with the same password.',
  'admin.signedOut': 'Signed out everywhere',
  'admin.noSessions': 'They were not signed in anywhere.',

  /* ── marketing/auth (agent: marketing) ── */

  // shell
  'mk.skipToContent': 'Skip to content',
  'mk.backToSite': 'Back to the front page',

  // hero
  'mk.eyebrow': 'Live wait board · Bangladesh',
  'mk.heroTitleA': 'See the wait',
  'mk.heroTitleB': 'before you leave home',
  'mk.heroLead':
    'NextChair is a live wait board for salons and barbers. Open it, see who has a free chair right now, and take a serial before you walk over.',
  'mk.ctaSecondary': 'See how it works',
  'mk.heroNote': 'Free to use. No card, no online payment.',

  // the example board in the hero
  'mk.demoEyebrow': 'Example board',
  'mk.demoLive': 'Updating',
  'mk.demoNote': 'Example numbers on an invented board. They belong to no real shop.',
  'mk.demoRow1': 'Barber shop · 400 m away',
  'mk.demoRow2': 'Salon · 1.2 km away',
  'mk.demoRow3': 'Barber shop · 2.1 km away',
  'mk.demoServingLabel': 'The serial in the chair right now',

  // honest product stats
  'mk.statRefreshSuffix': 's',
  'mk.statRefreshLabel': 'between live updates',
  'mk.statCommissionSuffix': '%',
  'mk.statCommissionLabel': 'commission, ever',
  'mk.statButtonsLabel': 'buttons run a shop day',

  // how it works
  'mk.howEyebrow': 'Three steps',
  'mk.howLead': 'From opening the app to sitting down, there is nothing else to learn.',

  // for customers
  'mk.customersEyebrow': 'For customers',
  'mk.customersTitle': 'The board tells you the truth',
  'mk.customersBody':
    'Salons are ranked by how soon you would be done — travel time plus the queue — not by who paid to sit at the top. A shop that is closed says closed.',
  'mk.customerPoint1': 'Sorted by soonest, never by advertising',
  'mk.customerPoint2': 'Your serial keeps updating while you walk over',
  'mk.customerPoint3': 'Bangla or English, with Bangla numerals on your ticket',
  'mk.customerPoint4': 'Built to load on a slow connection',

  // for owners
  'mk.ownersEyebrow': 'For salon owners',
  'mk.ownersTitle': 'Two buttons run your day',
  'mk.ownerPoint1': 'Tap Start when the customer sits, Done when they get up',
  'mk.ownerPoint2': 'Your wait time stays honest without anyone typing it',
  'mk.ownerPoint3': 'Walk-ins and bookings share one queue',
  'mk.ownerPoint4': 'Set services, prices and hours once',
  'mk.ownersFootnote': 'Listing is free. We take nothing from what you earn.',

  // photography
  'mk.galleryEyebrow': 'Real shops',
  'mk.galleryTitle': 'Built for the chair, not the boardroom',
  'mk.galleryBody':
    'Neighbourhood barbers and salons — the shops people already walk to, with the queue they already keep in their head.',

  // the honest scope note
  'mk.honestEyebrow': 'Straight answer',
  'mk.honestTitle': 'Cash at the shop. No commission.',
  'mk.honestBody':
    'You pay the barber in cash, at the chair, the same as always. NextChair takes nothing from the shop and nothing from you, and there is no online payment to go wrong.',
  'mk.honestPoint1': 'No card details, ever',
  'mk.honestPoint2': 'No fee on a haircut',
  'mk.honestPoint3': 'No paid placement on the board',

  // closing call to action
  'mk.closeTitle': 'Find a free chair near you',
  'mk.closeBody':
    'Make an account, see the waits near you, and take a serial before you leave the house.',

  // footer
  'mk.footerRights': '© {year} NextChair. Made in Dhaka.',
  'mk.footerNav': 'On this page',
  'mk.footerAccount': 'Your account',

  // image alt text
  'mk.altHero': 'An empty barber chair facing a mirror in a small neighbourhood salon',
  'mk.altCustomers': "A barber trimming a seated customer's hair with clippers",
  'mk.altOwners': 'A barber shop counter with clippers, combs and a wall of mirrors',
  'mk.altGallery1': 'A row of styling chairs along a mirrored salon wall',
  'mk.altGallery2': 'Scissors, combs and clippers laid out on a barber station',
  'mk.altGallery3': 'A barber shaving a customer with a straight razor',
  'mk.altGallery4': 'The lit shopfront of a small barber shop in the evening',
  'mk.altAuthCustomer': 'A stylist finishing a cut in a bright neighbourhood salon',
  'mk.altAuthOwner': 'A salon owner behind the counter of their own shop',

  // auth — the side panel
  'mk.authCustomerEyebrow': 'Customer account',
  'mk.authOwnerEyebrow': 'Owner account',
  'mk.authCustomerPanelTitle': 'A free chair, without the guessing',
  'mk.authCustomerPanelBody':
    'One account keeps your serial on every device and your bookings in one place.',
  'mk.authCustomerPoint1': 'See live waits near you',
  'mk.authCustomerPoint2': 'Keep your serial while you walk over',
  'mk.authCustomerPoint3': 'Pay at the shop, in cash',
  'mk.authOwnerPanelTitle': 'Put your shop on the board',
  'mk.authOwnerPanelBody':
    'Set your chairs, services and hours once. After that the day is Start and Done.',
  'mk.authOwnerPoint1': 'Free to list, no commission',
  'mk.authOwnerPoint2': 'Walk-ins and bookings in one queue',
  'mk.authOwnerPoint3': 'Customers stop calling to ask the wait',
  'mk.authOwnerSwitch': 'Looking for a haircut instead?',
  'mk.authCustomerSwitch': 'Own a salon?',

  // error / not-found screens
  'mk.notFoundEyebrow': 'Page not found',
  'mk.errorEyebrow': 'Something broke',
  'mk.errorDigest': 'Reference {id}',

  /* ── backend/notifications (agent: backend) ── */
  // Written into `notifications.title` / `.body` as PLAIN TEXT at the moment the
  // event happens, in English. A stored notification is never re-translated:
  // re-reading it through the dictionary would let a later copy edit rewrite
  // what a customer was told last month.
  'notify.confirmed.title': 'Booking confirmed',
  'notify.confirmed.body': '{salon} confirmed your booking. Your serial is {serial}.',
  'notify.rejected.title': 'Booking not accepted',
  'notify.rejected.body':
    '{salon} could not take serial {serial}. Nothing was charged — try another time or another salon.',
  'notify.cancelled.title': 'Booking cancelled',
  'notify.cancelled.body':
    '{salon} cancelled serial {serial}. Call the shop if you need another time.',
  'notify.yourTurn.title': 'Your chair is ready',
  'notify.yourTurn.body': '{salon} has called serial {serial}. Go straight to the chair.',

  /* ── desktop polish (agent: polish) ── */

  // admin console shell
  'polish.adminSection': 'Moderation',
  'polish.adminAccount': 'Signed in as',
  'polish.pendingBadge': '{n} waiting for a decision',

  // admin toolbar
  'polish.toolbarFilter': 'Filter',
  'polish.showing': 'Showing {from}–{to} of {total}',
  'polish.showingNone': 'Nothing on this page',
  'polish.pagination': 'Pages',

  // admin data table
  'polish.tableSalons': 'Salons',
  'polish.tableUsers': 'Users',
  'polish.colSalon': 'Salon',
  'polish.colOwner': 'Owner',
  'polish.colServices': 'Services',
  'polish.colChairs': 'Chairs',
  'polish.colPin': 'Map pin',
  'polish.colStatus': 'Status',
  'polish.colName': 'Name',
  'polish.colEmail': 'Email',
  'polish.colPhone': 'Phone',
  'polish.colSalonsOwned': 'Salons',
  'polish.colJoined': 'Joined',
  'polish.colRole': 'Role',
  'polish.colActions': 'Actions',
  'polish.sortedAscending': 'Sorted by {column}, low to high',
  'polish.sortedDescending': 'Sorted by {column}, high to low',
  'polish.pinDropped': 'Dropped',

  // admin salon detail
  'polish.detailShop': 'The shop',

  /* ── owner desktop (agent: own-desktop) ── */

  // the persistent sidebar
  'owner.navAria': 'Dashboard sections',
  'owner.publicPage': 'View public page',

  // the day grid
  'owner.calendarNow': 'Now',
  'owner.calendarTime': 'Time',
  'owner.calendarGrid': 'Day grid, one column per chair',
  'owner.calendarOpen': 'Open {name}, {time}',

  // desktop column headers
  'svc.actions': 'Actions',
  'hours.day': 'Day',

  /* ── customer desktop (agent: cust-desktop) ── */

  // the persistent left rail that replaces the phone tab bar from `lg` up
  'cust.menu': 'Main menu',
  'cust.account': 'Your account',
  'cust.unreadPill': '{n} new',

  // wait board
  'cust.boardLead': 'Live waits, updated every twenty seconds.',
  'cust.filters': 'Filters',
  'cust.openSummary': '{n} salons open near you',
  'cust.openSummaryOne': '1 salon open near you',
  'cust.mapPane': 'Salons on a map',

  // the sticky booking panel on /salon/[slug]
  'cust.panelTitle': 'Your visit',
  'cust.panelEmpty': 'Pick a service and the total adds up here.',
  'cust.panelCta': 'Pick a time',
  'cust.noMap': 'This salon has not dropped a map pin yet.',

  // the running summary on /salon/[slug]/book
  'cust.bookSummary': 'Your booking',
  'cust.bookNoServices': 'No services picked yet.',
  'cust.bookNoTime': 'No time picked yet.',

  // /notifications aside
  'cust.alertsUnread': '{n} unread',
  'cust.alertsAllRead': 'All caught up',
  'cust.alertsAboutTitle': 'About alerts',
  'cust.alertsAboutBody':
    'Turn alerts and booking updates land here. Opening one takes you straight to the serial it belongs to.',

  // /profile column heads
  'cust.profileYou': 'You',
  'cust.profileSettings': 'Settings',

  /* ── profile (agent: profile) ── */

  // identity plate
  'profile.memberSince': 'Joined',
  'profile.memberSinceShort': 'With NextChair since {date}',
  'profile.emailLocked': 'This is your sign-in. It cannot be changed here.',
  'profile.notSet': 'Not set',

  // activity — every number is a row that exists
  'profile.activity': 'Your activity',
  'profile.activityLead': 'Counted from your own bookings and reviews.',
  'profile.activityEmpty': 'No visits yet. Book a chair and your history starts here.',
  'profile.findChair': 'Find a chair',
  'profile.statVisits': 'Visits done',
  'profile.statBookings': 'Bookings made',
  'profile.statUpcoming': 'Coming up',
  'profile.statSalons': 'Salons visited',
  'profile.statReviews': 'Reviews left',
  'profile.statSpent': 'Spent',

  // name and phone
  'profile.details': 'Your details',
  'profile.detailsLead': 'The name and number the salon sees on your booking.',
  'profile.unsaved': 'Not saved yet',

  // password
  'profile.password': 'Password',
  'profile.passwordLead': 'Used with your email to sign in.',
  'profile.passwordIdle': 'Change it if you have shared it with anyone.',
  'profile.changePassword': 'Change password',
  'profile.currentPassword': 'Current password',
  'profile.newPassword': 'New password',
  'profile.confirmPassword': 'New password again',
  'profile.pwRule': 'Between {min} and {max} characters.',
  'profile.pwShow': 'Show',
  'profile.pwHide': 'Hide',
  'profile.pwSignOutOthers': 'Also sign out my other devices',
  'profile.pwChanged': 'Password changed',
  'profile.pwChangedAndSignedOut': 'Password changed. {n} other devices signed out.',
  'profile.pwWrong': 'That is not your current password.',
  'profile.pwMismatch': 'The two new passwords are not the same.',
  'profile.pwSame': 'The new password is the same as the old one.',
  'profile.pwNoCredential':
    'This account does not sign in with a password, so there is nothing to change here.',

  // signed-in devices
  'profile.devices': 'Signed-in devices',
  'profile.devicesLead': 'Every phone and computer signed in to this account.',
  'profile.deviceOn': '{browser} on {platform}',
  'profile.deviceUnknown': 'Unknown device',
  'profile.thisDevice': 'This one',
  'profile.deviceSeen': 'Last used {when}',
  'profile.deviceSince': 'Signed in {when}',
  'profile.deviceSinceIp': 'Signed in {when} · {ip}',
  'profile.signOutDevice': 'Sign out',
  'profile.signOutDeviceTitle': 'Sign this device out?',
  'profile.signOutDeviceBody':
    '{device} will have to sign in again. Nothing else about your account changes.',
  'profile.deviceRevoked': 'Device signed out',
  'profile.deviceIsThisOne': 'That is the device you are on. Use Log out for this one.',
  'profile.signOutOthers': 'Sign out everywhere else',
  'profile.signOutOthersTitle': 'Sign out every other device?',
  'profile.signOutOthersBody':
    'Every other phone and computer will have to sign in again. This one stays signed in.',
  'profile.signedOutNone': 'No other device was signed in.',
  'profile.signedOutOne': '1 other device signed out.',
  'profile.signedOutMany': '{n} other devices signed out.',
  'profile.devicesOnlyThis': 'This is the only device signed in.',
  'profile.devicesCaveat':
    'A device that has just been signed out can take up to five minutes to notice.',

  // preferences
  'profile.preferences': 'Preferences',
  'profile.preferencesLead': 'How the wait board opens for you.',
  'profile.languageHint': 'Follows your account to every device.',
  'profile.defaultRadius': 'How far to look',
  'profile.defaultRadiusHint': 'Where the board starts. You can still widen it there.',
  'profile.rememberedArea': 'Remembered area',
  'profile.rememberedAreaHint': 'The board opens here until you change it.',
  'profile.areaNone': 'Not set yet',
  'profile.areaUnnamed': 'Somewhere we cannot name',
  'profile.areaFromDevice': 'from your device',
  'profile.areaPick': 'Pick an area',
  'profile.areaForget': 'Forget',
  'profile.areaForgotten': 'Area forgotten',
  'profile.deviceOnly': 'Saved on this device only.',

  // shortcuts
  'profile.shortcuts': 'Go to',
  'profile.myBookings': 'My bookings',

  // danger zone
  'profile.danger': 'Delete account',
  'profile.dangerLead': 'This cannot be undone.',
  'profile.deleteAccount': 'Delete my account',
  'profile.deleteWhatGoes':
    'Your sign-in, the name and number on this account, your alerts and every signed-in device are removed for good.',
  'profile.deleteWhatStays':
    'The salon keeps its own record of visits you already had — the date, the serial, the services and what they cost, and the name and number you gave the shop at the time. That record belongs to the salon and must not change after the fact.',
  'profile.deleteTitle': 'Delete this account?',
  'profile.deleteConfirmLabel': 'Type {email} to confirm',
  'profile.deleteMismatch': 'That does not match your email address.',
  'profile.deleteConfirm': 'Delete for good',
  'profile.deleted': 'Your account is deleted.',
  'profile.deleteBlockedOwner':
    'This account owns a salon. Deleting it would take the salon, its chairs and its whole history with it, so an admin has to handle this one.',
  'profile.deleteBlockedUpcoming':
    'A chair is still being held for you. Cancel that booking first, then come back.',

  /* ── profile v2 (agent: prof2) ── */

  // hero — a real hello, and one line under it that is true about this person
  'profile.greetMorning': 'Good morning, {name}',
  'profile.greetAfternoon': 'Good afternoon, {name}',
  'profile.greetEvening': 'Good evening, {name}',
  'profile.greetNight': 'Still up, {name}?',
  'profile.heroNew': 'You joined in {date}. Book a chair and your history starts right here.',
  'profile.heroVisitsOne': 'One visit since you joined in {date}.',
  'profile.heroVisitsMany': '{n} visits since you joined in {date}.',
  'profile.heroOwner': 'Running {salon} here since {date}.',
  'profile.heroOwnerNoSalon': 'You joined in {date}. Your salon is not on the board yet.',
  'profile.heroAdmin': 'Looking after NextChair since {date}.',
  'profile.heroUpcomingOne': 'One booking coming up',
  'profile.heroUpcomingMany': '{n} bookings coming up',

  // the owner's own shop, acknowledged by name
  'profile.ownerBand': 'Your salon',
  'profile.ownerOpen': 'Open now',
  'profile.ownerClosed': 'Closed right now',
  'profile.ownerDraft': 'Not published yet',
  'profile.ownerPending': 'Waiting for review',
  'profile.ownerSuspended': 'Suspended',
  'profile.ownerTodayNone': 'Nothing on the board today yet.',
  'profile.ownerTodayOne': 'One person on the board today.',
  'profile.ownerTodayMany': '{n} people on the board today.',
  'profile.ownerOpenBoard': 'Open today’s board',
  'profile.ownerSalonSettings': 'Salon settings',
  'profile.ownerNoSalon': 'No salon set up yet',
  'profile.ownerNoSalonLead':
    'Add your shop, your chairs and your hours, and it goes on the board.',
  'profile.ownerSetUp': 'Set up my salon',

  // the admin's remit
  'profile.adminBand': 'Your remit',
  'profile.adminBandTitle': 'You look after NextChair',
  'profile.adminBandLead': 'Every salon, every owner, and everyone booking a chair.',
  'profile.adminStatLive': 'Live salons',
  'profile.adminStatWaiting': 'Waiting for review',
  'profile.adminStatPeople': 'People',
  'profile.adminGoSalons': 'Review salons',
  'profile.adminGoUsers': 'Find a person',

  // serial stubs from visits that already happened
  'profile.recent': 'Your last few chairs',
  'profile.recentLead': 'Serial numbers you actually sat for.',
  'profile.recentSerial': 'Serial',
  'profile.recentAll': 'See every booking',

  // softened connective copy
  'profile.activityV2': 'Your visits so far',
  'profile.activityLeadV2': 'Every number here comes from a chair you actually sat in.',
  'profile.shortcutsV2': 'Jump to',
  'profile.myBookingsHint': 'Serials, upcoming and past',
  'profile.alertsHint': 'What the salon told you',
  'profile.emailRow': 'Sign-in email',
  'profile.logoutHint': 'This device only. Your other devices stay signed in.',
  'profile.settingsLead': 'The quieter half — how the app behaves, and who is signed in.',

  // the quiet tier — collapsed by default, read without opening
  'profile.tierSecurity': 'Account and security',
  'profile.tierSecurityLead': 'The parts you only need now and then.',
  'profile.devicesCountMany': 'Signed in on {n} devices',
  'profile.devicesHere': '{device}, here',
  'profile.deviceSeenIp': 'Last used {when} · {ip}',
} as const

export type Dict = Record<keyof typeof en, string>
export type MessageKey = keyof typeof en
