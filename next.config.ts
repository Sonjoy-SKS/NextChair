import type { NextConfig } from 'next'
import { remoteImagePatterns } from './lib/image-hosts'

const nextConfig: NextConfig = {
  // `next dev` otherwise overwrites the repo's CLAUDE.md with its own generated
  // agent-rules file. CLAUDE.md here is the project's hand-written spec.
  agentRules: false,

  // PGlite ships a WASM binary and reads it off disk at runtime. Bundling it
  // breaks that lookup, so it stays external on the server.
  serverExternalPackages: ['@electric-sql/pglite'],

  // Shared with lib/validation/salon.ts so a cover URL that would crash
  // next/image at render time is rejected at the form instead. See lib/image-hosts.ts.
  images: {
    remotePatterns: remoteImagePatterns,
  },

  // Deliberately off. Turning it on rejects every computed href — `/salon/
  // ${slug}`, `/serial/${id}`, `/login?next=${path}` — none of which TypeScript
  // can narrow to a literal route. The only way through is an `as Route` cast at
  // each of the ~15 sites, which suppresses exactly the check the flag exists to
  // perform. Honest off beats decorative on.
  typedRoutes: false,
}

export default nextConfig
