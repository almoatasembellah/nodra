import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import Icon from '../ui/Icon'
import { useCart } from '../../context/CartContext'
import { CartDrawer } from '../cart/CartParts'
import { api } from '../../lib/api'
import LanguageSwitch from './LanguageSwitch'

const LINKEDIN = 'https://www.linkedin.com/in/almutasim-bellah/'

export function Wordmark({ to = '/', className = '' }) {
  return <Link to={to} className={`wordmark ${className}`} aria-label="Nodra">NODRA</Link>
}

function SiteHeader({ onMenu }) {
  const { t } = useTranslation()
  const { user } = useAuth()
  const { count, openDrawer } = useCart()
  return (
    <header className="site-header">
      <div className="container-xxl bar">
        <div className="d-flex align-items-center min-w-0">
          <button type="button" className="btn-icon burger" onClick={onMenu} aria-label={t('nav.menu')}><Icon name="menu" /></button>
          <LanguageSwitch className="lang-switch hide-sm" />
        </div>
        <Wordmark />
        <div className="tools">
          <Link to={user ? '/account' : '/login'} className="btn-icon hide-sm" aria-label={user ? t('nav.account') : t('nav.signIn')}><Icon name="user" /></Link>
          <button type="button" className="btn-icon" onClick={openDrawer} aria-label={count ? `${t('nav.cart')} (${count})` : t('nav.cart')}>
            <Icon name="bag" />
            {count > 0 && <span className="count-dot" aria-hidden="true">{count}</span>}
          </button>
        </div>
      </div>
    </header>
  )
}

function Drawer({ onClose }) {
  const { t } = useTranslation()
  const { user, can } = useAuth()
  useEffect(() => {
    const k = (e) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', k)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.removeEventListener('keydown', k); document.body.style.overflow = prev }
    // onClose is stable for the drawer's lifetime; no re-run wanted
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <aside className="drawer" role="dialog" aria-modal="true" aria-label={t('nav.menu')}>
        <div className="drawer-head">
          <Wordmark />
          <button type="button" className="btn-icon" onClick={onClose} aria-label={t('nav.close')} autoFocus><Icon name="close" /></button>
        </div>
        <nav>
          <NavLink to="/" end>{t('nav.looks')}</NavLink>
          <NavLink to={user ? '/account' : '/login'}>{user ? t('nav.account') : t('nav.signIn')}</NavLink>
          {can('dashboard.view') && <NavLink to="/admin">{t('nav.admin')}</NavLink>}
          <NavLink to="/page/shipping">{t('footer.shipping')}</NavLink>
          <NavLink to="/page/returns">{t('footer.returns')}</NavLink>
          <NavLink to="/page/size-guide">{t('footer.sizes')}</NavLink>
        </nav>
        <div className="p-3 mt-auto"><LanguageSwitch className="btn btn-outline-ink w-100" /></div>
      </aside>
    </>
  )
}

function SiteFooter() {
  const { t } = useTranslation()
  const [info, setInfo] = useState(null)
  useEffect(() => { api.get('/store-info').then(({ data }) => setInfo(data.data)).catch(() => {}) }, [])
  return (
    <footer className="site-footer">
      <div className="container-xxl">
        <div className="foot-grid">
          <div>
            <Wordmark />
            <p className="mt-3 mb-0" style={{ maxWidth: 340 }}>{t('footer.about')}</p>
          </div>
          <div>
            <h2>{t('footer.help')}</h2>
            <ul><li><Link to="/page/shipping">{t('footer.shipping')}</Link></li><li><Link to="/page/returns">{t('footer.returns')}</Link></li><li><Link to="/page/size-guide">{t('footer.sizes')}</Link></li><li><Link to="/page/privacy">{t('footer.privacy')}</Link></li><li><Link to="/page/terms">{t('footer.terms')}</Link></li></ul>
          </div>
          <div>
            <h2>{t('footer.brand')}</h2>
            <ul>
              <li><Link to="/page/about">{t('footer.about2')}</Link></li>
              {info?.contact_whatsapp
                ? <li><a href={`https://wa.me/2${info.contact_whatsapp}`} target="_blank" rel="noopener noreferrer">{t('footer.whatsapp')}</a></li>
                : <li><Link to="/page/contact">{t('footer.contact')}</Link></li>}
              {info?.contact_phone && <li><a href={`tel:${info.contact_phone}`} dir="ltr">{info.contact_phone}</a></li>}
            </ul>
          </div>
        </div>
        <div className="foot-bottom">
          <span>{t('footer.rights', { year: new Date().getFullYear() })}</span>
          <span className="credit" dir="ltr">
            Developed by Eng/{' '}
            <a href={LINKEDIN} target="_blank" rel="noopener noreferrer">Al-Mutasim Bellah</a>
          </span>
        </div>
      </div>
    </footer>
  )
}

export default function StoreLayout() {
  const { t } = useTranslation()
  const [menu, setMenu] = useState(false)
  const { pathname } = useLocation()

  useEffect(() => { setMenu(false); window.scrollTo(0, 0) }, [pathname])

  return (
    <>
      <a href="#main" className="skip-link">{t('nav.skip')}</a>
      <SiteHeader onMenu={() => setMenu(true)} />
      {menu && <Drawer onClose={() => setMenu(false)} />}
      <main id="main"><Outlet /></main>
      <SiteFooter />
      <CartDrawer />
    </>
  )
}
