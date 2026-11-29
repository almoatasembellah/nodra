import { useCallback, useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate, formatPrice } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../components/ui/Toast'
import { ErrorAlert } from '../../components/ui/Field'
import { RowMenu } from '../../components/ui/Dropdown'
import Modal from '../../components/ui/Modal'

/** Egyptian mobile → international for WhatsApp links (010… → 2010…). */
const wa = (phone) => `https://wa.me/2${phone}`

export default function OrderDetail() {
  const { id } = useParams()
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { can } = useAuth()
  const canManage = can('orders.manage')
  const toast = useToast()
  const [o, setO] = useState(null)
  const [error, setError] = useState(null)
  const [moving, setMoving] = useState(null)
  const [note, setNote] = useState('')
  const [adminNote, setAdminNote] = useState('')
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    try { const { data } = await api.get(`/admin/orders/${id}`); setO(data.data); setAdminNote(data.data.admin_note || ''); setError(null) } catch (e) { setError(e) }
  }, [id])
  useEffect(() => { load() }, [load])

  const move = async () => {
    setBusy(true)
    try {
      const { data } = await api.post(`/admin/orders/${id}/status`, { status: moving, note: note || null })
      setO(data.data); setMoving(null); setNote(''); toast(t('admin.orderPage.moved', { status: t(`orderStatus.${data.data.status}`) }))
    } catch (e) { setError(e); setMoving(null) } finally { setBusy(false) }
  }
  const refunded = async () => {
    setBusy(true)
    try { const { data } = await api.post(`/admin/orders/${id}/refunded`); setO(data.data); toast(t('admin.orderPage.refundSaved')) } catch (e) { setError(e) } finally { setBusy(false) }
  }
  const saveNote = async () => {
    try { const { data } = await api.patch(`/admin/orders/${id}/note`, { admin_note: adminNote || null }); setO(data.data); toast(t('common.saved')) } catch (e) { setError(e) }
  }

  if (error && !o) return <ErrorAlert error={error} />
  if (!o) return <p className="text-muted-clay">{t('common.loading')}</p>

  const danger = (s) => ['cancelled', 'returned'].includes(s)

  return (
    <div className="order-admin">
      <div className="admin-top">
        <div className="min-w-0">
          <Link to="/admin/orders" className="btn-link-clay small">← {t('admin.orders')}</Link>
          <h1 className="mt-1" dir="ltr" style={{ textAlign: 'start' }}>{o.number}</h1>
          <div className="text-muted-clay">{formatDate(o.placed_at, lang)}</div>
        </div>
        <div className="d-flex flex-wrap gap-2 align-items-center">
          <span className={`order-status lg s-${o.status}`}>{t(`orderStatus.${o.status}`)}</span>
          <button type="button" className="btn btn-outline-ink no-print" onClick={() => window.print()}>{t('admin.orderPage.print')}</button>
        </div>
      </div>

      <ErrorAlert error={error} />

      {canManage && o.next_statuses.length > 0 && (
        <div className="tile mb-3 no-print">
          <h2 className="h5 mb-3">{t('admin.orderPage.moveTo')}</h2>
          <div className="d-flex flex-wrap align-items-center gap-2">
            {o.next_statuses.filter((s) => !danger(s)).map((s) => (
              <button key={s} type="button" className="btn btn-primary" onClick={() => setMoving(s)}>{t(`admin.orderPage.action.${s}`)}</button>
            ))}
            <RowMenu ariaLabel={t('admin.more')} label={t('admin.more')} icon="dots" caret btnClass="dd-btn" items={o.next_statuses.filter(danger).map((s) => (
              { label: t(`admin.orderPage.action.${s}`), icon: 'close', danger: true, onClick: () => setMoving(s) }
            ))} />
          </div>
        </div>
      )}

      <div className="editor-grid-plain">
        <div className="d-grid gap-3 min-w-0">
          <section className="tile">
            <h2 className="h5 mb-3">{t('order.items')}</h2>
            <ul className="cart-lines">
              {o.items.map((it, i) => (
                <li key={i} className="cart-line is-compact">
                  <span className="cl-thumb">{it.image ? <img src={it.image} alt="" loading="lazy" /> : <span className="ph-media" />}</span>
                  <div className="cl-info">
                    <div className="cl-top"><span className="cl-name">{it.name}</span><span className="cl-total">{formatPrice(it.line_total, lang)}</span></div>
                    <div className="cl-opts">{[it.color, it.size].filter(Boolean).join(' · ')} — {it.quantity} × {formatPrice(it.unit_price, lang)}</div>
                    {it.sku && <div className="small text-muted-clay" dir="ltr" style={{ textAlign: 'start' }}>SKU: {it.sku}</div>}
                  </div>
                </li>
              ))}
            </ul>
            <dl className="totals mt-3">
              <div><dt>{t('cart.subtotal')}</dt><dd>{formatPrice(o.subtotal, lang)}</dd></div>
              {o.discount > 0 && <div className="is-disc"><dt>{t('cart.discount')} <span className="code">{o.coupon_code}</span></dt><dd>− {formatPrice(o.discount, lang)}</dd></div>}
              {o.bundle_discount > 0 && <div className="is-disc"><dt>{t('cart.bundle')}</dt><dd>− {formatPrice(o.bundle_discount, lang)}</dd></div>}
              <div><dt>{t('cart.shipping')}</dt><dd>{o.shipping_fee === 0 ? t('cart.free') : formatPrice(o.shipping_fee, lang)}</dd></div>
              <div className="is-total"><dt>{t('admin.orderPage.collect')}</dt><dd>{formatPrice(o.total, lang)}</dd></div>
            </dl>
            <div className="small text-muted-clay">{t('admin.orderPage.payment')}: {t(`admin.orderPage.pay.${o.payment_method}`)} · {t(`admin.orderPage.payStatus.${o.payment_status}`)}</div>
            {o.payment_status === 'refund_pending' && (
              <div className="alert-clay mt-3 d-flex flex-wrap gap-2 align-items-center justify-content-between no-print">
                <span>{t('admin.orderPage.refundPending')}</span>
                {canManage && <button type="button" className="btn btn-outline-ink" onClick={refunded} disabled={busy}>{t('admin.orderPage.markRefunded')}</button>}
              </div>
            )}
          </section>

          {o.payments?.length > 0 && (
            <section className="tile no-print">
              <h2 className="h5 mb-3">{t('admin.orderPage.payments')}</h2>
              <ul className="history">
                {o.payments.map((p) => (
                  <li key={p.reference}>
                    <b className={p.status === 'paid' ? 'text-success' : p.status === 'failed' ? 'text-danger' : ''}>{t(`admin.orderPage.payAttempt.${p.status}`)}</b>
                    <span className="small text-muted-clay"> · {t(`admin.orderPage.pay.${p.method}`)} · {formatPrice(p.amount, lang)} · {formatDate(p.at, lang)}</span>
                    <div className="small" dir="ltr" style={{ textAlign: 'start' }}>{p.provider}{p.transaction_id ? ` · tx ${p.transaction_id}` : ''}{p.card ? ` · ${p.card}` : ''} · {p.reference}</div>
                    {p.status === 'failed' && p.failure_reason && <div className="small text-muted-clay">{p.failure_reason}</div>}
                  </li>
                ))}
              </ul>
            </section>
          )}

          <section className="tile no-print">
            <h2 className="h5 mb-3">{t('admin.orderPage.history')}</h2>
            <ol className="history">
              {o.history.map((h, i) => (
                <li key={i}>
                  <b>{t(`orderStatus.${h.to}`)}</b>
                  <span className="small text-muted-clay"> · {formatDate(h.at, lang)} · {h.user || t(`admin.orderPage.by.${h.by}`)}</span>
                  {h.note && <div className="small">{h.note}</div>}
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="d-grid gap-3 align-content-start">
          <section className="tile">
            <h2 className="h5 mb-3">{t('admin.orderPage.customer')}</h2>
            <p className="fw-semibold mb-1">{o.customer_name}</p>
            <p className="mb-1" dir="ltr" style={{ textAlign: 'start' }}>
              <a href={`tel:${o.phone}`}>{o.phone}</a>{o.alt_phone && <> · <a href={`tel:${o.alt_phone}`}>{o.alt_phone}</a></>}
            </p>
            {o.email && <p className="mb-1 small text-break" dir="ltr" style={{ textAlign: 'start' }}>{o.email}</p>}
            <div className="d-flex flex-wrap gap-2 mt-2 no-print">
              <a className="btn btn-outline-ink btn-sm-44" href={`tel:${o.phone}`}>{t('admin.orderPage.call')}</a>
              <a className="btn btn-outline-ink btn-sm-44" href={wa(o.phone)} target="_blank" rel="noopener noreferrer">WhatsApp</a>
            </div>
            {o.orders_by_phone > 1 && <p className="small mt-2 mb-0 stock-low">{t('admin.orderPage.repeat', { count: o.orders_by_phone })}</p>}
            <p className="small text-muted-clay mt-2 mb-0">{o.user_id ? t('admin.orderPage.registered') : t('admin.orderPage.guest')}</p>
          </section>
          <section className="tile">
            <h2 className="h5 mb-3">{t('checkout.delivery')}</h2>
            <p className="mb-1 fw-semibold">{o.governorate} — {o.city}</p>
            <p className="mb-0" style={{ whiteSpace: 'pre-line' }}>{o.address}</p>
            {o.notes && <p className="mt-2 mb-0 small"><b>{t('checkout.notes')}:</b> {o.notes}</p>}
          </section>
          <section className="tile no-print">
            <label className="h5 mb-2 d-block" htmlFor="anote">{t('admin.orderPage.internalNote')}</label>
            <textarea id="anote" className="form-control" rows={3} value={adminNote} onChange={(e) => setAdminNote(e.target.value)} disabled={!canManage} maxLength={2000} />
            {canManage && <button type="button" className="btn btn-outline-ink mt-2" onClick={saveNote} disabled={adminNote === (o.admin_note || '')}>{t('common.save')}</button>}
          </section>
        </aside>
      </div>

      {moving && (
        <Modal title={t('admin.orderPage.confirmTitle', { status: t(`orderStatus.${moving}`) })} onClose={() => setMoving(null)} busy={busy} footer={<>
          <button type="button" className="btn btn-outline-ink" onClick={() => setMoving(null)} disabled={busy}>{t('common.cancel')}</button>
          <button type="button" className={`btn ${danger(moving) ? 'btn-danger' : 'btn-primary'}`} onClick={move} disabled={busy}>{busy ? t('common.saving') : t(`admin.orderPage.action.${moving}`)}</button>
        </>}>
          {danger(moving) && <p className="alert-clay">{t('admin.orderPage.restockNote')}</p>}
          <label className="form-label" htmlFor="mnote">{t('admin.orderPage.note')} <span className="text-muted-clay fw-normal">({t('common.optional')})</span></label>
          <textarea id="mnote" className="form-control" rows={3} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Modal>
      )}
    </div>
  )
}
