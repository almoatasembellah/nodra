import { useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useCart } from '../context/CartContext'
import Field, { ErrorAlert } from '../components/ui/Field'
import { CartLine, CouponBox, FreeShippingBar, Totals } from '../components/cart/CartParts'
import Icon from '../components/ui/Icon'

// Numbered card for each part of the form
function Step({ n, icon, title, children, aside }) {
  return (
    <fieldset className="co-card">
      <legend className="co-head">
        <span className="co-num" aria-hidden="true">{n}</span>
        <span className="co-title"><Icon name={icon} size={20} />{title}</span>
      </legend>
      {aside}
      {children}
    </fieldset>
  )
}

const REQUIRED = ['customer_name', 'phone', 'governorate_id', 'city', 'address']
const toLatinDigits = (s) => s.replace(/[٠-٩]/g, (d) => '٠١٢٣٤٥٦٧٨٩'.indexOf(d)).replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))

export default function Checkout() {
  const { t } = useTranslation()
  const nav = useNavigate()
  const { user } = useAuth()
  const cart = useCart()
  const { items, quote, coupon, setGovernorateId, setPhone, setQuote, acceptQuote, clear } = cart
  const [govs, setGovs] = useState([])
  const [v, setV] = useState({ customer_name: '', phone: '', alt_phone: '', email: '', governorate_id: '', city: '', address: '', notes: '' })
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [placed, setPlaced] = useState(false)
  const refs = useRef({})

  const [methods, setMethods] = useState(['cod'])
  const [method, setMethod] = useState('cod')
  const [window_, setWindow] = useState(30)

  useEffect(() => { api.get('/governorates').then(({ data }) => setGovs(data.data)).catch(setError) }, [])
  useEffect(() => {
    api.get('/checkout/config').then(({ data }) => {
      const m = data.data.payment_methods?.length ? data.data.payment_methods : ['cod']
      setMethods(m)
      setMethod((cur) => (m.includes(cur) ? cur : m[0]))
      setWindow(data.data.payment_window_minutes || 30)
    }).catch(() => {})
  }, [])

  // Signed in: prefill from her account / last order
  useEffect(() => {
    if (!user) return
    setV((s) => ({ ...s, customer_name: s.customer_name || user.name, email: s.email || user.email, phone: s.phone || user.phone || '' }))
    api.get('/account/last-address').then(({ data }) => {
      if (!data.data) return
      setV((s) => Object.fromEntries(Object.entries(s).map(([k, val]) => [k, val || (data.data[k] ?? '')])))
    }).catch(() => {})
  }, [user])

  // Shipping + per-customer coupon checks follow the form
  useEffect(() => { setGovernorateId(v.governorate_id ? Number(v.governorate_id) : null) }, [v.governorate_id, setGovernorateId])
  useEffect(() => {
    const p = toLatinDigits(v.phone).replace(/\D/g, '')
    setPhone(p.length >= 10 ? p : '')
  }, [v.phone, setPhone])
  useEffect(() => () => setGovernorateId(null), [setGovernorateId])

  if (!items.length && !placed) return <Navigate to="/cart" replace />
  if (placed) return <div className="container-xxl py-5 text-center text-muted-clay" role="status">{t('checkout.redirecting')}</div>

  const set = (k) => (e) => { setV((s) => ({ ...s, [k]: e.target.value })); setErrors((s) => ({ ...s, [k]: undefined })) }
  const bind = (k) => ({ value: v[k], onChange: set(k), error: errors[k], ref: (el) => { refs.current[k] = el } })

  const submit = async (e) => {
    e.preventDefault()
    if (busy) return
    const missing = REQUIRED.filter((k) => !String(v[k]).trim())
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((k) => [k, t('auth.required')])))
      setError({ message: t('auth.fixFields') })
      refs.current[missing[0]]?.focus()
      return
    }
    if (quote?.has_issues) { window.scrollTo({ top: 0, behavior: 'smooth' }); return } // the banner says what to do
    setBusy(true); setError(null); setErrors({})
    try {
      const { data } = await api.post('/checkout', {
        ...v,
        phone: toLatinDigits(v.phone),
        alt_phone: v.alt_phone ? toLatinDigits(v.alt_phone) : null,
        email: v.email || null,
        governorate_id: Number(v.governorate_id),
        items,
        coupon: coupon || null,
        expected_total: quote?.total,
        payment_method: method,
      })
      setPlaced(true)
      clear()
      const orderUrl = `/order/${data.data.number}?token=${encodeURIComponent(data.token)}&new=1`
      if (data.payment?.redirect_url) {
        window.location.assign(data.payment.redirect_url) // Paymob (or the local test page)
        return
      }
      nav(data.payment?.error ? `${orderUrl}&payment=start_failed` : orderUrl, { replace: true })
    } catch (err) {
      if (err.code === 'CART_CHANGED' && err.status === 409) {
        // show what changed, then let her confirm the new bag
        // the "bag changed" banner (driven by the fresh quote) explains it; no second error box
        if (err.quote) setQuote(err.quote)
        else {
          try { const raw = await api.post('/cart/quote', { items, coupon: coupon || undefined, governorate_id: Number(v.governorate_id) }); setQuote(raw.data.data) } catch { /* keep old */ }
        }
        window.scrollTo({ top: 0, behavior: 'smooth' })
      } else {
        const fe = Object.fromEntries(Object.entries(err.errors || {}).map(([k, m]) => [k, m[0]]))
        setErrors(fe)
        setError(err)
        const first = REQUIRED.concat(['alt_phone', 'email', 'notes']).find((k) => fe[k])
        if (first) refs.current[first]?.focus()
      }
    } finally { setBusy(false) }
  }

  const gov = govs.find((g) => String(g.id) === String(v.governorate_id))

  return (
    <section className="container-xxl checkout-page">
      <div className="co-top">
        <h1 className="mb-0">{t('checkout.title')}</h1>
        <ol className="co-progress" aria-label={t('checkout.title')}>
          <li className="is-done"><Link to="/cart"><span className="dot"><Icon name="check" size={14} /></span>{t('checkout.steps.bag')}</Link></li>
          <li className="is-now" aria-current="step"><span className="dot">2</span>{t('checkout.steps.details')}</li>
          <li><span className="dot">3</span>{t('checkout.steps.done')}</li>
        </ol>
      </div>

      <form className="cart-grid" onSubmit={submit} noValidate>
        <div className="min-w-0">
          <ErrorAlert error={error} />
          {quote?.has_issues && (
            <div className="alert-clay mb-3 d-flex flex-wrap gap-3 align-items-center justify-content-between">
              <span>{t('cart.changedNote')}</span>
              <button type="button" className="btn btn-outline-ink" onClick={() => acceptQuote(quote)}>{t('cart.update')}</button>
            </div>
          )}

          <Step n={1} icon="user" title={t('checkout.contact')}
            aside={!user && <p className="co-note">{t('checkout.guestNote')} <Link to="/login?next=/checkout">{t('nav.signIn')}</Link></p>}>
            <Field label={t('checkout.name')} autoComplete="name" {...bind('customer_name')} />
            <div className="row g-0 gx-md-3">
              <div className="col-md-6"><Field label={t('auth.phone')} type="tel" inputMode="tel" autoComplete="tel" dir="ltr" hint={t('checkout.phoneHint')} {...bind('phone')} /></div>
              <div className="col-md-6"><Field label={t('checkout.altPhone')} type="tel" inputMode="tel" dir="ltr" optional {...bind('alt_phone')} /></div>
            </div>
            <Field label={t('auth.email')} type="email" inputMode="email" autoComplete="email" dir="ltr" optional hint={t('checkout.emailHint')} className="mb-0" {...bind('email')} />
          </Step>

          <Step n={2} icon="truck" title={t('checkout.delivery')}>
            <div className="row g-0 gx-md-3">
            <div className="col-md-6 mb-3">
              <label className="form-label" htmlFor="gov">{t('checkout.governorate')}</label>
              <select id="gov" ref={(el) => { refs.current.governorate_id = el }} className={`form-select${errors.governorate_id ? ' is-invalid' : ''}`} value={v.governorate_id} onChange={set('governorate_id')} autoComplete="address-level1">
                <option value="">{t('checkout.chooseGov')}</option>
                {govs.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
              </select>
              {errors.governorate_id && <div className="field-error">{errors.governorate_id}</div>}
              {gov && <div className="co-eta"><Icon name="truck" size={16} />{t('checkout.eta', { min: gov.days[0], max: gov.days[1] })}</div>}
            </div>
            <div className="col-md-6"><Field label={t('checkout.city')} autoComplete="address-level2" {...bind('city')} /></div>
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="addr">{t('checkout.address')}</label>
              <textarea id="addr" ref={(el) => { refs.current.address = el }} rows={3} className={`form-control${errors.address ? ' is-invalid' : ''}`} placeholder={t('checkout.addressPh')} value={v.address} onChange={set('address')} autoComplete="street-address" />
              {errors.address && <div className="field-error">{errors.address}</div>}
            </div>
            <div>
              <label className="form-label" htmlFor="notes">{t('checkout.notes')} <span className="text-muted-clay fw-normal">({t('common.optional')})</span></label>
              <textarea id="notes" ref={(el) => { refs.current.notes = el }} rows={2} className="form-control" placeholder={t('checkout.notesPh')} value={v.notes} onChange={set('notes')} maxLength={500} />
            </div>
          </Step>

          <Step n={3} icon="ticket" title={t('checkout.payment')}>
            <div className="pay-grid" role="radiogroup" aria-label={t('checkout.payment')}>
              {methods.map((m) => (
                <label key={m} className={`pay-opt${method === m ? ' is-on' : ''}`}>
                  <input type="radio" name="pay" value={m} checked={method === m} onChange={() => setMethod(m)} />
                  <span className="pay-mark" aria-hidden="true"><Icon name="check" size={14} /></span>
                  <span className="pay-txt">
                    <b>{t(`checkout.method.${m}`)}</b>
                    <span className="d-block small text-muted-clay">{t(`checkout.methodNote.${m}`)}</span>
                  </span>
                </label>
              ))}
            </div>
            {method !== 'cod' && <p className="co-note mt-3 mb-0">{t('checkout.onlineNote', { minutes: window_ })}</p>}
          </Step>
        </div>

        <aside className="summary-box">
          <h2 className="h4 mb-3">{t('cart.summary')}</h2>
          <ul className="cart-lines">{quote?.lines.map((l) => <CartLine key={l.variant_id} line={l} compact />)}</ul>
          <FreeShippingBar quote={quote} />
          <CouponBox />
          <Totals quote={quote} />
          <button type="submit" className="btn btn-primary btn-lg w-100 mt-3" disabled={busy}>
            {busy ? t('checkout.placing') : method === 'cod' ? t('checkout.place') : t('checkout.placePay')}
          </button>
          <p className="small text-muted-clay mt-3 mb-0">{method === 'cod' ? t('checkout.confirmNote') : t('checkout.payRedirectNote')}</p>
          <p className="co-secure"><Icon name="key" size={16} />{t('checkout.secure')}</p>
        </aside>
      </form>
    </section>
  )
}
