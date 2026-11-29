import { useEffect, useMemo, useRef, useState } from 'react'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import gsap from 'gsap'
import { useAuth } from '../context/AuthContext'
import Icon from '../components/ui/Icon'
import { Dropdown } from '../components/ui/Dropdown'
import LanguageSwitch from '../components/layout/LanguageSwitch'
import { Wordmark } from '../components/layout/StoreLayout'

// Absolute paths only (relative links inside /admin/* would stack: /admin/staff/staff…)
// perm = any of these grants the page
export const ADMIN_NAV = [
  { group: 'sales', to: '/admin', icon: 'grid', key: 'admin.overview', perm: ['dashboard.view'], end: true },
  { group: 'sales', to: '/admin/orders', icon: 'bag', key: 'admin.orders', perm: ['orders.view', 'orders.manage'] },
  { group: 'sales', to: '/admin/customers', icon: 'user', key: 'admin.customers', perm: ['customers.view'] },
  { group: 'sales', to: '/admin/coupons', icon: 'ticket', key: 'admin.coupons', perm: ['coupons.manage'] },
  { group: 'sales', to: '/admin/shipping', icon: 'truck', key: 'admin.shipping', perm: ['shipping.manage'] },
  { group: 'catalog', to: '/admin/products', icon: 'tag', key: 'admin.products', perm: ['products.view', 'products.manage'] },
  { group: 'catalog', to: '/admin/categories', icon: 'folder', key: 'admin.categories', perm: ['categories.manage', 'products.view', 'products.manage'] },
  { group: 'catalog', to: '/admin/options', icon: 'palette', key: 'admin.options', perm: ['products.view', 'products.manage'] },
  { group: 'catalog', to: '/admin/reviews', icon: 'star', key: 'admin.reviews', perm: ['reviews.manage'], off: true },
  { group: 'content', to: '/admin/home', icon: 'home', key: 'admin.home', perm: ['content.manage'], off: true },
  { group: 'content', to: '/admin/looks', icon: 'sparkle', key: 'admin.looks', perm: ['looks.manage'] },
  { group: 'content', to: '/admin/pages', icon: 'doc', key: 'admin.pages', perm: ['content.manage'] },
  { group: 'team', to: '/admin/staff', icon: 'team', key: 'admin.staff', perm: ['users.manage'] },
  { group: 'team', to: '/admin/roles', icon: 'key', key: 'admin.roles', perm: ['users.manage'] },
  { group: 'team', to: '/admin/settings', icon: 'gear', key: 'admin.settings', perm: ['settings.manage'] },
]
// off: the store is the Looks page only, so the home builder and product reviews have nowhere to show (routes kept)
const GROUPS = ['sales', 'catalog', 'content', 'team']

function useMyNav() {
  const { can } = useAuth()
  return useMemo(() => ADMIN_NAV.filter((n) => !n.off && n.perm.some(can)), [can])
}

function NavGroups() {
  const { t } = useTranslation()
  const mine = useMyNav()
  return GROUPS.map((g) => {
    const items = mine.filter((n) => n.group === g)
    if (!items.length) return null
    return (
      <div key={g} className="nav-group">
        <div className="nav-group-title">{t(`admin.groups.${g}`)}</div>
        {items.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.end}><span className="nav-ico"><Icon name={n.icon} /></span><span className="truncate">{t(n.key)}</span></NavLink>
        ))}
      </div>
    )
  })
}

