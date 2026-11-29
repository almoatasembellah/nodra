import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { useReveal } from '../../hooks/useReveal'
import { api } from '../../lib/api'
import { formatPrice } from '../../lib/format'

// Each module and the permission that unlocks it (pages land in later phases)
const MODULES = [
  { key: 'products', perm: 'products.view', to: '/admin/products' },
  { key: 'categories', perm: 'categories.manage', to: '/admin/categories' },
  { key: 'orders', perm: 'orders.view', to: '/admin/orders' },
  { key: 'customers', perm: 'customers.view', to: '/admin/customers' },
  { key: 'shipping', perm: 'shipping.manage', to: '/admin/shipping' },
  { key: 'coupons', perm: 'coupons.manage', to: '/admin/coupons' },
  { key: 'content', perm: 'content.manage', to: '/admin/pages' },
  { key: 'looks', perm: 'looks.manage', to: '/admin/looks' },
  { key: 'settings', perm: 'settings.manage', to: '/admin/settings' },
  { key: 'users', perm: 'users.manage', to: '/admin/staff' },
]

export default function Overview() {
  const { t, i18n } = useTranslation()
  const { user, can } = useAuth()
  const scope = useRef(null)
  const [stats, setStats] = useState(null)
  useReveal(scope)
  useEffect(() => { api.get('/admin/stats').then(({ data }) => setStats(data.data)).catch(() => {}) }, [])
  const lang = i18n.resolvedLanguage
  const mine = MODULES.filter((m) => can(m.perm))

  return (
    <div ref={scope}>
      <div className="welcome-band" data-reveal>
        <div className="position-relative" style={{ zIndex: 1, maxWidth: 680 }}>
          <div className="eyebrow mb-2" style={{ color: '#E2A58F' }}>{t('admin.tag')}</div>
          <h2 className="mb-3">{t('admin.welcome', { name: user.name })}</h2>
          <p className="mb-0" style={{ opacity: 0.85 }}>{t('admin.welcomeLead')}</p>
        </div>
      </div>

      {stats && (stats.orders || stats.stock) && (
        <div className="stat-grid mb-5">
          {stats.orders && (
            <>
              <Link to="/admin/orders?status=pending" className="stat is-hot"><span className="n">{stats.orders.pending}</span><span>{t('admin.stats.pending')}</span></Link>
              <Link to="/admin/orders" className="stat"><span className="n">{stats.orders.today}</span><span>{t('admin.stats.today')}</span></Link>
              <Link to="/admin/orders?status=confirmed" className="stat"><span className="n">{stats.orders.to_ship}</span><span>{t('admin.stats.toShip')}</span></Link>
              <div className="stat"><span className="n sm">{formatPrice(stats.orders.month_sales, lang)}</span><span>{t('admin.stats.month', { count: stats.orders.month_orders })}</span></div>
            </>
          )}
          {stats.stock && (
            <>
              <Link to="/admin/products?stock=low" className="stat"><span className="n">{stats.stock.low}</span><span>{t('admin.stats.low')}</span></Link>
              <Link to="/admin/products?stock=out" className="stat"><span className="n">{stats.stock.out}</span><span>{t('admin.stats.out')}</span></Link>
            </>
          )}
        </div>
      )}

      <h2 className="h3 mb-3" data-reveal>{t('admin.modulesTitle')}</h2>
      <div className="tile-grid mb-5">
        {mine.map((m) => (
          <div key={m.key} className={`tile${m.to ? '' : ' is-soon'}`} data-reveal>
            <div className="tile-kicker mb-2">{m.to ? t('admin.yourAccess') : t('common.soon')}</div>
            <h3>{t(`admin.modules.${m.key}`)}</h3>
            {m.to && <Link to={m.to} className="btn-link-clay">{t('common.open')} →</Link>}
          </div>
        ))}
      </div>

      <h2 className="h3 mb-3" data-reveal>{t('admin.yourAccess')}</h2>
      <div data-reveal>
        {user.is_super_admin
          ? <span className="chip is-super">{t('admin.superAdmin')} · {t('admin.allPermissions')}</span>
          : user.permissions.map((p) => <span key={p} className="chip">{t(`admin.perms.${p}`)}</span>)}
      </div>
    </div>
  )
}
