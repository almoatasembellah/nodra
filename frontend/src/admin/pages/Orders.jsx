import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate, formatPrice } from '../../lib/format'
import { ErrorAlert } from '../../components/ui/Field'
import { Dropdown, PickMenu } from '../../components/ui/Dropdown'
import Icon from '../../components/ui/Icon'

const TABS = ['', 'awaiting_payment', 'pending', 'confirmed', 'preparing', 'shipped', 'delivered', 'cancelled', 'returned']

export default function Orders() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [params, setParams] = useSearchParams()
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)
  const [q, setQ] = useState(params.get('q') || '')
  const status = params.get('status') || ''
  const page = Number(params.get('page') || 1)
  const from = params.get('from') || ''
  const to = params.get('to') || ''

  const set = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    if (!('page' in patch)) next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => {
    const id = setTimeout(() => { if ((params.get('q') || '') !== q.trim()) set({ q: q.trim() }) }, 350)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    let alive = true
    api.get('/admin/orders', { params: Object.fromEntries([...params.entries()].filter(([, v]) => v)) })
      .then(({ data }) => alive && (setRes(data), setError(null)))
      .catch((e) => alive && setError(e))
    return () => { alive = false }
  }, [params])

  const counts = res?.meta?.counts || {}
  const all = Object.values(counts).reduce((a, b) => a + b, 0)

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.orders')}</h1>
          <p className="text-muted-clay mb-0 mt-2">{t('admin.ordersPage.lead')}</p>
        </div>
      </div>

      <div className="toolbar">
        <input type="search" className="form-control search" placeholder={t('admin.ordersPage.searchPh')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <PickMenu prefix={`${t('admin.statusFilter')}:`} ariaLabel={t('admin.statusFilter')} value={status} onChange={(s) => set({ status: s })}
          options={TABS.map((s) => ({ value: s, label: s ? t(`orderStatus.${s}`) : t('shop.all'), count: s ? counts[s] ?? 0 : all }))} />
        <Dropdown icon="calendar" align="start" ariaLabel={t('admin.dateFilter')}
          label={from || to ? `${from || '…'} → ${to || '…'}` : t('admin.anyDate')}>
          <div className="dd-form">
            <label>{t('admin.ordersPage.from')}<input type="date" className="form-control" value={from} max={to || undefined} onChange={(e) => set({ from: e.target.value })} /></label>
            <label>{t('admin.ordersPage.to')}<input type="date" className="form-control" value={to} min={from || undefined} onChange={(e) => set({ to: e.target.value })} /></label>
            {(from || to) && <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => set({ from: '', to: '' })}><Icon name="close" size={16} />{t('admin.clear')}</button>}
          </div>
        </Dropdown>
      </div>

      <ErrorAlert error={error} />
      {!res && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {res?.data.length === 0 && <div className="empty-state">{t('admin.ordersPage.empty')}</div>}

      <div className="people">
        {res?.data.map((o) => (
          <Link key={o.id} to={`/admin/orders/${o.id}`} className="person order-row">
            <span className="who">
              <span className="nm d-block" dir="ltr" style={{ textAlign: 'start' }}>{o.number}</span>
              <span className="em d-block truncate">{o.customer_name} · <span dir="ltr">{o.phone}</span></span>
              <span className="small text-muted-clay d-block">{formatDate(o.placed_at, lang)} · {o.governorate}</span>
            </span>
            <span className={`order-status s-${o.status}`}>{t(`orderStatus.${o.status}`)}</span>
            <span className="prod-nums">
              <b>{formatPrice(o.total, lang)}</b>
              <span className="text-muted-clay small">{t('account.itemsCount', { count: o.items_count ?? 0 })}</span>
            </span>
          </Link>
        ))}
      </div>

      {res && res.meta.last_page > 1 && (
        <nav className="d-flex flex-wrap gap-2 justify-content-center mt-4" aria-label="pagination">
          {Array.from({ length: res.meta.last_page }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`size-pill${n === page ? ' is-on' : ''}`} onClick={() => set({ page: n === 1 ? '' : String(n) })}>{n}</button>
          ))}
        </nav>
      )}
    </>
  )
}
