import { forwardRef, useId, useState } from 'react'
import { useTranslation } from 'react-i18next'
import Icon from './Icon'

/** Labelled input with hint + error (red border, message, aria wiring). */
const Field = forwardRef(function Field({ label, hint, error, type = 'text', optional, className = '', ...rest }, ref) {
  const { t } = useTranslation()
  const id = useId()
  const [show, setShow] = useState(false)
  const isPassword = type === 'password'
  const describedBy = [hint && `${id}-h`, error && `${id}-e`].filter(Boolean).join(' ') || undefined

  return (
    <div className={`mb-3 ${className}`}>
      <label htmlFor={id} className="form-label">
        {label}
        {optional && <span className="text-muted-clay fw-normal"> ({t('common.optional')})</span>}
      </label>
      <div className={isPassword ? 'position-relative' : undefined}>
        <input
          ref={ref}
          id={id}
          type={isPassword && show ? 'text' : type}
          className={`form-control${error ? ' is-invalid' : ''}`}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={describedBy}
          style={isPassword ? { paddingInlineEnd: '3.25rem' } : undefined}
          {...rest}
        />
        {isPassword && (
          <button
            type="button"
            className="btn-icon position-absolute top-50 translate-middle-y"
            style={{ insetInlineEnd: '3px' }}
            onClick={() => setShow((s) => !s)}
            aria-label={show ? t('auth.hidePassword') : t('auth.showPassword')}
          >
            <Icon name={show ? 'eyeOff' : 'eye'} />
          </button>
        )}
      </div>
      {hint && !error && <div id={`${id}-h`} className="form-text text-muted-clay">{hint}</div>}
      {error && <div id={`${id}-e`} className="field-error" role="alert">{error}</div>}
    </div>
  )
})

export default Field

export function ErrorAlert({ error }) {
  const { t } = useTranslation()
  if (!error) return null
  return (
    <div className="alert-clay mb-3" role="alert">
      <div>{error.message}</div>
      {error.code && <div className="code">{t('errors.code', { code: error.code })}</div>}
    </div>
  )
}
