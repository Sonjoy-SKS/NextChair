import { TicketSkeleton } from '@/components/common/Skeletons'

/**
 * The ticket's own skeleton already mirrors §5.4 — all this adds is the same
 * centred hero measure the loaded page uses, so the ticket does not jump from
 * full width to `max-w-2xl` the moment the data lands.
 */
export default function SerialLoading() {
  return (
    <div className="mx-auto w-full max-w-xl pt-4 lg:max-w-2xl lg:pt-14 lg:pb-10">
      <TicketSkeleton />
    </div>
  )
}
