import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatPrice } from '../../lib/format'
import { useToast } from '../../components/ui/Toast'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { ImagePicker } from './HomeBuilder'
import { ConfirmDelete } from './Staff'

const MAX_PIECES = 8

/* ───────────────────────── list + order */
export function LooksList() {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const toast = useToast()
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { api.get('/admin/looks').then(({ data }) => setList(data.data)).catch(setError) }, [])

  const move = async (i, d) => {
    const j = i + d
    if (j < 0 || j >= list.length) return
    const next = [...list];[next[i], next[j]] = [next[j], next[i]]
    setList(next)
    try { const { data } = await api.post('/admin/looks/reorder', { ids: next.map((l) => l.id) }); setList(data.data); toast(t('common.saved')) } catch (e) { setError(e) }
  }

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.looks')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.looksPage.lead')}</p>
        </div>
        <div className="d-flex flex-wrap gap-2">
          <a href="/looks" target="_blank" rel="noreferrer" className="btn btn-outline-ink">{t('admin.looksPage.viewPage')}</a>
          <Link to="/admin/looks/new" className="btn btn-primary"><Icon name="plus" size={20} />{t('admin.looksPage.add')}</Link>
        </div>
      </div>
      <ErrorAlert error={error} />
      {list && list.length === 0 && <div className="tile text-muted-clay">{t('admin.looksPage.empty')}</div>}
      <div className="look-cards">
        {list?.map((l, i) => (
          <div key={l.id} className="look-card">
            <Link to={`/admin/looks/${l.id}`} className="lc-media" aria-label={en ? l.name_en : l.name_ar}>
              {l.image ? <img src={l.image} alt="" loading="lazy" /> : <span className="lc-noimg">{t('admin.looksPage.noImage')}</span>}
            </Link>
            <div className="lc-body">
              <Link to={`/admin/looks/${l.id}`} className="lc-name">{en ? l.name_en : l.name_ar}</Link>
              <div className="lc-meta">
                <span className={`status ${l.is_active ? 'on' : 'off'}`}>{l.is_active ? t('admin.looksPage.visible') : t('admin.looksPage.hidden')}</span>
                <span className="text-muted-clay">{t('admin.looksPage.piecesCount', { count: l.items_count })}</span>
                {l.bundle_discount > 0 && <span className="lc-bundle">−{l.bundle_discount}%</span>}
              </div>
              <div className="lc-order">
                <button type="button" className="btn-icon" onClick={() => move(i, -1)} disabled={i === 0} aria-label={t('admin.looksPage.up')}><Icon name="up" /></button>
                <button type="button" className="btn-icon" onClick={() => move(i, 1)} disabled={i === list.length - 1} aria-label={t('admin.looksPage.down')}><Icon name="down" /></button>
                <span className="num">{String(i + 1).padStart(2, '0')}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </>
  )
}

/* ───────────────────────── editor */
const EMPTY = { name_ar: '', name_en: '', description_ar: '', description_en: '', image_path: null, image: null, bundle_discount: 0, is_active: true, items: [] }

export function LookEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const lang = i18n.resolvedLanguage
  const nav = useNavigate()
  const toast = useToast()
  const [v, setV] = useState(isNew ? EMPTY : null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [sel, setSel] = useState(0)
  const [deleting, setDeleting] = useState(false)
  const frame = useRef(null)

  const load = useCallback(async () => {
    try {
      const { data } = await api.get(`/admin/looks/${id}`)
      const d = data.data
      setV({ ...EMPTY, ...d, description_ar: d.description_ar ?? '', description_en: d.description_en ?? '' })
    } catch (e) { setError(e) }
  }, [id])
  useEffect(() => { if (!isNew) load() }, [isNew, load])

  const set = (k) => (e) => { setV((s) => ({ ...s, [k]: e.target.value })); setErrors((s) => ({ ...s, [k]: undefined })) }
  const bind = (k) => ({ value: v[k] ?? '', onChange: set(k), error: errors[k] })
  const setItems = (fn) => { setV((s) => ({ ...s, items: fn(s.items) })); setErrors((s) => ({ ...s, items: undefined })) }

  const addPiece = (p) => {
    if (v.items.some((it) => it.product_id === p.product_id)) return
    if (v.items.length >= MAX_PIECES) { toast(t('admin.looksPage.maxPieces')); return }
    const n = v.items.length
    setItems((items) => [...items, { product_id: p.product_id, color_id: p.colors[0]?.id ?? null, pin_x: 50, pin_y: Math.min(90, 22 + n * 9), product: p }])
    setSel(n)
  }
  const patchItem = (i, p) => setItems((items) => items.map((it, j) => (j === i ? { ...it, ...p } : it)))
  const moveItem = (i, d) => {
    const j = i + d
    if (j < 0 || j >= v.items.length) return
    setItems((items) => { const next = [...items];[next[i], next[j]] = [next[j], next[i]]; return next })
    setSel(j)
  }
  const removeItem = (i) => { setItems((items) => items.filter((_, j) => j !== i)); setSel((s) => Math.max(0, s > i ? s - 1 : s === i ? 0 : s)) }

  // click on the photo: place the selected piece (coordinates in % of the photo)
  const place = (e) => {
    if (!v.items[sel]) return
    const r = frame.current.getBoundingClientRect()
    const x = Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100))
    const y = Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100))
    patchItem(sel, { pin_x: Math.round(x * 100) / 100, pin_y: Math.round(y * 100) / 100 })
  }
  // keyboard: arrows nudge the selected pin
  const nudge = (e) => {
    const it = v.items[sel]
    if (!it) return
    const step = e.shiftKey ? 5 : 1
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] }[e.key]
    if (!d) return
    e.preventDefault()
    patchItem(sel, { pin_x: Math.min(100, Math.max(0, it.pin_x + d[0])), pin_y: Math.min(100, Math.max(0, it.pin_y + d[1])) })
  }

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null); setErrors({})
    try {
      const payload = {
        name_ar: v.name_ar, name_en: v.name_en, description_ar: v.description_ar || null, description_en: v.description_en || null,
        image_path: v.image_path, bundle_discount: Number(v.bundle_discount) || 0, is_active: !!v.is_active,
        items: v.items.map((it) => ({ product_id: it.product_id, color_id: it.color_id || null, pin_x: it.pin_x, pin_y: it.pin_y })),
      }
      const { data } = isNew ? await api.post('/admin/looks', payload) : await api.put(`/admin/looks/${id}`, payload)
      toast(t('common.saved'))
      if (isNew) nav(`/admin/looks/${data.data.id}`, { replace: true })
      else setV((s) => ({ ...s, ...data.data, description_ar: data.data.description_ar ?? '', description_en: data.data.description_en ?? '' }))
    } catch (err) {
      setError(err)
      const map = {}
      Object.entries(err.errors || {}).forEach(([k, m]) => { map[k.startsWith('items') ? 'items' : k] = map[k.startsWith('items') ? 'items' : k] || m[0] })
      setErrors(map)
    } finally { setBusy(false) }
  }

  if (error && !v) return <ErrorAlert error={error} />
  if (!v) return <p className="text-muted-clay">{t('common.loading')}</p>

  const selItem = v.items[sel]

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-top">
        <div className="min-w-0">
          <Link to="/admin/looks" className="btn-link-clay small">← {t('admin.looksPage.back')}</Link>
          <h1 className="mt-1 text-break">{isNew ? t('admin.looksPage.newTitle') : ((en ? v.name_en : v.name_ar) || t('admin.looksPage.editTitle'))}</h1>
        </div>
        {!isNew && v.is_active && <a className="btn btn-outline-ink" href="/looks" target="_blank" rel="noreferrer">{t('admin.looksPage.viewPage')}</a>}
      </div>
      <ErrorAlert error={error} />

      <div className="tile mb-3">
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('admin.looksPage.name_ar')} dir="rtl" maxLength={120} {...bind('name_ar')} /></div>
          <div className="col-md-6"><Field label={t('admin.looksPage.name_en')} dir="ltr" maxLength={120} {...bind('name_en')} /></div>
          <div className="col-md-6"><Field label={t('admin.looksPage.description_ar')} optional dir="rtl" maxLength={300} {...bind('description_ar')} /></div>
          <div className="col-md-6"><Field label={t('admin.looksPage.description_en')} optional dir="ltr" maxLength={300} {...bind('description_en')} /></div>
          <div className="col-md-4"><Field label={t('admin.looksPage.bundle')} type="number" inputMode="numeric" min={0} max={50} dir="ltr" hint={t('admin.looksPage.bundleHelp')} {...bind('bundle_discount')} /></div>
        </div>
        <label className="form-check">
          <input type="checkbox" className="form-check-input" checked={!!v.is_active} onChange={(e) => setV((s) => ({ ...s, is_active: e.target.checked }))} />
          <span className="fw-semibold">{t('admin.looksPage.active')}</span>
        </label>
      </div>

      <div className="look-builder">
        <div className="tile lb-photo">
          <h2 className="h5 mb-1">{t('admin.looksPage.image')}</h2>
          <p className="small text-muted-clay mb-3">{t('admin.looksPage.imageHint')}</p>
          {v.image ? (
            <>
              <p className="lb-hint" role="status">
                <Icon name="pin" size={16} />{' '}
                {selItem ? t('admin.looksPage.placing', { n: sel + 1 }) : t('admin.looksPage.pinHint')}
              </p>
              <div className="lb-stage">
                <div ref={frame} className="lb-frame" onClick={place} onKeyDown={nudge} tabIndex={0} role="application"
                  aria-label={selItem ? t('admin.looksPage.placing', { n: sel + 1 }) : t('admin.looksPage.pinHint')}>
                  <img src={v.image} alt="" draggable={false} />
                  {v.items.map((it, i) => (
                    <button key={it.product_id} type="button" className={`lm-pin${i === sel ? ' is-on' : ''}`} style={{ left: `${it.pin_x}%`, top: `${it.pin_y}%` }}
                      onClick={(e) => { e.stopPropagation(); setSel(i) }} aria-label={t('admin.looksPage.selectPiece', { n: i + 1 })} tabIndex={-1}>
                      <span>{i + 1}</span>
                    </button>
                  ))}
                </div>
              </div>
            </>
          ) : null}
          <ImagePicker label="look" url={v.image} onChange={(path, url) => { setV((s) => ({ ...s, image_path: path, image: url })); setErrors((s) => ({ ...s, image_path: undefined })) }} />
          {errors.image_path && <div className="field-error" role="alert">{errors.image_path}</div>}
        </div>

        <div className="tile lb-pieces">
          <h2 className="h5 mb-3">{t('admin.looksPage.pieces')} <span className="text-muted-clay fw-normal">({v.items.length}/{MAX_PIECES})</span></h2>
          {!v.image && v.items.length > 0 && <p className="small text-muted-clay">{t('admin.looksPage.needImageFirst')}</p>}
          <ol className="lb-list">
            {v.items.map((it, i) => {
              const p = it.product || {}
              return (
                <li key={it.product_id} className={`lb-row${i === sel ? ' is-sel' : ''}`}>
                  <button type="button" className="lb-pick" onClick={() => setSel(i)} aria-pressed={i === sel} aria-label={t('admin.looksPage.selectPiece', { n: i + 1 })}>
                    <span className="lp-num">{i + 1}</span>
                  </button>
                  <span className="lp-thumb">{p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="ph-media" />}</span>
                  <div className="lb-body">
                    <button type="button" className="lb-name" onClick={() => setSel(i)}>{en ? (p.name_en || p.name_ar) : p.name_ar}</button>
                    <div className="small text-muted-clay">
                      {formatPrice(p.price || 0, lang)}
                      {p.status && p.status !== 'active' && <span className="status off ms-2">{t('admin.looksPage.notOnStore')}</span>}
                    </div>
                    {p.colors?.length > 0 && (
                      <select className="form-select lb-color" value={it.color_id ?? ''} aria-label={t('admin.looksPage.color')}
                        onChange={(e) => patchItem(i, { color_id: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">{t('admin.looksPage.anyColor')}</option>
                        {p.colors.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                      </select>
                    )}
                  </div>
                  <div className="lb-tools">
                    <button type="button" className="btn-icon" onClick={() => moveItem(i, -1)} disabled={i === 0} aria-label={t('admin.looksPage.up')}><Icon name="up" /></button>
                    <button type="button" className="btn-icon" onClick={() => moveItem(i, 1)} disabled={i === v.items.length - 1} aria-label={t('admin.looksPage.down')}><Icon name="down" /></button>
                    <button type="button" className="btn-icon text-danger" onClick={() => removeItem(i)} aria-label={t('admin.looksPage.remove')}><Icon name="trash" /></button>
                  </div>
                </li>
              )
            })}
          </ol>
          {errors.items && <div className="field-error mb-2" role="alert">{errors.items}</div>}
          {v.items.length < MAX_PIECES && <ProductSearch onPick={addPiece} taken={v.items.map((it) => it.product_id)} />}
        </div>
      </div>

      {!isNew && <button type="button" className="btn btn-outline-danger mt-3" onClick={() => setDeleting(true)}>{t('admin.looksPage.deleteTitle')}</button>}

      <div className="save-bar">
        <Link to="/admin/looks" className="btn btn-outline-ink">{t('common.cancel')}</Link>
        <button type="submit" className="btn btn-primary px-5" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>

      {deleting && (
        <ConfirmDelete title={t('admin.looksPage.deleteTitle')} text={t('admin.looksPage.confirmDelete', { name: en ? v.name_en : v.name_ar })} onClose={() => setDeleting(false)}
          onConfirm={async () => { await api.delete(`/admin/looks/${id}`); toast(t('common.deleted')); nav('/admin/looks', { replace: true }) }} />
      )}
    </form>
  )
}

function ProductSearch({ onPick, taken }) {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const [q, setQ] = useState('')
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let alive = true
    const id = setTimeout(() => {
      api.get('/admin/looks-products', { params: { q: q.trim() || undefined } })
        .then(({ data }) => alive && (setRes(data.data), setError(null)))
        .catch((e) => alive && setError(e))
    }, 250)
    return () => { alive = false; clearTimeout(id) }
  }, [q])

  return (
    <div className="lb-search">
      <label className="form-label fw-semibold" htmlFor="look-search">{t('admin.looksPage.addPiece')}</label>
      <input id="look-search" type="search" className="form-control" placeholder={t('admin.looksPage.searchPh')} value={q} onChange={(e) => setQ(e.target.value)} autoComplete="off" />
      <ErrorAlert error={error} />
      {res && res.length === 0 && <p className="small text-muted-clay mt-2 mb-0">{t('admin.looksPage.noResults')}</p>}
      {res?.length > 0 && (
        <ul className="lb-results">
          {res.map((p) => {
            const isIn = taken.includes(p.product_id)
            return (
              <li key={p.product_id}>
                <button type="button" onClick={() => onPick(p)} disabled={isIn}>
                  <span className="lp-thumb">{p.image ? <img src={p.image} alt="" loading="lazy" /> : <span className="ph-media" />}</span>
                  <span className="nm truncate">{en ? (p.name_en || p.name_ar) : p.name_ar}</span>
                  {p.status !== 'active' && <span className="status off">{t('admin.looksPage.notOnStore')}</span>}
                  <span className="ms-auto small">{isIn ? t('admin.looksPage.alreadyIn') : <Icon name="plus" size={18} />}</span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
