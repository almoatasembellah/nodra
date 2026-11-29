import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useToast } from '../../components/ui/Toast'
import { ErrorAlert } from '../../components/ui/Field'

export default function Shipping() {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const toast = useToast()
  const [rows, setRows] = useState(null)
  const [threshold, setThreshold] = useState('0')
  const [all, setAll] = useState('')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  const apply = (data) => { setRows(data.data); setThreshold(String(data.free_shipping_threshold)); setDirty(false) }
  useEffect(() => { api.get('/admin/shipping').then(({ data }) => apply(data)).catch(setError) }, [])

  const edit = (id, patch) => { setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...patch } : r))); setDirty(true) }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null)
    try {
      const { data } = await api.put('/admin/shipping', {
        free_shipping_threshold: Number(threshold) || 0,
        governorates: rows.map((r) => ({ ...r, shipping_fee: Number(r.shipping_fee) || 0, delivery_days_min: Number(r.delivery_days_min) || 0, delivery_days_max: Number(r.delivery_days_max) || 0 })),
      })
      apply(data); toast(t('common.saved'))
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  return (
    <form onSubmit={save}>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.shipping')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 640 }}>{t('admin.shippingPage.lead')}</p>
        </div>
      </div>
      <ErrorAlert error={error} />
      {!rows && !error && <p className="text-muted-clay">{t('common.loading')}</p>}

      {rows && (
        <>
          <section className="tile mb-3">
            <div className="row g-3 align-items-end">
              <div className="col-md-5">
                <label className="form-label" htmlFor="thr">{t('admin.shippingPage.threshold')}</label>
                <input id="thr" type="number" min="0" inputMode="decimal" className="form-control" dir="ltr" value={threshold} onChange={(e) => { setThreshold(e.target.value); setDirty(true) }} />
                <div className="form-text text-muted-clay">{t('admin.shippingPage.thresholdHint')}</div>
              </div>
              <div className="col-md-4">
                <label className="form-label" htmlFor="all">{t('admin.shippingPage.setAll')}</label>
                <div className="d-flex gap-2">
                  <input id="all" type="number" min="0" inputMode="decimal" className="form-control" dir="ltr" value={all} onChange={(e) => setAll(e.target.value)} />
                  <button type="button" className="btn btn-outline-ink" onClick={() => { if (all !== '') { setRows((rs) => rs.map((r) => ({ ...r, shipping_fee: all }))); setDirty(true) } }}>{t('admin.editor.fill')}</button>
                </div>
              </div>
            </div>
          </section>

          <div className="gov-list">
            {rows.map((r) => (
              <div key={r.id} className={`gov-row${r.is_active ? '' : ' is-off'}`}>
                <div className="g-name">
                  <b>{en ? r.name_en : r.name_ar}</b>
                  <span className="small text-muted-clay d-block">{en ? r.name_ar : r.name_en}</span>
                </div>
                <label className="v-field"><span>{t('admin.shippingPage.fee')}</span>
                  <input type="number" min="0" inputMode="decimal" className="form-control" dir="ltr" value={r.shipping_fee} onChange={(e) => edit(r.id, { shipping_fee: e.target.value })} />
                </label>
                <label className="v-field"><span>{t('admin.shippingPage.daysMin')}</span>
                  <input type="number" min="0" max="60" inputMode="numeric" className="form-control" dir="ltr" value={r.delivery_days_min} onChange={(e) => edit(r.id, { delivery_days_min: e.target.value })} />
                </label>
                <label className="v-field"><span>{t('admin.shippingPage.daysMax')}</span>
                  <input type="number" min="0" max="60" inputMode="numeric" className="form-control" dir="ltr" value={r.delivery_days_max} onChange={(e) => edit(r.id, { delivery_days_max: e.target.value })} />
                </label>
                <label className="form-check v-active">
                  <input type="checkbox" className="form-check-input" checked={r.is_active} onChange={(e) => edit(r.id, { is_active: e.target.checked })} />
                  <span>{t('admin.shippingPage.active')}</span>
                </label>
              </div>
            ))}
          </div>

          <div className="save-bar">
            {dirty && <span className="small text-muted-clay">{t('admin.editor.unsaved')}</span>}
            <button type="submit" className="btn btn-primary px-5" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
          </div>
        </>
      )}
    </form>
  )
}
