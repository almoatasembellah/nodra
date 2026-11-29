import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../components/ui/Toast'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { ConfirmDelete } from './Staff'
import { ColorForm, SizeForm } from './Options'
import { resizeImage } from '../resizeImage'

const key = (c, s) => `${c ?? 'x'}-${s ?? 'x'}`
const EMPTY = { name_ar: '', name_en: '', slug: '', category_id: '', description_ar: '', description_en: '', price: '', compare_at_price: '', status: 'draft', is_featured: false, is_limited: false, sort_order: 0 }

export default function ProductEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const { can } = useAuth()
  const canEdit = can('products.manage')
  const toast = useToast()
  const nav = useNavigate()

  const [loadError, setLoadError] = useState(null)
  const [ready, setReady] = useState(isNew)
  const [cats, setCats] = useState([])
  const [opts, setOpts] = useState({ colors: [], sizes: [] })
  const [v, setV] = useState(EMPTY)
  const [colors, setColors] = useState([])
  const [sizes, setSizes] = useState([])
  const [cells, setCells] = useState({ 'x-x': { stock: 0, sku: '', price_override: '', is_active: true } })
  const [images, setImages] = useState([])
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [quick, setQuick] = useState(null) // 'color' | 'size'
  const [deleting, setDeleting] = useState(false)
  const [fill, setFill] = useState('')
  const refs = useRef({})

  const hydrate = useCallback((p) => {
    setV({
      name_ar: p.name_ar, name_en: p.name_en, slug: p.slug, category_id: p.category_id ?? '',
      description_ar: p.description_ar ?? '', description_en: p.description_en ?? '',
      price: String(p.price), compare_at_price: p.compare_at_price != null ? String(p.compare_at_price) : '',
      status: p.status, is_featured: p.is_featured, is_limited: p.is_limited, sort_order: p.sort_order,
    })
    const cs = [...new Set(p.variants.map((x) => x.color_id).filter(Boolean))]
    const ss = [...new Set(p.variants.map((x) => x.size_id).filter(Boolean))]
    setColors(cs)
    setSizes(ss)
    setCells(Object.fromEntries(p.variants.map((x) => [key(x.color_id, x.size_id), {
      stock: x.stock, sku: x.sku ?? '', price_override: x.price_override ?? '', is_active: x.is_active,
    }])))
    setImages(p.images || [])
    setDirty(false)
  }, [])

  useEffect(() => {
    api.get('/admin/categories').then(({ data }) => setCats(data.data)).catch(() => {})
    api.get('/admin/options').then(({ data }) => setOpts({ colors: data.colors, sizes: data.sizes })).catch(() => {})
  }, [])

  useEffect(() => {
    if (isNew) { setV(EMPTY); setColors([]); setSizes([]); setImages([]); setReady(true); return }
    setReady(false)
    api.get(`/admin/products/${id}`).then(({ data }) => { hydrate(data.data); setReady(true) }).catch(setLoadError)
  }, [id, isNew, hydrate])

  // Warn before leaving with unsaved edits
  useEffect(() => {
    if (!dirty) return
    const h = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', h)
    return () => window.removeEventListener('beforeunload', h)
  }, [dirty])

  const change = (k, val) => { setV((s) => ({ ...s, [k]: val })); setErrors((s) => ({ ...s, [k]: undefined })); setDirty(true) }
  const bind = (k) => ({
    value: v[k] ?? '',
    onChange: (e) => change(k, e.target.value),
    error: errors[k],
    ref: (el) => { refs.current[k] = el },
  })

  // Sort chosen options the same way as the shared lists
  const colorList = useMemo(() => opts.colors.filter((c) => colors.includes(c.id)), [opts.colors, colors])
  const sizeList = useMemo(() => opts.sizes.filter((s) => sizes.includes(s.id)), [opts.sizes, sizes])
  const rows = useMemo(() => {
    const cs = colorList.length ? colorList : [null]
    const ss = sizeList.length ? sizeList : [null]
    return cs.flatMap((c) => ss.map((s) => ({ c, s, k: key(c?.id, s?.id) })))
  }, [colorList, sizeList])
  const cell = (k) => cells[k] || { stock: 0, sku: '', price_override: '', is_active: true }
  const setCell = (k, patch) => { setCells((s) => ({ ...s, [k]: { ...cell(k), ...patch } })); setDirty(true) }
  const total = rows.reduce((n, r) => n + (cell(r.k).is_active ? Number(cell(r.k).stock) || 0 : 0), 0)
  const toggleIn = (list, setList, val) => { setList(list.includes(val) ? list.filter((x) => x !== val) : [...list, val]); setDirty(true) }

  const save = async (e) => {
    e?.preventDefault()
    if (busy || !canEdit) return
    const missing = ['name_ar', 'name_en', 'price'].filter((k) => !String(v[k] ?? '').trim())
    if (missing.length) {
      setErrors(Object.fromEntries(missing.map((k) => [k, t('auth.required')])))
      setError({ message: t('auth.fixFields') })
      refs.current[missing[0]]?.focus()
      return
    }
    setBusy(true); setError(null); setErrors({})
    const payload = {
      ...v,
      slug: v.slug.trim() || null,
      category_id: v.category_id ? Number(v.category_id) : null,
      compare_at_price: v.compare_at_price === '' ? null : Number(v.compare_at_price),
      price: Number(v.price),
      sort_order: Number(v.sort_order) || 0,
      variants: rows.map((r) => {
        const x = cell(r.k)
        return {
          color_id: r.c?.id ?? null, size_id: r.s?.id ?? null,
          stock: Math.max(0, parseInt(x.stock, 10) || 0), sku: x.sku?.trim() || null,
          price_override: x.price_override === '' || x.price_override == null ? null : Number(x.price_override),
          is_active: !!x.is_active,
        }
      }),
    }
    try {
      if (isNew) {
        const { data } = await api.post('/admin/products', payload)
        setDirty(false)
        toast(t('admin.editor.created'))
        nav(`/admin/products/${data.data.id}`, { replace: true })
      } else {
        const { data } = await api.put(`/admin/products/${id}`, payload)
        hydrate(data.data)
        toast(t('admin.editor.saved'))
      }
    } catch (err) {
      const fe = Object.fromEntries(Object.entries(err.errors || {}).map(([k, m]) => [k.startsWith('variants') ? 'variants' : k, m[0]]))
      setErrors(fe)
      setError(err)
      const first = Object.keys(fe)[0]
      if (first && refs.current[first]) refs.current[first].focus()
      else window.scrollTo({ top: 0, behavior: 'smooth' })
    } finally { setBusy(false) }
  }

  if (loadError) return <ErrorAlert error={loadError} />
  if (!ready) return <p className="text-muted-clay">{t('common.loading')}</p>

  const title = isNew ? t('admin.editor.newTitle') : (en ? v.name_en : v.name_ar) || '…'

  return (
    <form onSubmit={save} noValidate className="editor">
      <div className="admin-top">
        <div className="min-w-0">
          <Link to="/admin/products" className="btn-link-clay small">← {t('admin.editor.back')}</Link>
          <h1 className="mt-1 text-break">{title}</h1>
        </div>
        {!isNew && v.status === 'active' && <a className="btn btn-outline-ink" href={`/product/${v.slug}`} target="_blank" rel="noreferrer">{t('admin.editor.viewInStore')}</a>}
      </div>

      <ErrorAlert error={error} />

      <fieldset disabled={!canEdit} className="editor-grid">
        <div className="editor-main">
          <section className="tile">
            <h2 className="h4 mb-3">{t('admin.editor.basics')}</h2>
            <div className="row g-0 gx-md-3">
              <div className="col-md-6"><Field label={t('admin.editor.nameAr')} dir="rtl" {...bind('name_ar')} /></div>
              <div className="col-md-6"><Field label={t('admin.editor.nameEn')} dir="ltr" {...bind('name_en')} /></div>
            </div>
            <div className="row g-0 gx-md-3">
              <div className="col-md-6"><Field label={t('admin.editor.slug')} dir="ltr" optional hint={t('admin.editor.slugHint')} {...bind('slug')} /></div>
              <div className="col-md-6 mb-3">
                <label className="form-label" htmlFor="p-cat">{t('admin.editor.category')}</label>
                <select id="p-cat" className="form-select" value={v.category_id ?? ''} onChange={(e) => change('category_id', e.target.value)}>
                  <option value="">{t('admin.productsPage.noCategory')}</option>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.parent_id ? '— ' : ''}{en ? c.name_en : c.name_ar}</option>)}
                </select>
              </div>
            </div>
            <div className="mb-3">
              <label className="form-label" htmlFor="p-da">{t('admin.editor.descAr')}</label>
              <textarea id="p-da" className="form-control" rows={5} dir="rtl" value={v.description_ar} onChange={(e) => change('description_ar', e.target.value)} />
            </div>
            <div>
              <label className="form-label" htmlFor="p-de">{t('admin.editor.descEn')}</label>
              <textarea id="p-de" className="form-control" rows={5} dir="ltr" value={v.description_en} onChange={(e) => change('description_en', e.target.value)} />
            </div>
          </section>

          <section className="tile" ref={(el) => { refs.current.variants = el }} tabIndex={-1}>
            <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
              <h2 className="h4 mb-1">{t('admin.editor.variants')}</h2>
              <Link to="/admin/options" className="btn-link-clay small" target="_blank">{t('admin.editor.manageOptions')}</Link>
            </div>
            <p className="text-muted-clay small">{t('admin.editor.variantsLead')}</p>

            <div className="mb-3">
              <div className="form-label">{t('admin.editor.colors')}</div>
              <div className="pill-row">
                {opts.colors.map((c) => (
                  <button key={c.id} type="button" className={`opt-toggle${colors.includes(c.id) ? ' is-on' : ''}`} aria-pressed={colors.includes(c.id)} onClick={() => toggleIn(colors, setColors, c.id)}>
                    <span className="swatch-dot" style={{ background: c.hex }} />{en ? c.name_en : c.name_ar}
                  </button>
                ))}
                {canEdit && <button type="button" className="opt-toggle add" onClick={() => setQuick('color')}><Icon name="plus" size={16} />{t('admin.optionsPage.addColor')}</button>}
              </div>
            </div>
            <div className="mb-3">
              <div className="form-label">{t('admin.editor.sizes')}</div>
              <div className="pill-row">
                {opts.sizes.map((s) => (
                  <button key={s.id} type="button" className={`opt-toggle${sizes.includes(s.id) ? ' is-on' : ''}`} aria-pressed={sizes.includes(s.id)} onClick={() => toggleIn(sizes, setSizes, s.id)} dir="ltr">{s.name}</button>
                ))}
                {canEdit && <button type="button" className="opt-toggle add" onClick={() => setQuick('size')}><Icon name="plus" size={16} />{t('admin.optionsPage.addSize')}</button>}
              </div>
            </div>

            {rows.length > 1 && canEdit && (
              <div className="d-flex flex-wrap gap-2 align-items-end mb-3">
                <div style={{ width: 160 }}>
                  <label className="form-label small" htmlFor="fill">{t('admin.editor.fillStock')}</label>
                  <input id="fill" type="number" min="0" inputMode="numeric" className="form-control" value={fill} onChange={(e) => setFill(e.target.value)} />
                </div>
                <button type="button" className="btn btn-outline-ink" onClick={() => { if (fill !== '') { rows.forEach((r) => setCell(r.k, { stock: fill })) } }}>{t('admin.editor.fill')}</button>
              </div>
            )}

            <div className="variant-list">
              {rows.map((r) => {
                const x = cell(r.k)
                return (
                  <div key={r.k} className={`variant-row${x.is_active ? '' : ' is-off'}`}>
                    <div className="v-label">
                      {r.c && <span className="swatch-dot" style={{ background: r.c.hex }} />}
                      <span className="truncate">{r.c ? (en ? r.c.name_en : r.c.name_ar) : ''}{r.c && r.s ? ' · ' : ''}{r.s ? r.s.name : (!r.c ? t('admin.editor.noSize') : '')}</span>
                    </div>
                    <label className="v-field"><span>{t('admin.editor.stock')}</span>
                      <input type="number" min="0" inputMode="numeric" className="form-control" value={x.stock} onChange={(e) => setCell(r.k, { stock: e.target.value })} />
                    </label>
                    <label className="v-field"><span>{t('admin.editor.sku')}</span>
                      <input className="form-control" dir="ltr" maxLength={64} value={x.sku} onChange={(e) => setCell(r.k, { sku: e.target.value })} />
                    </label>
                    <label className="v-field"><span>{t('admin.editor.priceOverride')}</span>
                      <input type="number" min="0" inputMode="decimal" className="form-control" placeholder={v.price} value={x.price_override} onChange={(e) => setCell(r.k, { price_override: e.target.value })} />
                    </label>
                    <label className="form-check v-active">
                      <input type="checkbox" className="form-check-input" checked={!!x.is_active} onChange={(e) => setCell(r.k, { is_active: e.target.checked })} />
                      <span>{t('admin.editor.active')}</span>
                    </label>
                  </div>
                )
              })}
            </div>
            {errors.variants && <div className="field-error mt-2" role="alert">{errors.variants}</div>}
            <div className="mt-3 fw-semibold">{t('admin.editor.total', { count: total })}</div>
          </section>

          <Images productId={isNew ? null : id} images={images} setImages={setImages} colors={colorList} canEdit={canEdit} />
        </div>

        <aside className="editor-side">
          <section className="tile">
            <h2 className="h4 mb-3">{t('admin.editor.pricing')}</h2>
            <Field label={t('admin.editor.price')} type="number" min="0" inputMode="decimal" dir="ltr" {...bind('price')} />
            <Field label={t('admin.editor.compare')} type="number" min="0" inputMode="decimal" dir="ltr" hint={t('admin.editor.compareHint')} {...bind('compare_at_price')} />
          </section>
          <section className="tile">
            <h2 className="h4 mb-3">{t('admin.editor.visibility')}</h2>
            <label className="form-label" htmlFor="p-status">{t('admin.editor.status')}</label>
            <select id="p-status" className="form-select mb-3" value={v.status} onChange={(e) => change('status', e.target.value)}>
              {['draft', 'active', 'archived'].map((s) => <option key={s} value={s}>{t(`admin.status.${s}`)}</option>)}
            </select>
            <label className="form-check mb-2">
              <input type="checkbox" className="form-check-input" checked={!!v.is_featured} onChange={(e) => change('is_featured', e.target.checked)} />
              <span>{t('admin.editor.featured')}</span>
            </label>
            <label className="form-check mb-3">
              <input type="checkbox" className="form-check-input" checked={!!v.is_limited} onChange={(e) => change('is_limited', e.target.checked)} />
              <span>{t('admin.editor.limited')}</span>
            </label>
            <Field label={t('admin.editor.sortOrder')} type="number" min="0" inputMode="numeric" dir="ltr" {...bind('sort_order')} />
          </section>
          {!isNew && canEdit && (
            <button type="button" className="btn btn-outline-danger w-100" onClick={() => setDeleting(true)}>{t('admin.editor.delete')}</button>
          )}
        </aside>
      </fieldset>

      {canEdit && (
        <div className="save-bar">
          {dirty && <span className="small text-muted-clay">{t('admin.editor.unsaved')}</span>}
          <Link to="/admin/products" className="btn btn-outline-ink">{t('common.cancel')}</Link>
          <button type="submit" className="btn btn-primary px-5" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
        </div>
      )}

      {quick === 'color' && <ColorForm onClose={() => setQuick(null)} onSaved={(c) => { setQuick(null); setOpts((o) => ({ ...o, colors: [...o.colors, c] })); setColors((s) => [...s, c.id]); setDirty(true) }} />}
      {quick === 'size' && <SizeForm onClose={() => setQuick(null)} onSaved={(s) => { setQuick(null); setOpts((o) => ({ ...o, sizes: [...o.sizes, s] })); setSizes((x) => [...x, s.id]); setDirty(true) }} />}
      {deleting && (
        <ConfirmDelete
          title={t('admin.editor.deleteTitle', { name: title })}
          text={t('admin.editor.deleteLead')}
          onClose={() => setDeleting(false)}
          onConfirm={async () => { await api.delete(`/admin/products/${id}`); setDirty(false); toast(t('common.deleted')); nav('/admin/products', { replace: true }) }}
        />
      )}
    </form>
  )
}

