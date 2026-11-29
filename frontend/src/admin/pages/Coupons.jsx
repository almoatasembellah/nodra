import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate, formatPrice } from '../../lib/format'
import { useToast } from '../../components/ui/Toast'
import { useForm } from '../../hooks/useForm'
import Modal from '../../components/ui/Modal'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { RowMenu } from '../../components/ui/Dropdown'
import { ConfirmDelete } from './Staff'

const dateOnly = (iso) => (iso ? iso.slice(0, 10) : '')

export default function Coupons() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const toast = useToast()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    try { setList((await api.get('/admin/coupons')).data.data); setError(null) } catch (e) { setError(e) }
  }, [])
  useEffect(() => { load() }, [load])

  const describe = (c) => c.type === 'percent'
    ? t('admin.couponsPage.descPercent', { value: c.value }) + (c.max_discount ? ` · ${t('admin.couponsPage.upTo', { amount: formatPrice(c.max_discount, lang) })}` : '')
    : c.type === 'fixed' ? t('admin.couponsPage.descFixed', { amount: formatPrice(c.value, lang) }) : t('admin.couponsPage.descShip')

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.coupons')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.couponsPage.lead')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}><Icon name="plus" size={20} />{t('admin.couponsPage.add')}</button>
      </div>
      <ErrorAlert error={error} />
      {list === null && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {list?.length === 0 && <div className="empty-state">{t('admin.couponsPage.empty')}</div>}

      <div className="tile-grid">
        {list?.map((c) => (
          <article key={c.id} className={`tile coupon-tile s-${c.state}`}>
            <div className="d-flex justify-content-between align-items-start gap-2 mb-2">
              <code className="coupon-code" dir="ltr">{c.code}</code>
              <span className={`status ${c.state === 'live' ? 'on' : 'off'}`}>{t(`admin.couponsPage.state.${c.state}`)}</span>
            </div>
            <div className="fw-semibold mb-1">{describe(c)}</div>
            <ul className="small text-muted-clay list-unstyled mb-3">
              {c.min_subtotal && <li>{t('admin.couponsPage.min', { amount: formatPrice(c.min_subtotal, lang) })}</li>}
              <li>{t('admin.couponsPage.used', { count: c.used_count })}{c.usage_limit ? ` / ${c.usage_limit}` : ''}</li>
              {c.per_customer_limit && <li>{t('admin.couponsPage.perCustomer', { count: c.per_customer_limit })}</li>}
              {(c.starts_at || c.ends_at) && <li>{c.starts_at ? formatDate(c.starts_at, lang) : '…'} → {c.ends_at ? formatDate(c.ends_at, lang) : '…'}</li>}
              {c.note && <li>{c.note}</li>}
            </ul>
            <div className="d-flex flex-wrap align-items-center gap-2 mt-auto">
              <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditing(c)}><Icon name="edit" size={18} />{t('common.edit')}</button>
              <span className="ms-auto"><RowMenu ariaLabel={t('admin.more')} items={[{ label: t('common.delete'), icon: 'trash', danger: true, onClick: () => setDeleting(c) }]} /></span>
            </div>
          </article>
        ))}
      </div>

      {editing && <CouponForm coupon={editing.id ? editing : null} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); toast(t('common.saved')); load() }} />}
      {deleting && (
        <ConfirmDelete
          title={t('admin.couponsPage.deleteTitle', { code: deleting.code })}
          text={t('admin.couponsPage.deleteLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/coupons/${deleting.id}`); setDeleting(null); toast(t('common.deleted')); load() }}
        />
      )}
    </>
  )
}

