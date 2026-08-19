import type { Metadata } from 'next'
import Link from 'next/link'
import { redirect } from 'next/navigation'
import { AuthCard } from '@/components/auth/AuthCard'
import { SignupForm } from '@/components/auth/SignupForm'
import { getSessionUser, homePathForRole } from '@/lib/auth/guards'
import { getT } from '@/lib/i18n/server'
import { signupRoleSchema } from '@/lib/validation/auth'
import type { Role } from '@/lib/db/schema'

export async function generateMetadata(): Promise<Metadata> {
  const t = await getT()
  return { title: t('auth.signup') }
}

type SearchParams = { as?: string | string[]; next?: string | string[] }

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value
}

export default async function SignupPage({
  searchParams,
}: {
  searchParams: Promise<SearchParams>
}) {
  const params = await searchParams
  const t = await getT()

  // `?as=owner` only preselects a card. The role itself is set server-side after
  // the account exists — see promoteToOwner() in lib/actions/auth.ts.
  const initialRole = signupRoleSchema.parse(first(params.as))
  const owner = initialRole === 'owner'

  const rawNext = first(params.next)
  const next = rawNext?.startsWith('/') && !rawNext.startsWith('//') ? rawNext : undefined

  const user = await getSessionUser()
  if (user) {
    const role: Role =
      user.role === 'owner' || user.role === 'admin' ? user.role : 'customer'
    redirect(next ?? homePathForRole(role))
  }

  // `?as=owner` has to look like a different door, not the same form with a
  // different heading — the two accounts are for two different jobs.
  return (
    <AuthCard
      tone={owner ? 'owner' : 'customer'}
      brand={t('app.name')}
      eyebrow={owner ? t('mk.authOwnerEyebrow') : t('mk.authCustomerEyebrow')}
      title={owner ? t('auth.signupOwner') : t('auth.signup')}
      subtitle={owner ? t('marketing.forOwnersBody') : t('marketing.lede')}
      backLabel={t('mk.backToSite')}
      panelTitle={owner ? t('mk.authOwnerPanelTitle') : t('mk.authCustomerPanelTitle')}
      panelBody={owner ? t('mk.authOwnerPanelBody') : t('mk.authCustomerPanelBody')}
      panelPoints={
        owner
          ? [t('mk.authOwnerPoint1'), t('mk.authOwnerPoint2'), t('mk.authOwnerPoint3')]
          : [t('mk.authCustomerPoint1'), t('mk.authCustomerPoint2'), t('mk.authCustomerPoint3')]
      }
      panelFootnote={owner ? t('mk.ownersFootnote') : t('marketing.honest')}
      image={
        owner
          ? {
              src: 'https://images.unsplash.com/photo-1521590832167-7bcbfaa6381f?w=1000&q=70',
              alt: t('mk.altAuthOwner'),
            }
          : {
              src: 'https://images.unsplash.com/photo-1503951914875-452162b0f3f1?w=1000&q=70',
              alt: t('mk.altAuthCustomer'),
            }
      }
      footer={
        <div className="flex flex-col gap-2">
          <p className="t-body text-slate">
            {t('auth.haveAccount')}{' '}
            <Link
              href={next ? `/login?next=${encodeURIComponent(next)}` : '/login'}
              className="font-medium text-enamel-ink underline underline-offset-4 hover:text-ink"
            >
              {t('auth.login')}
            </Link>
          </p>
          <p className="t-meta text-slate">
            {owner ? t('mk.authOwnerSwitch') : t('mk.authCustomerSwitch')}{' '}
            <Link
              href={owner ? '/signup' : '/signup?as=owner'}
              className="font-medium text-enamel-ink underline underline-offset-4 hover:text-ink"
            >
              {owner ? t('auth.asCustomer') : t('auth.asOwner')}
            </Link>
          </p>
        </div>
      }
    >
      <SignupForm initialRole={initialRole} next={next} />
    </AuthCard>
  )
}
