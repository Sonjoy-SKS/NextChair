/**
 * The single source of truth for which hosts may serve an image.
 *
 * This module is imported by BOTH `next.config.ts` (to build `images.
 * remotePatterns`) and `lib/validation/salon.ts` (to reject a bad cover URL
 * before it is ever stored). That sharing is the whole point.
 *
 * Why it matters: `next/image` throws at RENDER time for a host that is not in
 * `remotePatterns`. Cover images are rendered on the public salon page, so an
 * owner pasting a Facebook or Google Drive link — the two most likely things a
 * shop owner has a link to — used to pass `z.url()`, get stored, and then take
 * the entire salon page down with a 500 for every visitor. The owner had no way
 * to know, because the field accepted their input.
 *
 * Keep this list free of imports so `next.config.ts` can load it cheaply.
 */

export type ImageHost = {
  /** Matches `next/image`'s `remotePatterns.hostname`, so `**.` is a subdomain wildcard. */
  hostname: string
  /** Shown to the owner when their URL is rejected. */
  label: string
}

export const IMAGE_HOSTS: readonly ImageHost[] = [
  { hostname: 'images.unsplash.com', label: 'Unsplash' },
  { hostname: '**.public.blob.vercel-storage.com', label: 'Vercel Blob' },
] as const

/** `**.example.com` matches any subdomain of example.com, and nothing else. */
function hostnameMatches(pattern: string, hostname: string): boolean {
  if (pattern.startsWith('**.')) {
    const suffix = pattern.slice(2) // keep the leading dot: ".example.com"
    return hostname.endsWith(suffix)
  }
  return pattern === hostname
}

/**
 * True when `next/image` will accept this URL at render time.
 *
 * Anything that is not a parseable absolute https URL is false — including
 * relative paths, which `next/image` handles but which an owner pasting a
 * "cover image link" never means.
 */
export function isAllowedImageUrl(value: string): boolean {
  let url: URL
  try {
    url = new URL(value)
  } catch {
    return false
  }
  if (url.protocol !== 'https:') return false
  return IMAGE_HOSTS.some((host) => hostnameMatches(host.hostname, url.hostname))
}

/** For `next.config.ts`. */
export const remoteImagePatterns = IMAGE_HOSTS.map((host) => ({
  protocol: 'https' as const,
  hostname: host.hostname,
}))
