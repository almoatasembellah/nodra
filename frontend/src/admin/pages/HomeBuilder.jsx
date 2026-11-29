import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useToast } from '../../components/ui/Toast'
import { ErrorAlert } from '../../components/ui/Field'
import { resizeImage } from '../resizeImage'

/** Upload an image (resized in the browser) → returns { path, url }. Shared with category images. */
// eslint-disable-next-line react-refresh/only-export-components
export async function uploadContentImage(file) {
  const small = await resizeImage(file)
  const fd = new FormData()
  fd.append('image', small)
  const { data } = await api.post('/admin/media', fd, { timeout: 120000 })
  return data.data
}

export function ImagePicker({ url, onChange, label }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const id = `img-${label}`.replace(/\W/g, '')
  return (
    <div className="img-picker">
      <div className="ip-box">{url ? <img src={url} alt="" /> : <span className="ph-media" />}</div>
      <div className="d-flex flex-wrap gap-2 mt-2">
        <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="visually-hidden" disabled={busy}
          onChange={async (e) => {
            const f = e.target.files?.[0]; if (!f) return
            setBusy(true); setError(null)
            try { const r = await uploadContentImage(f); onChange(r.path, r.url) } catch (err) { setError(err) } finally { setBusy(false); e.target.value = '' }
          }} />
        <label htmlFor={id} className={`btn btn-outline-ink btn-sm-44${busy ? ' disabled' : ''}`}>{busy ? t('common.loading') : url ? t('admin.homePage.changeImage') : t('admin.homePage.addImage')}</label>
        {url && <button type="button" className="btn btn-outline-danger btn-sm-44" onClick={() => onChange(null, null)}>{t('admin.homePage.removeImage')}</button>}
      </div>
      <ErrorAlert error={error} />
    </div>
  )
}

const TEXT_FIELDS = {
  hero: ['eyebrow', 'title', 'text', 'cta_label', 'cta2_label'],
  featured: ['title', 'subtitle'],
  new_arrivals: ['title', 'subtitle'],
  categories: ['title'],
  banner: ['title', 'text', 'cta_label'],
}