function CouponForm({ coupon, onClose, onSaved }) {
  const { t } = useTranslation()
  const f = useForm({
    code: coupon?.code ?? '',
    type: coupon?.type ?? 'percent',
    value: coupon?.value ?? '',
    min_subtotal: coupon?.min_subtotal ?? '',
    max_discount: coupon?.max_discount ?? '',
    starts_at: dateOnly(coupon?.starts_at),
    ends_at: dateOnly(coupon?.ends_at),
    usage_limit: coupon?.usage_limit ?? '',
    per_customer_limit: coupon?.per_customer_limit ?? '',
    is_active: coupon?.is_active ?? true,
    note: coupon?.note ?? '',
  }, { required: ['code'] })
  const v = f.values
  const num = (x) => (x === '' || x === null ? null : Number(x))

  const onSubmit = f.submit(async (x) => {
    const payload = {
      ...x,
      value: x.type === 'free_shipping' ? 0 : num(x.value),
      min_subtotal: num(x.min_subtotal), max_discount: x.type === 'percent' ? num(x.max_discount) : null,
      usage_limit: num(x.usage_limit), per_customer_limit: num(x.per_customer_limit),
      starts_at: x.starts_at || null, ends_at: x.ends_at || null, note: x.note || null,
    }
    if (coupon) await api.put(`/admin/coupons/${coupon.id}`, payload)
    else await api.post('/admin/coupons', payload)
    onSaved()
  })

  return (
    <Modal wide busy={f.busy} title={coupon ? t('admin.couponsPage.editTitle', { code: coupon.code }) : t('admin.couponsPage.createTitle')} onClose={onClose} footer={<>
      <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
      <button type="submit" form="coupon-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
    </>}>
      <form id="coupon-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('admin.couponsPage.code')} dir="ltr" maxLength={40} hint={t('admin.couponsPage.codeHint')} {...f.bind('code')} onChange={(e) => f.setValues((s) => ({ ...s, code: e.target.value.toUpperCase().replace(/\s/g, '') }))} /></div>
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="ctype">{t('admin.couponsPage.type')}</label>
            <select id="ctype" className="form-select" value={v.type} onChange={(e) => f.setValues((s) => ({ ...s, type: e.target.value }))}>
              {['percent', 'fixed', 'free_shipping'].map((x) => <option key={x} value={x}>{t(`admin.couponsPage.types.${x}`)}</option>)}
            </select>
          </div>
        </div>
        {v.type !== 'free_shipping' && (
          <div className="row g-0 gx-md-3">
            <div className="col-md-6"><Field label={v.type === 'percent' ? t('admin.couponsPage.percent') : t('admin.couponsPage.amount')} type="number" min="0" inputMode="decimal" dir="ltr" {...f.bind('value')} /></div>
            {v.type === 'percent' && <div className="col-md-6"><Field label={t('admin.couponsPage.maxDiscount')} type="number" min="0" inputMode="decimal" dir="ltr" optional {...f.bind('max_discount')} /></div>}
          </div>
        )}
        <div className="row g-0 gx-md-3">
          <div className="col-md-4"><Field label={t('admin.couponsPage.minSubtotal')} type="number" min="0" inputMode="decimal" dir="ltr" optional {...f.bind('min_subtotal')} /></div>
          <div className="col-md-4"><Field label={t('admin.couponsPage.usageLimit')} type="number" min="1" inputMode="numeric" dir="ltr" optional {...f.bind('usage_limit')} /></div>
          <div className="col-md-4"><Field label={t('admin.couponsPage.perCustomerLimit')} type="number" min="1" inputMode="numeric" dir="ltr" optional {...f.bind('per_customer_limit')} /></div>
        </div>
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('admin.couponsPage.starts')} type="date" optional {...f.bind('starts_at')} /></div>
          <div className="col-md-6"><Field label={t('admin.couponsPage.ends')} type="date" optional {...f.bind('ends_at')} /></div>
        </div>
        <Field label={t('admin.couponsPage.note')} optional maxLength={200} {...f.bind('note')} />
        <label className="form-check">
          <input type="checkbox" className="form-check-input" checked={!!v.is_active} onChange={(e) => f.setValues((s) => ({ ...s, is_active: e.target.checked }))} />
          <span className="fw-semibold">{t('admin.couponsPage.active')}</span>
        </label>
      </form>
    </Modal>
  )
}
