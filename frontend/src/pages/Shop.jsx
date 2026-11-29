import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, useParams, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useReveal } from '../hooks/useReveal'
import ProductCard from '../components/catalog/ProductCard'
import Icon from '../components/ui/Icon'
import { ErrorAlert } from '../components/ui/Field'
import { NotFound } from './Simple'

const toIds = (v) => (v ? v.split(',').map(Number).filter(Boolean) : [])

/** Filters live in the URL (?sizes=1,2&colors=3&min=&max=&sort=) so links and the back button work. */
export default function Shop() {
  const { t, i18n } = useTranslation()
  const { category } = useParams()
  const [params, setParams] = useSearchParams()
  const [cats, setCats] = useState([])
  const [items, setItems] = useState([])
  const [meta, setMeta] = useState(null)
  const [error, setError] = useState(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [sheet, setSheet] = useState(false)
  const scope = useRef(null)
  useReveal(scope, [meta?.current_page === 1 ? items[0]?.id : null])

  const filters = useMemo(() => ({
    sizes: toIds(params.get('sizes')),
    colors: toIds(params.get('colors')),
    min: params.get('min') || '',
    max: params.get('max') || '',
    sort: params.get('sort') || 'featured',
    q: params.get('q') || '',
  }), [params])

  const query = useCallback((page) => ({
    category: category || undefined,
    sizes: filters.sizes.length ? filters.sizes : undefined,
    colors: filters.colors.length ? filters.colors : undefined,
    min: filters.min || undefined,
    max: filters.max || undefined,
    sort: filters.sort !== 'featured' ? filters.sort : undefined,
    q: filters.q || undefined,
    page,
  }), [category, filters])

  useEffect(() => {
    api.get('/catalog/categories').then(({ data }) => setCats(data.data)).catch(() => {})
  }, [i18n.resolvedLanguage])

  useEffect(() => {
    let alive = true
    setLoading(true)
    setNotFound(false)
    api.get('/catalog/products', { params: query(1) })
      .then(({ data }) => { if (alive) { setItems(data.data); setMeta(data.meta); setError(null) } })
      .catch((e) => { if (alive) { if (e.status === 404) setNotFound(true); else setError(e) } })
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [query, i18n.resolvedLanguage])

  const loadMore = async () => {
    setLoading(true)
    try {
      const { data } = await api.get('/catalog/products', { params: query(meta.current_page + 1) })
      setItems((s) => [...s, ...data.data])
      setMeta(data.meta)
    } catch (e) { setError(e) } finally { setLoading(false) }
  }

  const update = (patch) => {
    const next = new URLSearchParams(params)
    Object.entries(patch).forEach(([k, v]) => {
      const val = Array.isArray(v) ? v.join(',') : v
      if (val === '' || val === undefined || val === null || (k === 'sort' && val === 'featured')) next.delete(k)
      else next.set(k, val)
    })
    setParams(next, { replace: true })
  }
  const toggle = (key, id) => update({ [key]: filters[key].includes(id) ? filters[key].filter((x) => x !== id) : [...filters[key], id] })
  const activeCount = filters.sizes.length + filters.colors.length + (filters.min ? 1 : 0) + (filters.max ? 1 : 0)
  const clear = () => update({ sizes: '', colors: '', min: '', max: '' })

  if (notFound) return <NotFound />

  const facets = meta?.facets
  const title = meta?.category?.name || t('shop.title')
  const parentCat = cats.find((c) => c.slug === category || c.children?.some((ch) => ch.slug === category))
  const subCats = parentCat?.children || []

  const filterBody = facets && (
    <>
      {facets.sizes.length > 0 && (
        <fieldset className="filter-group">
          <legend>{t('shop.size')}</legend>
          <div className="pill-row">
            {facets.sizes.map((s) => (
              <button key={s.id} type="button" className={`size-pill${filters.sizes.includes(s.id) ? ' is-on' : ''}`} aria-pressed={filters.sizes.includes(s.id)} onClick={() => toggle('sizes', s.id)}>{s.name}</button>
            ))}
          </div>
        </fieldset>
      )}
      {facets.colors.length > 0 && (
        <fieldset className="filter-group">
          <legend>{t('shop.color')}</legend>
          <div className="color-list">
            {facets.colors.map((c) => (
              <button key={c.id} type="button" className={`color-opt${filters.colors.includes(c.id) ? ' is-on' : ''}`} aria-pressed={filters.colors.includes(c.id)} onClick={() => toggle('colors', c.id)}>
                <span className="swatch-dot lg" style={{ background: c.hex }} /> <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {facets.price.max > 0 && (
        <fieldset className="filter-group">
          <legend>{t('shop.price')}</legend>
          <PriceRange key={`${filters.min}-${filters.max}`} min={filters.min} max={filters.max} placeholder={facets.price} onApply={(min, max) => update({ min, max })} />
        </fieldset>
      )}
      {activeCount > 0 && <button type="button" className="btn-link-clay" onClick={clear}>{t('shop.clear')}</button>}
    </>
  )

  return (
    <div ref={scope}>
      <section className="shop-head">
        <div className="container-xxl">
          <nav className="crumbs" aria-label="breadcrumb">
            <Link to="/">{t('product.home')}</Link><span aria-hidden="true">/</span>
            {category ? <Link to="/shop">{t('shop.title')}</Link> : <span>{t('shop.title')}</span>}
            {category && <><span aria-hidden="true">/</span><span>{title}</span></>}
          </nav>
          <h1 className="mb-2">{title}</h1>
          {meta?.category?.description && <p className="lead mb-0" style={{ maxWidth: 640 }}>{meta.category.description}</p>}

          <div className="cat-chips" role="list">
            {(category && subCats.length ? [{ slug: parentCat.slug, name: t('shop.all') }, ...subCats] : [{ slug: '', name: t('shop.all') }, ...cats]).map((c) => (
              <NavLink key={c.slug || 'all'} role="listitem" to={c.slug ? `/shop/${c.slug}` : '/shop'} end className={({ isActive }) => `chip-link${isActive ? ' is-on' : ''}`}>{c.name}</NavLink>
            ))}
          </div>
        </div>
      </section>

      <section className="container-xxl shop-body">
        <aside className="shop-filters" aria-label={t('shop.filters')}>{filterBody}</aside>

        <div className="min-w-0">
          <div className="shop-bar">
            <span className="text-muted-clay" role="status">{meta ? t('shop.results', { count: meta.total }) : ' '}</span>
            <div className="d-flex align-items-center gap-2 ms-auto">
              <button type="button" className="btn btn-outline-ink filters-btn" onClick={() => setSheet(true)}>
                {t('shop.filters')}{activeCount > 0 && <span className="count-pill">{activeCount}</span>}
              </button>
              <label className="visually-hidden" htmlFor="shop-sort">{t('shop.sort')}</label>
              <select id="shop-sort" className="form-select sort-select" value={filters.sort} onChange={(e) => update({ sort: e.target.value })}>
                <option value="featured">{t('shop.sortFeatured')}</option>
                <option value="newest">{t('shop.sortNewest')}</option>
                <option value="price_asc">{t('shop.sortPriceAsc')}</option>
                <option value="price_desc">{t('shop.sortPriceDesc')}</option>
              </select>
            </div>
          </div>

          <ErrorAlert error={error} />
          {!loading && items.length === 0 && !error && (
            <div className="empty-state">
              <p className="mb-3">{activeCount ? t('shop.empty') : t('shop.emptyCatalog')}</p>
              {activeCount > 0 && <button type="button" className="btn btn-outline-ink" onClick={clear}>{t('shop.clear')}</button>}
            </div>
          )}

          <div className={`product-grid shop-grid${loading && !items.length ? ' is-loading' : ''}`} aria-busy={loading}>
            {items.map((p, i) => <ProductCard key={p.id} product={p} eager={i < 4} />)}
            {loading && !items.length && Array.from({ length: 6 }, (_, i) => <div key={i} className="product-card skeleton"><div className="ph-media card-ph" /></div>)}
          </div>

          {meta && meta.current_page < meta.last_page && (
            <div className="text-center mt-5">
              <button type="button" className="btn btn-outline-ink px-5" onClick={loadMore} disabled={loading}>{loading ? t('common.loading') : t('shop.loadMore')}</button>
            </div>
          )}
        </div>
      </section>

      {sheet && (
        <FilterSheet title={t('shop.filters')} onClose={() => setSheet(false)} footer={
          <button type="button" className="btn btn-primary w-100" onClick={() => setSheet(false)}>
            {t('shop.filtersApply')}{meta ? ` (${meta.total})` : ''}
          </button>
        }>{filterBody}</FilterSheet>
      )}
    </div>
  )
}

function PriceRange({ min, max, placeholder, onApply }) {
  const { t } = useTranslation()
  const [lo, setLo] = useState(min)
  const [hi, setHi] = useState(max)
  const apply = () => { if (lo !== min || hi !== max) onApply(lo, hi) }
  return (
    <form className="price-range" onSubmit={(e) => { e.preventDefault(); apply() }}>
      <label><span>{t('shop.priceMin')}</span>
        <input type="number" inputMode="numeric" min="0" className="form-control" placeholder={Math.floor(placeholder.min)} value={lo} onChange={(e) => setLo(e.target.value)} onBlur={apply} />
      </label>
      <label><span>{t('shop.priceMax')}</span>
        <input type="number" inputMode="numeric" min="0" className="form-control" placeholder={Math.ceil(placeholder.max)} value={hi} onChange={(e) => setHi(e.target.value)} onBlur={apply} />
      </label>
    </form>
  )
}

/** Bottom sheet for filters on phones. */
function FilterSheet({ title, children, footer, onClose }) {
  const { t } = useTranslation()
  const close = useRef(onClose)
  useEffect(() => { close.current = onClose })
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const k = (e) => e.key === 'Escape' && close.current()
    document.addEventListener('keydown', k)
    return () => { document.body.style.overflow = prev; document.removeEventListener('keydown', k) }
  }, [])
  return (
    <>
      <div className="drawer-backdrop" onClick={onClose} />
      <div className="filter-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-head">
          <h2 className="h4 m-0">{title}</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label={t('nav.close')} autoFocus><Icon name="close" /></button>
        </div>
        <div className="sheet-body">{children}</div>
        <div className="sheet-foot">{footer}</div>
      </div>
    </>
  )
}
