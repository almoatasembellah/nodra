import { useState } from 'react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { api } from '../../lib/api'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'
import Field, { ErrorAlert } from '../../components/ui/Field'
import { safeNext } from '../../components/routing/Guards'

export function Login() {
  const { t } = useTranslation()
  const { login } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const f = useForm({ email: '', password: '', remember: true }, { required: ['email', 'password'] })

  const onSubmit = f.submit(async (v) => {
    const user = await login(v)
    nav(safeNext(loc.search, user.is_staff ? '/admin' : '/account'), { replace: true })
  })

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit} noValidate>
        <h1 className="mb-2">{t('auth.loginTitle')}</h1>
        <p className="text-muted-clay mb-4">{t('auth.loginLead')}</p>
        <ErrorAlert error={f.error} />
        <Field label={t('auth.email')} type="email" autoComplete="email" inputMode="email" dir="ltr" {...f.bind('email')} />
        <Field label={t('auth.password')} type="password" autoComplete="current-password" dir="ltr" {...f.bind('password')} />
        <div className="text-end mb-2" style={{ marginTop: '-0.5rem' }}>
          <Link to="/forgot-password" className="small">{t('auth.forgot')}</Link>
        </div>
        <label className="form-check mb-4">
          <input type="checkbox" className="form-check-input" checked={!!f.values.remember} onChange={(e) => f.setValues((s) => ({ ...s, remember: e.target.checked }))} />
          <span>{t('auth.remember')}</span>
        </label>
        <button type="submit" className="btn btn-primary w-100" disabled={f.busy}>{f.busy ? t('common.loading') : t('auth.submitLogin')}</button>
        <p className="mt-4 mb-0 text-center">
          {t('auth.noAccount')} <Link to={`/register${loc.search}`} className="fw-semibold">{t('auth.goRegister')}</Link>
        </p>
      </form>
    </div>
  )
}

export function Register() {
  const { t } = useTranslation()
  const { register } = useAuth()
  const nav = useNavigate()
  const loc = useLocation()
  const f = useForm(
    { name: '', email: '', phone: '', password: '', password_confirmation: '' },
    { required: ['name', 'email', 'phone', 'password', 'password_confirmation'] },
  )

  const onSubmit = f.submit(async (v) => {
    await register(v)
    nav(safeNext(loc.search, '/account'), { replace: true })
  })

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit} noValidate>
        <h1 className="mb-2">{t('auth.registerTitle')}</h1>
        <p className="text-muted-clay mb-4">{t('auth.registerLead')}</p>
        <ErrorAlert error={f.error} />
        <Field label={t('auth.name')} autoComplete="name" {...f.bind('name')} />
        <Field label={t('auth.email')} type="email" autoComplete="email" inputMode="email" dir="ltr" {...f.bind('email')} />
        <Field label={t('auth.phone')} type="tel" autoComplete="tel" inputMode="numeric" dir="ltr" hint={t('auth.phoneHint')} maxLength={11} {...f.bind('phone')} />
        <Field label={t('auth.password')} type="password" autoComplete="new-password" dir="ltr" hint={t('auth.passwordHint')} {...f.bind('password')} />
        <Field label={t('auth.passwordConfirm')} type="password" autoComplete="new-password" dir="ltr" {...f.bind('password_confirmation')} />
        <button type="submit" className="btn btn-primary w-100 mt-2" disabled={f.busy}>{f.busy ? t('common.loading') : t('auth.submitRegister')}</button>
        <p className="mt-4 mb-0 text-center">
          {t('auth.haveAccount')} <Link to={`/login${loc.search}`} className="fw-semibold">{t('auth.goLogin')}</Link>
        </p>
      </form>
    </div>
  )
}

export function ForgotPassword() {
  const { t } = useTranslation()
  const [sent, setSent] = useState(null)
  const f = useForm({ email: '' }, { required: ['email'] })
  const onSubmit = f.submit(async (v) => {
    const { data } = await api.post('/auth/forgot-password', v)
    setSent(data.message)
  })

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit} noValidate>
        <h1 className="mb-2">{t('auth.forgotTitle')}</h1>
        <p className="text-muted-clay mb-4">{t('auth.forgotLead')}</p>
        {sent ? (
          <div className="alert-ok mb-3" role="status">{sent}</div>
        ) : (
          <>
            <ErrorAlert error={f.error} />
            <Field label={t('auth.email')} type="email" autoComplete="email" inputMode="email" dir="ltr" {...f.bind('email')} />
            <button type="submit" className="btn btn-primary w-100" disabled={f.busy}>{f.busy ? t('common.loading') : t('auth.sendLink')}</button>
          </>
        )}
        <p className="mt-4 mb-0 text-center"><Link to="/login" className="fw-semibold">{t('auth.backToLogin')}</Link></p>
      </form>
    </div>
  )
}

export function ResetPassword() {
  const { t } = useTranslation()
  const [params] = useSearchParams()
  const nav = useNavigate()
  const [done, setDone] = useState(null)
  const f = useForm({ password: '', password_confirmation: '' }, { required: ['password', 'password_confirmation'] })
  const token = params.get('token') || ''
  const email = params.get('email') || ''

  const onSubmit = f.submit(async (v) => {
    const { data } = await api.post('/auth/reset-password', { ...v, token, email })
    setDone(data.message)
    setTimeout(() => nav('/login', { replace: true }), 2500)
  })

  return (
    <div className="auth-wrap">
      <form className="auth-card" onSubmit={onSubmit} noValidate>
        <h1 className="mb-2">{t('auth.resetTitle')}</h1>
        {email && <p className="text-muted-clay mb-4" dir="ltr" style={{ textAlign: 'start' }}>{email}</p>}
        {!token || !email ? (
          <div className="alert-clay mb-3">{t('auth.resetBadLink')} <Link to="/forgot-password">{t('auth.sendLink')}</Link></div>
        ) : done ? (
          <div className="alert-ok mb-3" role="status">{done}</div>
        ) : (
          <>
            <ErrorAlert error={f.error} />
            {f.errors.email && <p className="small"><Link to="/forgot-password">{t('auth.sendLink')}</Link></p>}
            <Field label={t('auth.newPassword')} type="password" autoComplete="new-password" dir="ltr" hint={t('auth.passwordHint')} {...f.bind('password')} />
            <Field label={t('auth.passwordConfirm')} type="password" autoComplete="new-password" dir="ltr" {...f.bind('password_confirmation')} />
            <button type="submit" className="btn btn-primary w-100" disabled={f.busy}>{f.busy ? t('common.saving') : t('auth.saveNewPassword')}</button>
          </>
        )}
      </form>
    </div>
  )
}
