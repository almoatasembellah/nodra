import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate, formatPrice } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { ErrorAlert } from '../../components/ui/Field'

export default function Customers() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { can } = useAuth()
  const [q, setQ] = useState('')
  const [page, setPage] = useState(1)
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    const id = setTimeout(() => {
      api.get('/admin/customers', { params: { q: q.trim() || undefined, page } })
        .then(({ data }) => alive && (setRes(data), setError(null)))
        .catch((e) => alive && setError(e))
    }, 300)
    return () => { alive = false; clearTimeout(id) }
  }, [q, page])

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.customers')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.customersPage.lead')}</p>
        </div>
      </div>
      <div className="toolbar">
        <input type="search" className="form-control search" placeholder={t('admin.customersPage.searchPh')} aria-label={t('common.search')} value={q} onChange={(e) => { setQ(e.target.value); setPage(1) }} />
      </div>
      <ErrorAlert error={error} />
      {!res && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {res?.data.length === 0 && !res?.registered_without_orders?.length && <div className="empty-state">{t('admin.customersPage.empty')}</div>}

      <div className="people">
        {res?.data.map((c) => (
          <article key={c.phone} className="person">
            <div className="avatar" aria-hidden="true">{(c.name || '?').trim().charAt(0).toUpperCase()}</div>
            <div className="who">
              <div className="nm truncate">{c.name} {c.registered && <span className="chip ms-1">{t('admin.customersPage.registered')}</span>}</div>
              <div className="em" dir="ltr" style={{ textAlign: 'start' }}><a href={`tel:${c.phone}`}>{c.phone}</a>{c.email ? ` · ${c.email}` : ''}</div>
              <div className="small text-muted-clay">{c.governorate} · {t('admin.customersPage.last', { date: formatDate(c.last_order, lang) })}</div>
            </div>
            <div className="prod-nums">
              <b>{formatPrice(c.spent, lang)}</b>
              {can('orders.view')
                ? <Link to={`/admin/orders?q=${c.phone}`} className="small">{t('admin.customersPage.orders', { count: c.orders })}</Link>
                : <span className="small text-muted-clay">{t('admin.customersPage.orders', { count: c.orders })}</span>}
            </div>
          </article>
        ))}
      </div>

      {res?.registered_without_orders?.length > 0 && (
        <>
          <h2 className="h4 mt-5 mb-3">{t('admin.customersPage.noOrdersYet')}</h2>
          <div className="people">
            {res.registered_without_orders.map((u, i) => (
              <article key={i} className="person">
                <div className="who">
                  <div className="nm truncate">{u.name}</div>
                  <div className="em" dir="ltr" style={{ textAlign: 'start' }}>{u.email}{u.phone ? ` · ${u.phone}` : ''}</div>
                </div>
                <span className="small text-muted-clay ms-auto">{t('admin.customersPage.joined', { date: formatDate(u.joined, lang) })}</span>
              </article>
            ))}
          </div>
        </>
      )}

      {res && res.meta.last_page > 1 && (
        <nav className="d-flex flex-wrap gap-2 justify-content-center mt-4">
          {Array.from({ length: res.meta.last_page }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`size-pill${n === page ? ' is-on' : ''}`} onClick={() => setPage(n)}>{n}</button>
          ))}
        </nav>
      )}
    </>
  )
}
