import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatPrice } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'

export default function Products() {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const lang = i18n.resolvedLanguage
  const en = lang === 'en'
  const [params, setParams] = useSearchParams()
  const [cats, setCats] = useState([])
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)
  const [q, setQ] = useState(params.get('q') || '')
  const page = Number(params.get('page') || 1)

  const set = (k, v) => {
    const next = new URLSearchParams(params)
    v ? next.set(k, v) : next.delete(k)
    if (k !== 'page') next.delete('page')
    setParams(next, { replace: true })
  }

  useEffect(() => { api.get('/admin/categories').then(({ data }) => setCats(data.data)).catch(() => {}) }, [])

  // search box → URL, debounced
  useEffect(() => {
    const id = setTimeout(() => { if ((params.get('q') || '') !== q.trim()) set('q', q.trim()) }, 350)
    return () => clearTimeout(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q])

  useEffect(() => {
    let alive = true
    const p = Object.fromEntries([...params.entries()].filter(([, v]) => v))
    api.get('/admin/products', { params: p })
      .then(({ data }) => alive && (setRes(data), setError(null)))
      .catch((e) => alive && setError(e))
    return () => { alive = false }
  }, [params])

  const list = res?.data
  const last = res?.meta?.last_page || 1

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.products')}</h1>
          <p className="text-muted-clay mb-0 mt-2">{t('admin.productsPage.lead')}</p>
        </div>
        {can('products.manage') && <Link to="/admin/products/new" className="btn btn-primary"><Icon name="plus" size={20} />{t('admin.productsPage.add')}</Link>}
      </div>

      <div className="toolbar">
        <input type="search" className="form-control search" placeholder={t('admin.productsPage.searchPh')} aria-label={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="form-select w-auto" aria-label={t('admin.categories')} value={params.get('category_id') || ''} onChange={(e) => set('category_id', e.target.value)}>
          <option value="">{t('admin.productsPage.allCategories')}</option>
          {cats.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{en ? c.name_en : c.name_ar}</option>)}
        </select>
        <select className="form-select w-auto" aria-label={t('admin.editor.status')} value={params.get('status') || ''} onChange={(e) => set('status', e.target.value)}>
          <option value="">{t('admin.productsPage.allStatus')}</option>
          {['active', 'draft', 'archived'].map((s) => <option key={s} value={s}>{t(`admin.status.${s}`)}</option>)}
        </select>
        <select className="form-select w-auto" aria-label={t('admin.editor.stock')} value={params.get('stock') || ''} onChange={(e) => set('stock', e.target.value)}>
          <option value="">{t('admin.productsPage.allStock')}</option>
          <option value="low">{t('admin.productsPage.stockLow')}</option>
          <option value="out">{t('admin.productsPage.stockOut')}</option>
        </select>
      </div>

      <ErrorAlert error={error} />
      {!list && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {list?.length === 0 && <div className="empty-state">{t('admin.productsPage.empty')}</div>}

      <div className="people">
        {list?.map((p) => (
          <Link key={p.id} to={`/admin/products/${p.id}`} className={`person prod-row${p.status === 'active' ? '' : ' is-off'}`}>
            <span className="prod-thumb">{p.images?.[0] ? <img src={p.images[0].url} alt="" loading="lazy" /> : <span className="ph-media" />}</span>
            <span className="who">
              <span className="nm truncate d-block">{en ? p.name_en : p.name_ar}</span>
              <span className="em truncate d-block">{p.category ? (en ? p.category.name_en : p.category.name_ar) : t('admin.productsPage.noCategory')}</span>
            </span>
            <span className="chips">
              <span className={`status ${p.status === 'active' ? 'on' : 'off'} me-2`}>{t(`admin.status.${p.status}`)}</span>
              {p.is_featured && <span className="chip">{t('admin.productsPage.featured')}</span>}
              {p.is_limited && <span className="chip">{t('admin.productsPage.limited')}</span>}
            </span>
            <span className="prod-nums">
              <b>{formatPrice(p.price, lang)}</b>
              <span className={p.total_stock === 0 ? 'text-danger' : p.rarity?.left ? 'stock-low' : 'text-muted-clay'}>{t('admin.productsPage.stock', { count: p.total_stock })}</span>
            </span>
          </Link>
        ))}
      </div>

      {last > 1 && (
        <nav className="d-flex flex-wrap gap-2 justify-content-center mt-4" aria-label="pagination">
          {Array.from({ length: last }, (_, i) => i + 1).map((n) => (
            <button key={n} type="button" className={`size-pill${n === page ? ' is-on' : ''}`} onClick={() => set('page', n === 1 ? '' : String(n))}>{n}</button>
          ))}
        </nav>
      )}
    </>
  )
}
