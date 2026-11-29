import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import { api } from '../lib/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  const refresh = useCallback(async () => {
    try {
      const { data } = await api.get('/auth/me')
      setUser(data.data)
      return data.data
    } catch {
      setUser(null)
      return null
    } finally {
      setReady(true)
    }
  }, [])

  useEffect(() => { refresh() }, [refresh])

  const login = useCallback(async (payload) => {
    const { data } = await api.post('/auth/login', payload)
    setUser(data.data)
    return data.data
  }, [])

  const register = useCallback(async (payload) => {
    const { data } = await api.post('/auth/register', payload)
    setUser(data.data)
    return data.data
  }, [])

  const logout = useCallback(async () => {
    try { await api.post('/auth/logout') } finally { setUser(null) }
  }, [])

  const can = useCallback(
    (perm) => !!user && (user.is_super_admin || user.permissions?.includes(perm)),
    [user],
  )

  const value = useMemo(() => ({ user, ready, login, register, logout, refresh, can, setUser }), [user, ready, login, register, logout, refresh, can])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>')
  return ctx
}
