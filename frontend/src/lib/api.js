import axios from 'axios'
import i18n from '../i18n'

/**
 * One axios instance for the Laravel API.
 * Auth = Sanctum SPA session cookie (httpOnly), never a token in localStorage.
 * Same origin in dev (Vite proxy) and production (Laravel serves the SPA).
 */
export const api = axios.create({
  baseURL: '/api/v1',
  withCredentials: true,
  withXSRFToken: true,
  headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
  timeout: 20000,
})

let csrfReady = null
export function ensureCsrf(force = false) {
  const hasCookie = document.cookie.split('; ').some((c) => c.startsWith('XSRF-TOKEN='))
  if (!force && hasCookie) return Promise.resolve()
  if (!csrfReady || force) {
    csrfReady = axios.get('/sanctum/csrf-cookie', { withCredentials: true }).finally(() => { csrfReady = null })
  }
  return csrfReady
}

api.interceptors.request.use(async (config) => {
  config.headers['X-Locale'] = i18n.resolvedLanguage || 'ar'
  if (!['get', 'head', 'options'].includes((config.method || 'get').toLowerCase())) {
    await ensureCsrf()
  }
  return config
})

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const cfg = error.config
    // Expired CSRF token / session: refresh the cookie once and retry
    if (error.response?.status === 419 && cfg && !cfg.__retried) {
      cfg.__retried = true
      await ensureCsrf(true)
      return api(cfg)
    }
    return Promise.reject(normalizeError(error))
  },
)

/** Every error becomes { status, message (user's language), code, errors{field:[msg]} } */
export function normalizeError(error) {
  if (error?.__normalized) return error
  const res = error?.response
  const t = i18n.t.bind(i18n)
  const out = {
    __normalized: true,
    status: res?.status ?? 0,
    message: res?.data?.message || (res ? t('errors.generic') : t('errors.network')),
    code: res?.data?.code || (res ? `HTTP_${res.status}` : 'NETWORK'),
    errors: res?.data?.errors || {},
    quote: res?.data?.quote, // CART_CHANGED: the fresh bag from the server
  }
  return out
}

/** First message for a field from a normalized error. */
export const fieldError = (err, field) => err?.errors?.[field]?.[0]
