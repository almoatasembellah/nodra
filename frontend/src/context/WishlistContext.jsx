import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { api } from '../lib/api'
import { useAuth } from './AuthContext'

/**
 * Wishlist: guests keep product ids in the browser; signed-in shoppers keep them
 * on the server. On sign-in the guest list is merged into the account once.
 */
const KEY = 'nodra.wishlist.v1'
const readLocal = () => {
  try {
    const ids = JSON.parse(localStorage.getItem(KEY) || '[]')
    return Array.isArray(ids) ? ids.filter(Number.isInteger).slice(0, 200) : []
  } catch { return [] }
}
const writeLocal = (ids) => { try { localStorage.setItem(KEY, JSON.stringify(ids)) } catch { /* memory only */ } }

const WishlistContext = createContext(null)

export function WishlistProvider({ children }) {
  const { user, ready } = useAuth()
  const [ids, setIds] = useState(readLocal)
  const synced = useRef(null)

  useEffect(() => {
    if (!ready) return
    if (!user) { synced.current = null; setIds(readLocal()); return }
    if (synced.current === user.id) return
    synced.current = user.id
    const local = readLocal()
    const req = local.length ? api.post('/account/wishlist/sync', { product_ids: local }) : api.get('/account/wishlist')
    req.then(({ data }) => { setIds(data.ids); writeLocal([]) }).catch(() => {})
  }, [user, ready])

  const has = useCallback((id) => ids.includes(id), [ids])

  const toggle = useCallback(async (id) => {
    const on = ids.includes(id)
    const next = on ? ids.filter((x) => x !== id) : [...ids, id]
    setIds(next) // optimistic
    if (!user) { writeLocal(next); return !on }
    try {
      const { data } = on ? await api.delete(`/account/wishlist/${id}`) : await api.post(`/account/wishlist/${id}`)
      setIds(data.ids)
    } catch { setIds(ids) } // put it back if the server refused
    return !on
  }, [ids, user])

  const value = useMemo(() => ({ ids, has, toggle, count: ids.length }), [ids, has, toggle])
  return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useWishlist() {
  const ctx = useContext(WishlistContext)
  if (!ctx) throw new Error('useWishlist must be used inside <WishlistProvider>')
  return ctx
}
