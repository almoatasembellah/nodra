import { Navigate, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'

function Loading() {
  const { t } = useTranslation()
  return <div className="container py-5 text-center text-muted-clay" role="status">{t('common.loading')}</div>
}

export function RequireAuth({ children }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Loading />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  return children
}

/** UI guard only; the API enforces the same permission on every request. */
export function RequirePermission({ perm, children }) {
  const { user, ready, can } = useAuth()
  const loc = useLocation()
  const { t } = useTranslation()
  if (!ready) return <Loading />
  if (!user) return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname)}`} replace />
  if (!(Array.isArray(perm) ? perm : [perm]).some(can)) {
    return (
      <div className="container py-5 text-center">
        <h1>{t('errors.forbiddenTitle')}</h1>
        <p className="lead">{t('errors.forbiddenLead')}</p>
        <a className="btn btn-primary mt-2" href="/">{t('errors.backHome')}</a>
      </div>
    )
  }
  return children
}

/** Only same-site paths are allowed as ?next= (no open redirects). */
// eslint-disable-next-line react-refresh/only-export-components
export function safeNext(search, fallback) {
  const next = new URLSearchParams(search).get('next')
  return next && next.startsWith('/') && !next.startsWith('//') ? next : fallback
}

export function GuestOnly({ children }) {
  const { user, ready } = useAuth()
  const loc = useLocation()
  if (!ready) return <Loading />
  if (user) return <Navigate to={safeNext(loc.search, user.is_staff ? '/admin' : '/account')} replace />
  return children
}