export default function HomeBuilder() {
  const { t } = useTranslation()
  const toast = useToast()
  const [sections, setSections] = useState(null)
  const [open, setOpen] = useState('hero')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => { api.get('/admin/home').then(({ data }) => setSections(data.data)).catch(setError) }, [])

  const patch = (type, p) => { setSections((ss) => ss.map((s) => (s.type === type ? { ...s, ...p } : s))); setDirty(true) }
  const move = (i, d) => {
    const j = i + d; if (j < 0 || j >= sections.length) return
    const next = [...sections];[next[i], next[j]] = [next[j], next[i]]; setSections(next); setDirty(true)
  }
  const save = async () => {
    setBusy(true); setError(null)
    try { const { data } = await api.put('/admin/home', { sections }); setSections(data.data); setDirty(false); toast(t('common.saved')) } catch (e) { setError(e) } finally { setBusy(false) }
  }

  if (error && !sections) return <ErrorAlert error={error} />
  if (!sections) return <p className="text-muted-clay">{t('common.loading')}</p>

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.home')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 640 }}>{t('admin.homePage.lead')}</p>
        </div>
        <a href="/" target="_blank" rel="noreferrer" className="btn btn-outline-ink">{t('admin.homePage.viewHome')}</a>
      </div>
      <ErrorAlert error={error} />

      <div className="hb-list">
        {sections.map((s, i) => (
          <section key={s.type} className={`hb-item${s.enabled ? '' : ' is-off'}`}>
            <div className="hb-head">
              <div className="d-flex gap-1">
                <button type="button" className="btn-icon sm" disabled={i === 0} onClick={() => move(i, -1)} aria-label={t('admin.categoriesPage.moveUp')}>↑</button>
                <button type="button" className="btn-icon sm" disabled={i === sections.length - 1} onClick={() => move(i, 1)} aria-label={t('admin.categoriesPage.moveDown')}>↓</button>
              </div>
              <button type="button" className="hb-title" onClick={() => setOpen(open === s.type ? null : s.type)} aria-expanded={open === s.type}>
                <b>{t(`admin.homePage.types.${s.type}`)}</b>
                <span className="small text-muted-clay d-block">{s.title_ar || t(`admin.homePage.hints.${s.type}`)}</span>
              </button>
              <label className="form-check ms-auto">
                <input type="checkbox" className="form-check-input" checked={s.enabled} onChange={(e) => patch(s.type, { enabled: e.target.checked })} />
                <span>{t('admin.homePage.show')}</span>
              </label>
            </div>

            {open === s.type && (
              <div className="hb-body">
                {'image' in s && <ImagePicker label={s.type} url={s.image_url} onChange={(path, url) => patch(s.type, { image: path, image_url: url })} />}
                {(TEXT_FIELDS[s.type] || []).map((f) => (
                  <div key={f} className="row g-0 gx-md-3">
                    {['ar', 'en'].map((l) => (
                      <div key={l} className="col-md-6 mb-3">
                        <label className="form-label small">{t(`admin.homePage.fields.${f}`)} — {l === 'ar' ? 'عربي' : 'English'}</label>
                        {f === 'text'
                          ? <textarea className="form-control" rows={2} dir={l === 'ar' ? 'rtl' : 'ltr'} value={s[`${f}_${l}`] ?? ''} onChange={(e) => patch(s.type, { [`${f}_${l}`]: e.target.value })} />
                          : <input className="form-control" dir={l === 'ar' ? 'rtl' : 'ltr'} value={s[`${f}_${l}`] ?? ''} onChange={(e) => patch(s.type, { [`${f}_${l}`]: e.target.value })} />}
                      </div>
                    ))}
                  </div>
                ))}
                {['cta_link', 'cta2_link'].filter((k) => k in s).map((k) => (
                  <div key={k} className="mb-3" style={{ maxWidth: 360 }}>
                    <label className="form-label small">{t(`admin.homePage.fields.${k}`)}</label>
                    <input className="form-control" dir="ltr" value={s[k] ?? ''} onChange={(e) => patch(s.type, { [k]: e.target.value })} placeholder="/shop" />
                  </div>
                ))}
                {'limit' in s && (
                  <div className="mb-3" style={{ maxWidth: 200 }}>
                    <label className="form-label small">{t('admin.homePage.fields.limit')}</label>
                    <input type="number" min="4" max="16" className="form-control" value={s.limit} onChange={(e) => patch(s.type, { limit: Number(e.target.value) })} />
                  </div>
                )}
                {s.type === 'values' && s.items.map((it, n) => (
                  <div key={n} className="tile mb-2">
                    <div className="row g-0 gx-md-3">
                      {['title', 'text'].flatMap((f) => ['ar', 'en'].map((l) => (
                        <div key={f + l} className="col-md-6 mb-2">
                          <label className="form-label small">{t(`admin.homePage.fields.${f}`)} {n + 1} — {l === 'ar' ? 'عربي' : 'English'}</label>
                          <input className="form-control" dir={l === 'ar' ? 'rtl' : 'ltr'} value={it[`${f}_${l}`] ?? ''}
                            onChange={(e) => patch('values', { items: s.items.map((x, k) => (k === n ? { ...x, [`${f}_${l}`]: e.target.value } : x)) })} />
                        </div>
                      )))}
                    </div>
                  </div>
                ))}
                {(s.type === 'featured' || s.type === 'categories') && <p className="small text-muted-clay mb-0">{t(`admin.homePage.hints.${s.type}`)}</p>}
              </div>
            )}
          </section>
        ))}
      </div>

      <div className="save-bar">
        {dirty && <span className="small text-muted-clay">{t('admin.editor.unsaved')}</span>}
        <button type="button" className="btn btn-primary px-5" onClick={save} disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>
    </>
  )
}
