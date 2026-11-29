import { useCallback, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

/**
 * Small form helper:
 * - submit is NEVER silently disabled: missing required fields are marked red and the first is focused
 * - busy only while the request is in flight
 * - server 422 errors map onto fields; other errors show as a banner with a code
 */
export function useForm(initial, { required = [] } = {}) {
  const { t } = useTranslation()
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const refs = useRef({})

  const bind = useCallback(
    (name) => ({
      name,
      value: values[name] ?? '',
      onChange: (e) => {
        const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value
        setValues((s) => ({ ...s, [name]: v }))
        setErrors((s) => (s[name] ? { ...s, [name]: undefined } : s))
      },
      ref: (el) => { refs.current[name] = el },
      error: errors[name],
    }),
    [values, errors],
  )

  const submit = useCallback(
    (fn) => async (e) => {
      e?.preventDefault()
      if (busy) return
      const missing = required.filter((k) => !String(values[k] ?? '').trim())
      if (missing.length) {
        setErrors(Object.fromEntries(missing.map((k) => [k, t('auth.required')])))
        setError({ message: t('auth.fixFields') })
        refs.current[missing[0]]?.focus()
        return
      }
      setBusy(true)
      setError(null)
      setErrors({})
      try {
        await fn(values)
      } catch (err) {
        const fieldErrs = Object.fromEntries(Object.entries(err?.errors || {}).map(([k, v]) => [k, v[0]]))
        setErrors(fieldErrs)
        setError(err?.message ? err : { message: t('errors.generic') })
        const first = Object.keys(fieldErrs)[0]
        if (first) refs.current[first]?.focus()
      } finally {
        setBusy(false)
      }
    },
    [busy, required, values, t],
  )

  return { values, setValues, errors, setErrors, error, setError, busy, bind, submit }
}
