import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useToast } from '../../components/ui/Toast'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { RichText } from '../../components/catalog/Bits'
import { ConfirmDelete } from './Staff'

export function PagesList() {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  useEffect(() => { api.get('/admin/pages').then(({ data }) => setList(data.data)).catch(setError) }, [])

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.pages')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.pagesPage.lead')}</p>
        </div>
        <Link to="/admin/pages/new" className="btn btn-primary"><Icon name="plus" size={20} />{t('admin.pagesPage.add')}</Link>
      </div>
      <ErrorAlert error={error} />
      <div className="people">
        {list?.map((p) => (
          <Link key={p.id} to={`/admin/pages/${p.id}`} className="person prod-row">
            <span className="who">
              <span className="nm d-block">{en ? p.title_en : p.title_ar}</span>
              <span className="em d-block" dir="ltr" style={{ textAlign: 'start' }}>/page/{p.slug}</span>
            </span>
            <span className={`status ${p.is_published ? 'on' : 'off'}`}>{p.is_published ? t('admin.pagesPage.published') : t('admin.pagesPage.hidden')}</span>
            <span className="small text-muted-clay ms-auto">{formatDate(p.updated_at, i18n.resolvedLanguage)}</span>
          </Link>
        ))}
      </div>
    </>
  )
}

const EMPTY = { slug: '', title_ar: '', title_en: '', body_ar: '', body_en: '', meta_description_ar: '', meta_description_en: '', is_published: true }

export function PageEdit() {
  const { id } = useParams()
  const isNew = id === 'new'
  const { t } = useTranslation()
  const nav = useNavigate()
  const toast = useToast()
  const [v, setV] = useState(isNew ? EMPTY : null)
  const [errors, setErrors] = useState({})
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [tab, setTab] = useState('ar')
  const [preview, setPreview] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const load = useCallback(async () => {
    try { const { data } = await api.get(`/admin/pages/${id}`); setV({ ...EMPTY, ...Object.fromEntries(Object.entries(data.data).map(([k, x]) => [k, x ?? ''])) }) } catch (e) { setError(e) }
  }, [id])
  useEffect(() => { if (!isNew) load() }, [isNew, load])

  const set = (k) => (e) => { setV((s) => ({ ...s, [k]: e.target.value })); setErrors((s) => ({ ...s, [k]: undefined })) }
  const bind = (k) => ({ value: v[k] ?? '', onChange: set(k), error: errors[k] })

  const save = async (e) => {
    e.preventDefault()
    setBusy(true); setError(null); setErrors({})
    try {
      const payload = { ...v, is_published: !!v.is_published }
      const { data } = isNew ? await api.post('/admin/pages', payload) : await api.put(`/admin/pages/${id}`, payload)
      toast(t('common.saved'))
      if (isNew) nav(`/admin/pages/${data.data.id}`, { replace: true })
    } catch (err) {
      setError(err); setErrors(Object.fromEntries(Object.entries(err.errors || {}).map(([k, m]) => [k, m[0]])))
    } finally { setBusy(false) }
  }

  if (error && !v) return <ErrorAlert error={error} />
  if (!v) return <p className="text-muted-clay">{t('common.loading')}</p>

  return (
    <form onSubmit={save} noValidate>
      <div className="admin-top">
        <div className="min-w-0">
          <Link to="/admin/pages" className="btn-link-clay small">← {t('admin.pages')}</Link>
          <h1 className="mt-1 text-break">{isNew ? t('admin.pagesPage.add') : (v.title_ar || v.slug)}</h1>
        </div>
        {!isNew && v.is_published && <a className="btn btn-outline-ink" href={`/page/${v.slug}`} target="_blank" rel="noreferrer">{t('admin.editor.viewInStore')}</a>}
      </div>
      <ErrorAlert error={error} />

      <div className="tile mb-3">
        <div className="row g-0 gx-md-3">
          <div className="col-md-4"><Field label={t('admin.pagesPage.slug')} dir="ltr" hint={t('admin.pagesPage.slugHint')} {...bind('slug')} /></div>
          <div className="col-md-4"><Field label={t('admin.categoriesPage.nameAr')} dir="rtl" {...bind('title_ar')} /></div>
          <div className="col-md-4"><Field label={t('admin.categoriesPage.nameEn')} dir="ltr" {...bind('title_en')} /></div>
        </div>
        <label className="form-check">
          <input type="checkbox" className="form-check-input" checked={!!v.is_published} onChange={(e) => setV((s) => ({ ...s, is_published: e.target.checked }))} />
          <span className="fw-semibold">{t('admin.pagesPage.publish')}</span>
        </label>
      </div>

      <div className="tile">
        <div className="d-flex flex-wrap gap-2 justify-content-between align-items-center mb-3">
          <div className="status-tabs mb-0">
            {['ar', 'en'].map((l) => <button key={l} type="button" className={`chip-link${tab === l ? ' is-on' : ''}`} onClick={() => setTab(l)}>{l === 'ar' ? 'العربي' : 'English'}</button>)}
          </div>
          <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setPreview((p) => !p)}>{preview ? t('admin.pagesPage.editMode') : t('admin.pagesPage.preview')}</button>
        </div>
        {preview ? (
          <div className="page-preview" dir={tab === 'ar' ? 'rtl' : 'ltr'}><RichText text={v[`body_${tab}`]} /></div>
        ) : (
          <>
            <textarea className="form-control page-body" rows={16} dir={tab === 'ar' ? 'rtl' : 'ltr'} value={v[`body_${tab}`] ?? ''} onChange={set(`body_${tab}`)} aria-label={t('admin.pagesPage.body')} />
            <p className="small text-muted-clay mt-2 mb-3">{t('admin.pagesPage.formatHelp')}</p>
            <Field label={t('admin.pagesPage.meta')} optional maxLength={300} dir={tab === 'ar' ? 'rtl' : 'ltr'} hint={t('admin.pagesPage.metaHint')} {...bind(`meta_description_${tab}`)} />
          </>
        )}
      </div>

      {!isNew && <button type="button" className="btn btn-outline-danger mt-3" onClick={() => setDeleting(true)}>{t('admin.pagesPage.delete')}</button>}

      <div className="save-bar">
        <Link to="/admin/pages" className="btn btn-outline-ink">{t('common.cancel')}</Link>
        <button type="submit" className="btn btn-primary px-5" disabled={busy}>{busy ? t('common.saving') : t('common.save')}</button>
      </div>

      {deleting && (
        <ConfirmDelete title={t('admin.pagesPage.deleteTitle', { name: v.title_ar })} text={t('admin.pagesPage.deleteLead')} onClose={() => setDeleting(false)}
          onConfirm={async () => { await api.delete(`/admin/pages/${id}`); toast(t('common.deleted')); nav('/admin/pages', { replace: true }) }} />
      )}
    </form>
  )
}