function Images({ productId, images, setImages, colors, canEdit }) {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const [progress, setProgress] = useState(null)
  const [error, setError] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const input = useRef(null)

  const upload = async (files) => {
    const list = [...files].slice(0, 10)
    if (!list.length) return
    setError(null)
    try {
      // one at a time: a weak phone connection uploads reliably, and progress is honest
      for (let i = 0; i < list.length; i++) {
        setProgress({ done: i, total: list.length })
        const file = await resizeImage(list[i])
        const fd = new FormData()
        fd.append('images[]', file)
        const { data } = await api.post(`/admin/products/${productId}/images`, fd, { timeout: 120000 })
        setImages(data.data)
      }
    } catch (e) { setError(e) } finally {
      setProgress(null)
      if (input.current) input.current.value = ''
    }
  }

  const reorder = async (ids) => {
    try { setImages((await api.post(`/admin/products/${productId}/images/reorder`, { ids })).data.data) } catch (e) { setError(e) }
  }
  const move = (i, d) => {
    const j = i + d
    if (j < 0 || j >= images.length) return
    const ids = images.map((x) => x.id)
    ;[ids[i], ids[j]] = [ids[j], ids[i]]
    reorder(ids)
  }
  const patch = async (img, body) => {
    try { setImages((await api.patch(`/admin/products/${productId}/images/${img.id}`, body)).data.data) } catch (e) { setError(e) }
  }

  return (
    <section className="tile">
      <div className="d-flex flex-wrap justify-content-between align-items-start gap-2">
        <h2 className="h4 mb-1">{t('admin.editor.images')}</h2>
        {productId && canEdit && (
          <>
            <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" multiple className="visually-hidden" id="img-up" onChange={(e) => upload(e.target.files)} disabled={!!progress} />
            <label htmlFor="img-up" className={`btn btn-outline-ink${progress ? ' disabled' : ''}`}><Icon name="plus" size={18} />{t('admin.editor.upload')}</label>
          </>
        )}
      </div>
      <p className="text-muted-clay small">{productId ? t('admin.editor.imagesLead') : t('admin.editor.imagesSaveFirst')}</p>
      <ErrorAlert error={error} />
      {progress && <p className="fw-semibold" role="status">{t('admin.editor.uploading', { done: progress.done + 1, total: progress.total })}</p>}

      <div className="img-grid">
        {images.map((img, i) => (
          <figure key={img.id} className={`img-card${i === 0 ? ' is-main' : ''}`}>
            <div className="img-box"><img src={img.url} alt="" loading="lazy" /></div>
            {canEdit && (
              <figcaption>
                <div className="d-flex gap-1">
                  <button type="button" className="btn-icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('admin.categoriesPage.moveUp')}>{i18n.dir() === 'rtl' ? '→' : '←'}</button>
                  <button type="button" className="btn-icon sm" disabled={i === images.length - 1} onClick={() => move(i, 1)} aria-label={t('admin.categoriesPage.moveDown')}>{i18n.dir() === 'rtl' ? '←' : '→'}</button>
                  {i > 0 && <button type="button" className="btn-link-clay small ms-auto" onClick={() => reorder([img.id, ...images.filter((x) => x.id !== img.id).map((x) => x.id)])}>{t('admin.editor.makeMain')}</button>}
                </div>
                {colors.length > 0 && (
                  <select className="form-select form-select-sm" aria-label={t('admin.editor.imageColor')} value={img.color_id ?? ''} onChange={(e) => patch(img, { color_id: e.target.value ? Number(e.target.value) : null })}>
                    <option value="">{t('admin.editor.allColors')}</option>
                    {colors.map((c) => <option key={c.id} value={c.id}>{en ? c.name_en : c.name_ar}</option>)}
                  </select>
                )}
                <input className="form-control form-control-sm" placeholder={t('admin.editor.altAr')} defaultValue={img.alt_ar ?? ''} onBlur={(e) => { if (e.target.value !== (img.alt_ar ?? '')) patch(img, { alt_ar: e.target.value || null }) }} />
                <button type="button" className="btn btn-outline-danger btn-sm-44 w-100" onClick={() => setDeleting(img)}>{t('admin.editor.deleteImage')}</button>
              </figcaption>
            )}
          </figure>
        ))}
      </div>

      {deleting && (
        <ConfirmDelete
          title={t('admin.editor.deleteImageTitle')}
          text={t('admin.editor.deleteImageLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { const { data } = await api.delete(`/admin/products/${productId}/images/${deleting.id}`); setImages(data.data); setDeleting(null) }}
        />
      )}
    </section>
  )
}
