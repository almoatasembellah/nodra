import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import Icon from './Icon'

/**
 * A button that opens a small floating panel under it.
 * - closes on outside click, Escape (focus returns to the button) and route change by the caller
 * - opens upward when there is no room below, and never runs past the screen edge
 * - `children` may be a function: ({ close }) => …
 */
export function Dropdown({ label, ariaLabel, icon, caret = true, className = '', btnClass = 'dd-btn', panelClass = '', align = 'end', role = 'dialog', children }) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const [side, setSide] = useState(align)
  const wrap = useRef(null)
  const btn = useRef(null)
  const panel = useRef(null)
  const id = useId()

  const close = (focus = false) => { setOpen(false); if (focus) btn.current?.focus() }

  useLayoutEffect(() => {
    if (!open || !panel.current || !btn.current) return
    const b = btn.current.getBoundingClientRect()
    const h = panel.current.offsetHeight
    setUp(b.bottom + h + 12 > window.innerHeight && b.top - h - 12 > 0)
    // keep the panel on screen: switch sides if it would run past the left/right edge
    const p = panel.current.getBoundingClientRect()
    if (p.left < 8 || p.right > window.innerWidth - 8) setSide((s) => (s === 'end' ? 'start' : 'end'))
  }, [open])

  useEffect(() => {
    if (!open) return
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false) }
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); close(true) }
      if (role === 'menu' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
        const items = [...(panel.current?.querySelectorAll('[role="menuitem"]:not([disabled])') || [])]
        if (!items.length) return
        e.preventDefault()
        const i = items.indexOf(document.activeElement)
        const n = e.key === 'ArrowDown' ? (i + 1) % items.length : (i - 1 + items.length) % items.length
        items[n].focus()
      }
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey, true)
    if (role === 'menu') panel.current?.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true })
    return () => { document.removeEventListener('pointerdown', onDown); document.removeEventListener('keydown', onKey, true) }
  }, [open, role])

  return (
    <div ref={wrap} className={`dd ${className}`}>
      <button ref={btn} type="button" className={btnClass} aria-haspopup={role === 'menu' ? 'menu' : 'dialog'} aria-expanded={open} aria-controls={open ? id : undefined} aria-label={ariaLabel} onClick={() => { setSide(align); setOpen((o) => !o) }}>
        {icon && <Icon name={icon} size={20} />}
        {label && <span className="dd-label">{label}</span>}
        {caret && <Icon name="chevD" size={16} className="dd-caret" />}
      </button>
      {open && (
        <div ref={panel} id={id} role={role} className={`dd-panel align-${side}${up ? ' is-up' : ''} ${panelClass}`}>
          {typeof children === 'function' ? children({ close }) : children}
        </div>
      )}
    </div>
  )
}

/**
 * "⋯" actions menu for a row. items: { label, icon, onClick | to | href, danger, disabled, hidden }
 */
export function RowMenu({ items, ariaLabel, label, icon = 'dots', btnClass = 'btn-icon dd-dots', caret = false }) {
  const list = items.filter((i) => i && !i.hidden)
  if (!list.length) return null
  return (
    <Dropdown role="menu" icon={icon} label={label} caret={caret} ariaLabel={ariaLabel} btnClass={btnClass}>
      {({ close }) => list.map((it, n) => {
        const cls = `dd-item${it.danger ? ' is-danger' : ''}`
        const body = <>{it.icon && <Icon name={it.icon} size={18} />}<span>{it.label}</span></>
        if (it.to) return <Link key={n} role="menuitem" className={cls} to={it.to} target={it.target} onClick={() => close()}>{body}</Link>
        if (it.href) return <a key={n} role="menuitem" className={cls} href={it.href} target="_blank" rel="noopener noreferrer" onClick={() => close()}>{body}</a>
        return <button key={n} type="button" role="menuitem" className={cls} disabled={it.disabled} onClick={() => { close(); it.onClick?.() }}>{body}</button>
      })}
    </Dropdown>
  )
}

/**
 * A select-like dropdown with counts: options { value, label, count }
 */
export function PickMenu({ value, options, onChange, ariaLabel, prefix }) {
  const cur = options.find((o) => o.value === value) || options[0]
  return (
    <Dropdown role="menu" ariaLabel={ariaLabel} btnClass="dd-btn dd-select" align="start"
      label={<>{prefix && <span className="dd-prefix">{prefix}</span>}{cur.label}{cur.count != null && <span className="dd-count">{cur.count}</span>}</>}>
      {({ close }) => options.map((o) => (
        <button key={o.value || 'all'} type="button" role="menuitem" className={`dd-item${o.value === value ? ' is-on' : ''}`} onClick={() => { close(true); onChange(o.value) }}>
          <span className="dd-check">{o.value === value && <Icon name="check" size={16} />}</span>
          <span className="flex-grow-1">{o.label}</span>
          {o.count != null && <span className="dd-count">{o.count}</span>}
        </button>
      ))}
    </Dropdown>
  )
}

/**
 * Shows the first `max` chips, the rest in a small dropdown ("+3")
 */
export function ChipsMore({ chips, max = 3, moreLabel }) {
  const shown = chips.slice(0, max)
  const rest = chips.slice(max)
  return (
    <>
      {shown.map((c) => <span key={c.key} className={`chip ${c.className || ''}`}>{c.label}</span>)}
      {rest.length > 0 && (
        <Dropdown caret={false} btnClass="chip chip-more" label={`+${rest.length}`} ariaLabel={moreLabel} align="start" panelClass="dd-chips">
          {rest.map((c) => <span key={c.key} className={`chip ${c.className || ''}`}>{c.label}</span>)}
        </Dropdown>
      )}
    </>
  )
}
