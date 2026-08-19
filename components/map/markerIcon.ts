import L from 'leaflet'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

/**
 * Points Leaflet's default marker at the bundled PNGs. Call once, from any
 * module that renders a `<Marker>` without an explicit `icon`.
 *
 * ── Why this exists at all ──────────────────────────────────────────────
 * Leaflet builds its icon URLs by reading the path of its own stylesheet and
 * guessing the images sit next to it. A bundler rewrites those files to hashed
 * names, so the guess is wrong and the marker 404s. Deleting `_getIconUrl` and
 * supplying the URLs directly is the standard fix.
 *
 * ── Why the `assetUrl` indirection ─────────────────────────────────────
 * This is the part that actually broke, and it broke in a way no server-side
 * check could catch.
 *
 * `next/image` types a static image import as `StaticImageData` — an object
 * with `.src`. Under Turbopack it is emitted as a PLAIN STRING instead:
 *
 *     e.q("/_next/static/media/marker-icon.1le94j_pe.png")
 *
 * So `markerIcon.src` was `undefined`, `mergeOptions` stored `iconUrl:
 * undefined`, and the first `<Marker>` render threw
 *
 *     Error: iconUrl not set in Icon options (see the docs).
 *
 * TypeScript could not see it — `next-env.d.ts` declares the import as an
 * object, so `.src` typechecks. And the server could not see it either: both
 * maps are `dynamic(..., { ssr: false })`, so the throw happens only in a real
 * browser, where it took out the whole surrounding route via its error
 * boundary. `/dashboard/settings` returned HTTP 200 the entire time it was
 * broken, because the error boundary is what rendered.
 *
 * Accepting both shapes is correct regardless of which one the bundler picks,
 * and cannot regress if that changes again.
 */
function assetUrl(asset: string | { src: string }): string {
  return typeof asset === 'string' ? asset : asset.src
}

let patched = false

export function patchDefaultIcon(): void {
  if (patched) return
  patched = true

  delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl

  L.Icon.Default.mergeOptions({
    iconRetinaUrl: assetUrl(markerIcon2x),
    iconUrl: assetUrl(markerIcon),
    shadowUrl: assetUrl(markerShadow),
  })
}
