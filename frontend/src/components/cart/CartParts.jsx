import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatPrice } from '../../lib/format'
import { useCart } from '../../context/CartContext'
import Icon from '../ui/Icon'

export function Money({ value }) {
  const { i18n } = useTranslation()
  return <>{formatPrice(value, i18n.resolvedLanguage)}</>
}

/** One bag line from the server quote, with a quantity stepper. */
export function CartLine({ line, compact = false }) {
  const { t } = useTranslation()
  const { setQty, remove } = useCart()
  const unavailable = !line.available

  return (
    <li className={`cart-line${compact ? ' is-compact' : ''}${unavailable ? ' is-off' : ''}`}>
      <span className="cl-thumb" aria-hidden="true">
        {line.image ? <img src={line.image} alt="" loading="lazy" /> : <span className="ph-media" />}
      </span>
      <div className="cl-info">
        <div className="cl-top">
          {line.slug
            ? <span className="cl-name">{line.name}</span>
            : <span className="cl-name">{t('cart.unavailableItem')}</span>}
          {!unavailable && <span className="cl-total"><Money value={line.line_total} /></span>}
        </div>
        {(line.color || line.size) && (
          <div className="cl-opts">
            {line.color_hex && <span className="swatch-dot" style={{ background: line.color_hex }} />}
            {[line.color, line.size].filter(Boolean).join(' · ')}
          </div>
        )}
        {line.issue === 'reduced' && <div className="cl-issue">{t('cart.reduced', { count: line.max_quantity })}</div>}
        {line.issue === 'sold_out' && <div className="cl-issue">{t('cart.soldOut')}</div>}
        {line.issue === 'unavailable' && <div className="cl-issue">{t('cart.unavailable')}</div>}
        <div className="cl-bottom">
          {!unavailable && (
            <div className="qty" role="group" aria-label={t('cart.quantity')}>
              <button type="button" onClick={() => setQty(line.variant_id, line.quantity - 1)} aria-label={t('cart.less')}>−</button>
              <span aria-live="polite">{line.quantity}</span>
              <button type="button" onClick={() => setQty(line.variant_id, line.quantity + 1)} disabled={line.quantity >= line.max_quantity} aria-label={t('cart.more')}>+</button>
            </div>
          )}
          {!unavailable && !compact && <span className="cl-unit text-muted-clay"><Money value={line.unit_price} /></span>}
          <button type="button" className="btn-link-clay small ms-auto" onClick={() => remove(line.variant_id)}>{t('cart.remove')}</button>
        </div>
      </div>
    </li>
  )
}

export function FreeShippingBar({ quote }) {
  const { t } = useTranslation()
  const fs = quote?.free_shipping
  if (!fs?.threshold) return null
  const done = fs.remaining === 0
  const pct = Math.min(100, Math.round(((fs.threshold - (fs.remaining ?? 0)) / fs.threshold) * 100))
  return (
    <div className={`free-ship${done ? ' is-done' : ''}`}>
      <div className="fs-text">{done ? t('cart.freeShipDone') : <>{t('cart.freeShipLeft')} <b><Money value={fs.remaining} /></b></>}</div>
      <div className="fs-bar" aria-hidden="true"><span style={{ width: `${pct}%` }} /></div>
    </div>
  )
}

export function Totals({ quote, showShipping = true }) {
  const { t } = useTranslation()
  if (!quote) return null
  return (
    <dl className="totals">
      <div><dt>{t('cart.subtotal')}</dt><dd><Money value={quote.subtotal} /></dd></div>
      {quote.discount > 0 && <div className="is-disc"><dt>{t('cart.discount')} <span className="code">{quote.coupon?.code}</span></dt><dd>− <Money value={quote.discount} /></dd></div>}
      {quote.bundle_discount > 0 && <div className="is-disc"><dt>{t('cart.bundle')}</dt><dd>− <Money value={quote.bundle_discount} /></dd></div>}
      {showShipping && (
        <div>
          <dt>{t('cart.shipping')}{quote.governorate ? ` — ${quote.governorate.name}` : ''}</dt>
          <dd>{quote.shipping === null ? <span className="text-muted-clay small">{t('cart.shippingLater')}</span> : quote.shipping === 0 ? t('cart.free') : <Money value={quote.shipping} />}</dd>
        </div>
      )}
      <div className="is-total"><dt>{t('cart.total')}</dt><dd><Money value={quote.total} /></dd></div>
    </dl>
  )
}

