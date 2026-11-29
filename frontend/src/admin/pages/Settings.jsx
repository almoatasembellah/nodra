import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useToast } from '../../components/ui/Toast'
import { ErrorAlert } from '../../components/ui/Field'

export default function Settings() {
  const { t } = useTranslation()
  const toast = useToast()
  const [v, setV] = useState(null)
  const [info, setInfo] = useState(null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)

  const apply = (d) => {
    setV({ notify_emails: d.notify_emails, contact_phone: d.contact_phone, contact_whatsapp: d.contact_whatsapp, cod_enabled: d.cod_enabled, online_enabled: d.online_enabled })
    setInfo({ gateway: d.gateway, mail: d.mail })
  }
  useEffect(() => { api.get('/admin/settings').then(({ data }) => apply(data.data)).catch(setError) }, [])

  const set = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((s) => ({ ...s, [k]: undefined })) }
  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null); setErrors({})
    try { const { data } = await api.put('/admin/settings', v); apply(data.data); toast(t('common.saved')) } catch (err) {
      setError(err); setErrors(Object.fromEntries(Object.entries(err.errors || {}).map(([k, m]) => [k, m[0]])))
    } finally { setBusy(false) }
  }

  if (error && !v) return <ErrorAlert error={error} />
  if (!v) return <p className="text-muted-clay">{t('common.loading')}</p>
  const gw = info.gateway
  const onlineReady = gw.card_ready || gw.wallet_ready

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.settings')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 640 }}>{t('admin.settingsPage.lead')}</p>
        </div>
      </div>
      <ErrorAlert error={error} />

      <div className="options-grid">
        <section className="tile">
          <h2 className="h4 mb-3">{t('admin.settingsPage.payments')}</h2>
          <label className="form-check mb-2">
            <input type="checkbox" className="form-check-input" checked={v.cod_enabled} onChange={(e) => set('cod_enabled', e.target.checked)} />
            <span className="fw-semibold">{t('checkout.method.cod')}</span>
          </label>
          {errors.cod_enabled && <div className="field-error mb-2">{errors.cod_enabled}</div>}
          <label className="form-check mb-3">
            <input type="checkbox" className="form-check-input" checked={v.online_enabled} onChange={(e) => set('online_enabled', e.target.checked)} />
            <span className="fw-semibold">{t('admin.settingsPage.online')}</span>
          </label>

          <div className={`gw-status ${onlineReady ? 'ok' : 'off'}`}>
            <div className="fw-bold mb-1">{gw.driver === 'fake' ? t('admin.settingsPage.fakeDriver') : onlineReady ? t('admin.settingsPage.paymobReady') : t('admin.settingsPage.paymobMissing')}</div>
            <div className="small">{t('checkout.method.card')}: {gw.card_ready ? '✓' : '✗'} · {t('checkout.method.wallet')}: {gw.wallet_ready ? '✓' : '✗'}</div>
            {gw.driver !== 'fake' && !onlineReady && <div className="small mt-1">{t('admin.settingsPage.paymobHow')}</div>}
          </div>
          <div className="small text-muted-clay mt-3">
            <div>{t('admin.settingsPage.webhook')}</div>
            <code className="d-block text-break" dir="ltr">{gw.webhook_url}</code>
            <div className="mt-2">{t('admin.settingsPage.returnUrl')}</div>
            <code className="d-block text-break" dir="ltr">{gw.return_url}</code>
          </div>
        </section>

        <section className="tile">
          <h2 className="h4 mb-3">{t('admin.settingsPage.notifications')}</h2>
          <label className="form-label" htmlFor="ne">{t('admin.settingsPage.notifyEmails')}</label>
          <textarea id="ne" className={`form-control${errors.notify_emails ? ' is-invalid' : ''}`} rows={2} dir="ltr" value={v.notify_emails} onChange={(e) => set('notify_emails', e.target.value)} placeholder="orders@your-domain.com" />
          {errors.notify_emails ? <div className="field-error">{errors.notify_emails}</div> : <div className="form-text text-muted-clay">{t('admin.settingsPage.notifyHint')}</div>}
          <div className="small text-muted-clay mt-3">
            {t('admin.settingsPage.mailer', { mailer: info.mail.mailer, from: info.mail.from })}
            {info.mail.mailer === 'log' && <div className="stock-low mt-1">{t('admin.settingsPage.mailLog')}</div>}
          </div>

          <h2 className="h4 mt-4 mb-3">{t('admin.settingsPage.contact')}</h2>
          <div className="mb-3">
            <label className="form-label" htmlFor="cp">{t('admin.settingsPage.phone')}</label>
            <input id="cp" type="tel" className={`form-control${errors.contact_phone ? ' is-invalid' : ''}`} dir="ltr" value={v.contact_phone} onChange={(e) => set('contact_phone', e.target.value)} />
            {errors.contact_phone && <div className="field-error">{errors.contact_phone}</div>}
          </div>
          <div>
            <label className="form-label" htmlFor="cw">{t('admin.settingsPage.whatsapp')}</label>
            <input id="cw" type="tel" className={`form-control${errors.contact_whatsapp ? ' is-invalid' : ''}`} dir="ltr" value={v.contact_whatsapp} onChange={(e) => set('contact_whatsapp', e.target.value)} />
            {errors.contact_whatsapp ? <div className="field-error">{errors.contact_whatsapp}</div> : <div className="form-text text-muted-clay">{t('admin.settingsPage.whatsappHint')}</div>}
          </div>
        </section>
      </div>

      <div className="save-bar">
        <button type="submit" className="btn btn-primary px-5" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>
    </form>
  )
}
