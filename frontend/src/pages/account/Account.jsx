import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useAuth } from '../../context/AuthContext'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { Money } from '../../components/cart/CartParts'

function MyOrders() {
  const { t, i18n } = useTranslation()
  const [orders, setOrders] = useState(null)
  useEffect(() => { api.get('/account/orders').then(({ data }) => setOrders(data.data)).catch(() => setOrders([])) }, [i18n.resolvedLanguage])

  return (
    <div className="tile mb-4">
      <h2 className="h4 mb-3">{t('account.orders')}</h2>
      {orders === null && <p className="text-muted-clay mb-0">{t('common.loading')}</p>}
      {orders?.length === 0 && <p className="text-muted-clay mb-0">{t('account.noOrders')} <Link to="/">{t('cart.startShopping')}</Link></p>}
      <div className="my-orders">
        {orders?.map((o) => (
          <Link key={o.number} to={`/order/${o.number}`} className="my-order">
            <span className="min-w-0">
              <b dir="ltr">{o.number}</b>
              <span className="d-block small text-muted-clay">{formatDate(o.placed_at, i18n.resolvedLanguage)} · {t('account.itemsCount', { count: o.items_count })}</span>
            </span>
            <span className={`order-status s-${o.status}`}>{t(`orderStatus.${o.status}`)}</span>
            <b className="ms-auto"><Money value={o.total} /></b>
          </Link>
        ))}
      </div>
    </div>
  )
}

export default function Account() {
  const { t } = useTranslation()
  const { user, logout, can } = useAuth()
  const nav = useNavigate()

  return (
    <section className="section">
      <div className="container-xxl" style={{ maxWidth: 860 }}>
        <div className="eyebrow mb-2">{t('account.title')}</div>
        <h1 className="mb-2">{t('account.hello', { name: user.name })}</h1>
        <p className="lead mb-4">{t('account.lead')}</p>

        <MyOrders />

        <div className="tile mb-4">
          <h2 className="h4 mb-3">{t('account.details')}</h2>
          <dl className="row mb-0 gy-2">
            <dt className="col-sm-4 text-muted-clay fw-normal">{t('auth.name')}</dt><dd className="col-sm-8 mb-0 fw-semibold text-break">{user.name}</dd>
            <dt className="col-sm-4 text-muted-clay fw-normal">{t('auth.email')}</dt><dd className="col-sm-8 mb-0 fw-semibold text-break" dir="ltr" style={{ textAlign: 'start' }}>{user.email}</dd>
            {user.phone && <><dt className="col-sm-4 text-muted-clay fw-normal">{t('auth.phone')}</dt><dd className="col-sm-8 mb-0 fw-semibold" dir="ltr" style={{ textAlign: 'start' }}>{user.phone}</dd></>}
          </dl>
        </div>

        <div className="d-flex flex-wrap gap-3">
          {can('dashboard.view') && <Link to="/admin" className="btn btn-ink">{t('account.toAdmin')}</Link>}
          <button type="button" className="btn btn-outline-ink" onClick={async () => { await logout(); nav('/', { replace: true }) }}>{t('auth.logout')}</button>
        </div>
      </div>
    </section>
  )
}
