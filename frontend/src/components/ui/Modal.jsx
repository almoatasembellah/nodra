import { useEffect, useId, useLayoutEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { useTranslation } from 'react-i18next'
import gsap from 'gsap'
import Icon from './Icon'

/**
 * Centered dialog with dimmed backdrop, clear title and obvious primary/cancel actions.
 * The entrance animation runs ONCE per opening: onClose is kept in a ref so parent
 * re-renders (new function each time) never replay it.
 */
export default function Modal({ title, children, footer, onClose, wide = false, busy = false }) {
  const { t } = useTranslation()
  const titleId = useId()
  const panel = useRef(null)
  const close = useRef(onClose)
  const busyRef = useRef(busy)
  useLayoutEffect(() => { close.current = onClose; busyRef.current = busy })

  useEffect(() => {
    const prevFocus = document.activeElement
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'

    const el = panel.current
    const first = el?.querySelector('input:not([type=hidden]):not([disabled]), select, textarea')
    ;(first || el)?.focus({ preventScroll: true })

    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      gsap.fromTo(el, { opacity: 0, y: 20, scale: 0.985 }, { opacity: 1, y: 0, scale: 1, duration: 0.35, ease: 'power3.out', clearProps: 'transform,opacity' })
    }

    const onKey = (e) => {
      if (e.key === 'Escape' && !busyRef.current) close.current?.()
      if (e.key === 'Tab' && el) {
        const f = el.querySelectorAll('button:not([disabled]), [href], input:not([disabled]), select, textarea, [tabindex]:not([tabindex="-1"])')
        if (!f.length) return
        const [a, z] = [f[0], f[f.length - 1]]
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus() }
        else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus() }
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prevOverflow
      prevFocus?.focus?.({ preventScroll: true })
    }
  }, [])

  return createPortal(
    <div className="nd-modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) onClose?.() }}>
      <div ref={panel} className={`nd-modal${wide ? ' is-wide' : ''}`} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1}>
        <div className="nd-modal-head">
          <h2 id={titleId} className="truncate">{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} disabled={busy} aria-label={t('nav.close')}><Icon name="close" /></button>
        </div>
        <div className="nd-modal-body">{children}</div>
        {footer && <div className="nd-modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
