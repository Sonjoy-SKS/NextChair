import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/auth/AuthCard'
import { LoginForm } from '@/components/auth/LoginForm'
import { getSessionUser, homePathForRole } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'
import type { Role } from '@/lib/db/schema'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('auth.login') }
}

type SearchParams = { next?: string | string[] }

/** `?next=` is set by middleware.ts. Only a path on this site is ever followed —
    `//evil.example` is another origin wearing a path's clothes. */
function safeNext(params: SearchParams): string | undefined {
  const raw = Array.isArray(params.next) ? params.next[0] : params.next
  if (!raw || !raw.startsWith('/') || raw.startsWith('//')) return undefined
  return raw
}

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const next = safeNext(params)
  const t = await getT()

  // Already signed in: a login form would be a dead end, so go where they belong.
  const user = await getSessionUser()
  if (user) {
    const role: Role =
      user.role === 'owner' || user.role === 'admin' ? user.role : 'customer'
    redirect(next ?? homePathForRole(role))
  }

  return (
    <AuthCard
      brand={t('app.name')}
      title={t('auth.login')}
      subtitle={t('mk.authCustomerPanelBody')}
      backLabel={t('mk.backToSite')}
      panelTitle={t('mk.authCustomerPanelTitle')}
      panelBody={t('mk.authCustomerPanelBody')}
      panelPoints={[
        t('mk.authCustomerPoint1'),
        t('mk.authCustomerPoint2'),
        t('mk.authCustomerPoint3'),
      ]}
      image={{
        src: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=1000&q=70',
        alt: t('mk.altAuthCustomer'),
      }}
      panelFootnote={t('marketing.honest')}
      footer={
        <p className="t-body text-slate">
          {t('auth.noAccount')}{' '}
          <Link
            href={next ? `/signup?next=${encodeURIComponent(next)}` : '/signup'}
            className="font-medium text-enamel-ink underline underline-offset-4 hover:text-ink"
          >
            {t('auth.signup')}
          </Link>
        </p>
      }
    >
      <LoginForm next={next} />
    </AuthCard>
  )
}