// Type a page name and press Enter. Ctrl/⌘+K focuses it from anywhere.
function QuickJump({ autoFocus = false }) {
  const { t } = useTranslation()
  const nav = useNavigate()
  const mine = useMyNav()
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [hi, setHi] = useState(0)
  const input = useRef(null)
  const wrap = useRef(null)

  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k' && input.current?.offsetParent) { e.preventDefault(); input.current.focus(); setOpen(true) }
    }
    const onDown = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false) }
    document.addEventListener('keydown', onKey)
    document.addEventListener('pointerdown', onDown)
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('pointerdown', onDown) }
  }, [])

  const term = q.trim().toLowerCase()
  const hits = mine.filter((n) => !term || t(n.key).toLowerCase().includes(term) || t(`admin.groups.${n.group}`).toLowerCase().includes(term) || n.to.includes(term))
  const go = (n) => { if (!n) return; nav(n.to); setQ(''); setOpen(false); input.current?.blur() }

  return (
    <div ref={wrap} className="quick-jump">
      <Icon name="search" size={18} className="qj-ico" />
      <input
        ref={input} type="search" className="form-control" value={q} autoFocus={autoFocus}
        placeholder={t('admin.jump.ph')} aria-label={t('admin.jump.ph')} role="combobox" aria-expanded={open} aria-autocomplete="list"
        onFocus={() => setOpen(true)}
        onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true) }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setHi((h) => Math.min(h + 1, hits.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)) }
          if (e.key === 'Enter') { e.preventDefault(); go(hits[hi]) }
          if (e.key === 'Escape') { setOpen(false); input.current?.blur() }
        }}
      />
      <kbd className="qj-kbd">Ctrl K</kbd>
      {open && (
        <div className="dd-panel qj-panel" role="listbox">
          {hits.length === 0 && <div className="qj-empty">{t('admin.jump.none')}</div>}
          {hits.map((n, i) => (
            <button key={n.to} type="button" role="option" aria-selected={i === hi} className={`dd-item${i === hi ? ' is-hi' : ''}`} onMouseEnter={() => setHi(i)} onClick={() => go(n)}>
              <span className="nav-ico"><Icon name={n.icon} size={18} /></span>
              <span className="flex-grow-1 truncate">{t(n.key)}</span>
              <span className="qj-group">{t(`admin.groups.${n.group}`)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

function UserMenu({ onSignOut }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const initial = (user.name || '?').trim().charAt(0).toUpperCase()
  return (
    <Dropdown btnClass="user-btn" ariaLabel={t('admin.account')} label={<><span className="avatar-sm">{initial}</span><span className="user-nm truncate">{user.name}</span></>} panelClass="user-panel">
      {({ close }) => (
        <>
          <div className="user-card">
            <span className="avatar-sm lg">{initial}</span>
            <div className="min-w-0">
              <div className="fw-semibold truncate">{user.name}</div>
              <div className="small text-muted-clay truncate" dir="ltr">{user.email}</div>
              {user.is_super_admin && <span className="chip is-super mt-1">{t('admin.superAdmin')}</span>}
            </div>
          </div>
          <NavLink to="/" className="dd-item" onClick={() => close()}><Icon name="store" size={18} /><span>{t('admin.backToStore')}</span></NavLink>
          <button type="button" className="dd-item is-danger" onClick={() => { close(); onSignOut() }}><Icon name="out" size={18} /><span>{t('auth.logout')}</span></button>
        </>
      )}
    </Dropdown>
  )
}

export default function AdminLayout() {
  const { t } = useTranslation()
  const { logout } = useAuth()
  const nav = useNavigate()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()
  const main = useRef(null)
  useEffect(() => setMenu(false), [pathname])
  useEffect(() => {
    if (!menu) return
    const onKey = (e) => { if (e.key === 'Escape') setMenu(false) }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [menu])

  // Admin colours apply to everything the admin renders, including modals/toasts portaled to <body>
  useEffect(() => {
    document.body.classList.add('admin-ui')
    return () => document.body.classList.remove('admin-ui')
  }, [])

  // A short, calm fade-up when moving between pages (skipped for reduced motion)
  useEffect(() => {
    const el = main.current
    if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const tw = gsap.fromTo(el, { opacity: 0, y: 10 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power2.out', clearProps: 'transform,opacity' })
    return () => tw.kill()
  }, [pathname])

  const signOut = async () => { await logout(); nav('/login', { replace: true }) }

  return (
    <div className="admin-shell">
      <aside className="admin-side">
        <div className="side-head">
          <Wordmark to="/admin" />
          <div className="side-tag">{t('admin.tag')}</div>
        </div>
        <nav aria-label={t('admin.tag')}><NavGroups /></nav>
        <div className="side-foot">
          <NavLink to="/" className="side-store"><Icon name="store" size={18} /><span>{t('admin.backToStore')}</span></NavLink>
        </div>
      </aside>

      <div className="admin-body">
        <header className="admin-topbar">
          <button type="button" className="btn-icon tb-menu" onClick={() => setMenu(true)} aria-label={t('nav.menu')}><Icon name="menu" /></button>
          <span className="tb-brand"><Wordmark to="/admin" /></span>
          <div className="tb-search"><QuickJump /></div>
          <div className="tb-end">
            <a href="/" target="_blank" rel="noopener noreferrer" className="btn btn-soft tb-store"><Icon name="external" size={18} /><span>{t('admin.viewStore')}</span></a>
            <LanguageSwitch className="lang-switch" />
            <UserMenu onSignOut={signOut} />
          </div>
        </header>

        <main className="admin-main" id="main" ref={main}><Outlet /></main>
      </div>

      {menu && (
        <>
          <div className="drawer-backdrop" onClick={() => setMenu(false)} />
          <aside className="drawer is-admin" role="dialog" aria-modal="true" aria-label={t('admin.tag')}>
            <div className="drawer-head">
              <Wordmark to="/admin" />
              <button type="button" className="btn-icon" onClick={() => setMenu(false)} aria-label={t('nav.close')} autoFocus><Icon name="close" /></button>
            </div>
            <div className="px-3 pt-3"><QuickJump /></div>
            <nav><NavGroups /></nav>
            <div className="drawer-foot">
              <NavLink to="/" className="side-store"><Icon name="store" size={18} /><span>{t('admin.backToStore')}</span></NavLink>
              <button type="button" className="side-store is-danger" onClick={signOut}><Icon name="out" size={18} /><span>{t('auth.logout')}</span></button>
            </div>
          </aside>
        </>
      )}
    </div>
  )
}
