import { useEffect, useState } from 'react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { ErrorAlert } from '../components/ui/Field'
import Modal from '../components/ui/Modal'
import { Money } from '../components/cart/CartParts'
import { NotFound } from './Simple'

export const STEPS = ['pending', 'confirmed', 'preparing', 'shipped', 'delivered']

/** Order page for the customer: right after checkout (?new=1), from "My orders", or a private link. */
export default function OrderPage() {
  const { number } = useParams()
  const [params] = useSearchParams()
  const token = params.get('token') || ''
  const isNew = params.get('new') === '1'
  const paymentResult = params.get('payment') // success | failed | start_failed (back from Paymob)
  const { t, i18n } = useTranslation()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState(null)
  const [confirm, setConfirm] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    api.get(`/orders/${number}`, { params: token ? { token } : {} }).then(({ data }) => setOrder(data.data)).catch(setError)
  }, [number, token, i18n.resolvedLanguage])

  if (error?.status === 404) return <NotFound />
  if (error && !order) return <div className="container-xxl py-5"><ErrorAlert error={error} /></div>
  if (!order) return <div className="container-xxl py-5 text-muted-clay" role="status">…</div>

  const pay = async () => {
    setBusy(true); setError(null)
    try {
      const { data } = await api.post(`/orders/${number}/pay`, { token: token || undefined })
      window.location.assign(data.redirect_url)
    } catch (e) { setError(e); setBusy(false) }
  }

  const cancel = async () => {
    setBusy(true)
    try { const { data } = await api.post(`/orders/${number}/cancel`, { token: token || undefined }); setOrder(data.data); setConfirm(false) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  const stopped = ['cancelled', 'returned'].includes(order.status)
  const stepIdx = STEPS.indexOf(order.status)
  const lang = i18n.resolvedLanguage

  return (
    <section className="container-xxl order-page">
      {paymentResult === 'success' && order.payment_status === 'paid' && (
        <div className="order-hero" role="status">
          <div className="eyebrow mb-2">{t('order.paidEyebrow')}</div>
          <h1 className="mb-2">{t('order.paidTitle')}</h1>
          <p className="lead mb-0">{t('order.placedLead', { phone: order.phone })}</p>
        </div>
      )}
      {order.status === 'awaiting_payment' && (
        <div className="pay-box" role="alert">
          <div className="min-w-0">
            <h2 className="h4 mb-1">{paymentResult === 'failed' || order.payment_status === 'failed' ? t('order.payFailedTitle') : t('order.payWaitingTitle')}</h2>
            <p className="mb-0">
              {paymentResult === 'start_failed' ? t('order.payStartFailed') : order.can_pay ? t('order.payWaitingLead', { time: formatDate(order.payment_due_at, lang) }) : t('order.payExpired')}
            </p>
          </div>
          {order.can_pay && <button type="button" className="btn btn-primary btn-lg" onClick={pay} disabled={busy}>{busy ? t('common.loading') : t('order.payNow', { method: t(`checkout.method.${order.payment_method}`) })}</button>}
        </div>
      )}
      {isNew && !paymentResult && order.status !== 'awaiting_payment' && (
        <div className="order-hero" role="status">
          <div className="eyebrow mb-2">{t('order.thanks')}</div>
          <h1 className="mb-2">{t('order.placedTitle')}</h1>
          <p className="lead mb-0">{t('order.placedLead', { phone: order.phone })}</p>
        </div>
      )}

      <div className="d-flex flex-wrap align-items-end justify-content-between gap-3 mb-4">
        <div>
          {(!isNew || order.status === 'awaiting_payment') && paymentResult !== 'success' && <h1 className="mb-1">{t('order.title')}</h1>}
          <div className="fs-5"><span className="text-muted-clay">{t('order.number')}</span> <b dir="ltr">{order.number}</b></div>
          <div className="small text-muted-clay">{formatDate(order.placed_at, lang)}</div>
        </div>
        <span className={`order-status s-${order.status}`}>{t(`orderStatus.${order.status}`)}</span>
      </div>

      <ErrorAlert error={error} />

      {stopped ? (
        <div className="alert-clay mb-4">{t(`order.${order.status}Note`)}</div>
      ) : (
        <ol className="order-steps" aria-label={t('order.progress')}>
          {STEPS.map((s, i) => (
            <li key={s} className={i < stepIdx ? 'is-done' : i === stepIdx ? 'is-now' : ''} aria-current={i === stepIdx ? 'step' : undefined}>
              <span className="dot" aria-hidden="true">{i < stepIdx ? '✓' : i + 1}</span>
              <span className="lbl">{t(`orderStatus.${s}`)}</span>
            </li>
          ))}
        </ol>
      )}

      <div className="cart-grid">
        <div className="min-w-0">
          <div className="tile mb-3">
            <h2 className="h4 mb-3">{t('order.items')}</h2>
            <ul className="cart-lines">
              {order.items.map((it, i) => (
                <li key={i} className="cart-line is-compact">
                  <span className="cl-thumb">{it.image ? <img src={it.image} alt="" loading="lazy" /> : <span className="ph-media" />}</span>
                  <div className="cl-info">
                    <div className="cl-top">
                      <span className="cl-name">{it.name}</span>
                      <span className="cl-total"><Money value={it.line_total} /></span>
                    </div>
                    <div className="cl-opts">{[it.color, it.size].filter(Boolean).join(' · ')}{(it.color || it.size) ? ' — ' : ''}{it.quantity} × <Money value={it.unit_price} /></div>
                  </div>
                </li>
              ))}
            </ul>
          </div>
          <div className="tile">
            <h2 className="h4 mb-3">{t('checkout.delivery')}</h2>
            <p className="mb-1 fw-semibold">{order.customer_name}</p>
            <p className="mb-1" dir="ltr" style={{ textAlign: 'start' }}>{order.phone}{order.alt_phone ? ` · ${order.alt_phone}` : ''}</p>
            <p className="mb-1">{order.governorate} — {order.city}</p>
            <p className="mb-0 text-muted-clay" style={{ whiteSpace: 'pre-line' }}>{order.address}</p>
            {order.notes && <p className="mt-2 mb-0 small"><b>{t('checkout.notes')}:</b> {order.notes}</p>}
          </div>
        </div>
        <aside className="summary-box">
          <h2 className="h4 mb-3">{t('cart.summary')}</h2>
          <dl className="totals">
            <div><dt>{t('cart.subtotal')}</dt><dd><Money value={order.subtotal} /></dd></div>
            {order.discount > 0 && <div className="is-disc"><dt>{t('cart.discount')} <span className="code">{order.coupon_code}</span></dt><dd>− <Money value={order.discount} /></dd></div>}
            {order.bundle_discount > 0 && <div className="is-disc"><dt>{t('cart.bundle')}</dt><dd>− <Money value={order.bundle_discount} /></dd></div>}
            <div><dt>{t('cart.shipping')}</dt><dd>{order.shipping_fee === 0 ? t('cart.free') : <Money value={order.shipping_fee} />}</dd></div>
            <div className="is-total"><dt>{t('cart.total')}</dt><dd><Money value={order.total} /></dd></div>
          </dl>
          <p className="small text-muted-clay mt-2">
            {t(`checkout.method.${order.payment_method}`)} — {t(`order.payStatus.${order.payment_status}`)}
          </p>
          {order.can_cancel && <button type="button" className="btn btn-outline-danger w-100 mt-2" onClick={() => setConfirm(true)}>{t('order.cancel')}</button>}
          {isNew && token && <p className="small text-muted-clay mt-3 mb-0">{t('order.saveLink')}</p>}
          <Link to="/" className="btn btn-outline-ink w-100 mt-3">{t('cart.continue')}</Link>
        </aside>
      </div>

      {confirm && (
        <Modal title={t('order.cancelTitle')} onClose={() => setConfirm(false)} busy={busy} footer={<>
          <button type="button" className="btn btn-outline-ink" onClick={() => setConfirm(false)} disabled={busy}>{t('order.keep')}</button>
          <button type="button" className="btn btn-danger" onClick={cancel} disabled={busy}>{busy ? t('common.loading') : t('order.cancelYes')}</button>
        </>}>
          <p className="mb-0">{t('order.cancelLead')}</p>
        </Modal>
      )}
    </section>
  )
}
