import Image from 'next/image'
import { isAllowedImageUrl } from '@/lib/image-hosts'
import { cn } from '@/lib/utils'

/**
 * The face on a chair.
 *
 * Two things this has to survive, because both are the normal case rather than
 * the edge case:
 *
 * 1. **No photo.** Most shops will never upload one, so the initials fallback is
 *    what this component mostly renders. It is designed first, not bolted on.
 * 2. **A photo from a host `next/image` will not serve.** `remotePatterns` is
 *    enforced at RENDER time — an unlisted host throws and takes the whole page
 *    down, not just the image. `staff.avatarUrl` has no host validation on the
 *    write side (there is no UI to set it yet), so this guards on the read side
 *    and quietly falls back rather than trusting the column.
 */
export function ChairAvatar({
  name,
  avatarUrl,
  size = 40,
  className,
}: {
  name: string
  avatarUrl: string | null
  /** Rendered box in px. Kept small — these sit in dense lists. */
  size?: number
  className?: string
}) {
  const safe = avatarUrl && isAllowedImageUrl(avatarUrl) ? avatarUrl : null

  const base = cn(
    'relative shrink-0 overflow-hidden rounded-full border border-line bg-mirror-deep',
    className,
  )

  if (!safe) {
    return (
      <span
        className={cn(base, 'grid place-items-center')}
        style={{ width: size, height: size }}
        aria-hidden
      >
        <span className="t-num text-slate" style={{ fontSize: Math.round(size * 0.34) }}>
          {initialsOf(name)}
        </span>
      </span>
    )
  }

  return (
    <span className={base} style={{ width: size, height: size }}>
      <Image
        src={safe}
        alt=""
        width={size}
        height={size}
        className="size-full object-cover"
        sizes={`${size}px`}
      />
    </span>
  )
}

/**
 * Up to two initials. Bangla and Latin names both work because this slices
 * grapheme-naively but only ever from the START of a word, where a combining
 * mark cannot lead.
 */
function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return [...words[0]].slice(0, 2).join('').toUpperCase()
  return (
    [...words[0]][0].toUpperCase() + [...words[words.length - 1]][0].toUpperCase()
  )
}
