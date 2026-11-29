import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'

/**
 * The bag lives in the browser: [{ variant_id, quantity }] + an optional coupon.
 * Prices, names, stock and totals ALWAYS come from the server (/cart/quote).
 * Storage can be missing (private mode, blocked site data): we fall back to memory.
 */
const KEY = 'nodra.cart.v1'
const MAX_QTY = 10
const memory = { items: [], coupon: '' }

function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (raw && Array.isArray(raw.items)) {
      return {
        items: raw.items
          .filter((i) => Number.isInteger(i?.variant_id) && Number.isInteger(i?.quantity) && i.quantity > 0)
          .map((i) => ({ variant_id: i.variant_id, quantity: Math.min(MAX_QTY, i.quantity) }))
          .slice(0, 30),
        coupon: typeof raw.coupon === 'string' ? raw.coupon.slice(0, 40) : '',
      }
    }
  } catch { /* fall through */ }
  return { ...memory }
}

function save(state) {
  memory.items = state.items
  memory.coupon = state.coupon
  try { localStorage.setItem(KEY, JSON.stringify(state)) } catch { /* memory only */ }
}

const CartContext = createContext(null)

export function CartProvider({ children }) {
  const { i18n } = useTranslation()
  const [state, setState] = useState(load)
  const [quote, setQuote] = useState(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)
  const [governorateId, setGovernorateId] = useState(null)
  const [phone, setPhone] = useState('')
  const [drawer, setDrawer] = useState(false)
  const seq = useRef(0)

  useEffect(() => { save(state) }, [state])

  // Another tab changed the bag
  useEffect(() => {
    const onStorage = (e) => { if (e.key === KEY) setState(load()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  const refresh = useCallback(async (override) => {
    const s = override || state
    const id = ++seq.current
    if (!s.items.length) { setQuote(null); setLoading(false); return null }
    setLoading(true)
    try {
      const { data } = await api.post('/cart/quote', {
        items: s.items, coupon: s.coupon || undefined, governorate_id: governorateId || undefined, phone: phone || undefined,
      })
      if (id === seq.current) { setQuote(data.data); setError(null) }
      return data.data
    } catch (e) {
      if (id === seq.current) setError(e)
      return null
    } finally {
      if (id === seq.current) setLoading(false)
    }
  }, [state, governorateId, phone])

  // Re-price whenever the bag, coupon, governorate or language changes (debounced)
  useEffect(() => {
    const t = setTimeout(() => { refresh() }, 200)
    return () => clearTimeout(t)
  }, [refresh, i18n.resolvedLanguage])

  const add = useCallback((variantId, qty = 1) => {
    setState((s) => {
      const found = s.items.find((i) => i.variant_id === variantId)
      const items = found
        ? s.items.map((i) => (i.variant_id === variantId ? { ...i, quantity: Math.min(MAX_QTY, i.quantity + qty) } : i))
        : [...s.items, { variant_id: variantId, quantity: Math.min(MAX_QTY, qty) }]
      return { ...s, items }
    })
  }, [])

  const setQty = useCallback((variantId, qty) => {
    setState((s) => ({
      ...s,
      items: qty <= 0 ? s.items.filter((i) => i.variant_id !== variantId) : s.items.map((i) => (i.variant_id === variantId ? { ...i, quantity: Math.min(MAX_QTY, qty) } : i)),
    }))
  }, [])

  const remove = useCallback((variantId) => setQty(variantId, 0), [setQty])
  const setCoupon = useCallback((coupon) => setState((s) => ({ ...s, coupon: (coupon || '').trim().toUpperCase() })), [])
  const clear = useCallback(() => { setState({ items: [], coupon: '' }); setQuote(null) }, [])

  /** Accept what the server says is possible (drop sold-out lines, lower quantities). */
  const acceptQuote = useCallback((q) => {
    const items = (q?.lines || []).filter((l) => l.available && l.quantity > 0).map((l) => ({ variant_id: l.variant_id, quantity: l.quantity }))
    setState((s) => ({ ...s, items }))
  }, [])

  const count = state.items.reduce((n, i) => n + i.quantity, 0)

  const value = useMemo(() => ({
    items: state.items, coupon: state.coupon, count, quote, loading, error,
    add, setQty, remove, setCoupon, clear, refresh, acceptQuote, setQuote,
    governorateId, setGovernorateId, phone, setPhone,
    drawer, openDrawer: () => setDrawer(true), closeDrawer: () => setDrawer(false),
  }), [state, count, quote, loading, error, add, setQty, remove, setCoupon, clear, refresh, acceptQuote, governorateId, phone, drawer])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useCart() {
  const ctx = useContext(CartContext)
  if (!ctx) throw new Error('useCart must be used inside <CartProvider>')
  return ctx
}