export function CouponBox() {
  const { t } = useTranslation()
  const { coupon, setCoupon, quote, loading } = useCart()
  const [open, setOpen] = useState(!!coupon)
  const [code, setCode] = useState(coupon)
  useEffect(() => setCode(coupon), [coupon])
  const c = quote?.coupon

  if (!open) return <button type="button" className="btn-link-clay small" onClick={() => setOpen(true)}>{t('cart.haveCoupon')}</button>
  return (
    <div className="coupon-box">
      <form className="d-flex gap-2" onSubmit={(e) => { e.preventDefault(); setCoupon(code) }}>
        <label className="visually-hidden" htmlFor="coupon">{t('cart.couponLabel')}</label>
        <input id="coupon" className="form-control" dir="ltr" placeholder={t('cart.couponLabel')} value={code} maxLength={40} onChange={(e) => setCode(e.target.value.toUpperCase())} autoCapitalize="characters" />
        {coupon && c?.applied
          ? <button type="button" className="btn btn-outline-ink" onClick={() => { setCoupon(''); setCode('') }}>{t('cart.removeCoupon')}</button>
          : <button type="submit" className="btn btn-outline-ink" disabled={loading && !!coupon}>{t('cart.apply')}</button>}
      </form>
      {coupon && c && <div className={`small mt-2 ${c.applied ? 'text-success' : 'field-error'}`} role="status">{c.message}</div>}
    </div>
  )
}

/** Slide-in bag after "Add to bag" (and from the header bag icon). */
export function CartDrawer() {
  const { t } = useTranslation()
  const { drawer, closeDrawer, quote, items, loading } = useCart()
  const close = useRef(closeDrawer)
  useEffect(() => { close.current = closeDrawer })

  useEffect(() => {
    if (!drawer) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const k = (e) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', k)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', k) }
  }, [drawer])

  if (!drawer) return null
  const lines = quote?.lines || []

  return (
    <>
      <div className="drawer-backdrop" onClick={closeDrawer} />
      <aside className="cart-drawer" role="dialog" aria-modal="true" aria-label={t('cart.title')}>
        <div className="cd-head">
          <h2 className="h4 m-0">{t('cart.title')} {items.length > 0 && <span className="text-muted-clay fs-6">({quote?.count ?? '…'})</span>}</h2>
          <button type="button" className="btn-icon" onClick={closeDrawer} aria-label={t('nav.close')} autoFocus><Icon name="close" /></button>
        </div>
        {!items.length ? (
          <div className="cd-empty">
            <Icon name="bag" size={40} />
            <p>{t('cart.empty')}</p>
            <Link to="/" className="btn btn-primary" onClick={closeDrawer}>{t('cart.startShopping')}</Link>
          </div>
        ) : (
          <>
            <div className="cd-body">
              <FreeShippingBar quote={quote} />
              {!quote && loading && <p className="text-muted-clay">{t('common.loading')}</p>}
              <ul className="cart-lines">{lines.map((l) => <CartLine key={l.variant_id} line={l} compact />)}</ul>
            </div>
            <div className="cd-foot">
              {quote && <div className="d-flex justify-content-between fw-bold mb-3"><span>{t('cart.subtotal')}</span><Money value={quote.subtotal - quote.discount - (quote.bundle_discount || 0)} /></div>}
              <Link to="/checkout" className="btn btn-primary w-100 mb-2" onClick={closeDrawer}>{t('cart.checkout')}</Link>
              <Link to="/cart" className="btn btn-outline-ink w-100" onClick={closeDrawer}>{t('cart.viewBag')}</Link>
            </div>
          </>
        )}
      </aside>
    </>
  )
}
