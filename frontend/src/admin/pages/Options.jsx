import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../components/ui/Toast'
import { useForm } from '../../hooks/useForm'
import Modal from '../../components/ui/Modal'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { RowMenu } from '../../components/ui/Dropdown'
import { ConfirmDelete } from './Staff'
import { moved } from './Categories'

export default function Options() {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const toast = useToast()
  const canEdit = can('products.manage')
  const en = i18n.resolvedLanguage === 'en'
  const [data, setData] = useState(null)
  const [error, setError] = useState(null)
  const [editColor, setEditColor] = useState(null)
  const [editSize, setEditSize] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    try { setData((await api.get('/admin/options')).data); setError(null) } catch (e) { setError(e) }
  }, [])
  useEffect(() => { load() }, [load])

  const reorder = async (type, list, i, d) => {
    const ids = moved(list, i, d)
    if (!ids) return
    try { setData((await api.post('/admin/options/reorder', { type, ids })).data) } catch (e) { setError(e) }
  }
  const saved = () => { toast(t('common.saved')); load() }

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.options')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 640 }}>{t('admin.optionsPage.lead')}</p>
        </div>
      </div>
      <ErrorAlert error={error} />

      <div className="options-grid">
        <section className="tile">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h2 className="h3 m-0">{t('admin.optionsPage.colors')}</h2>
            {canEdit && <button type="button" className="btn btn-outline-ink" onClick={() => setEditColor({})}><Icon name="plus" size={18} />{t('admin.optionsPage.addColor')}</button>}
          </div>
          {data?.colors.length === 0 && <p className="text-muted-clay">{t('admin.optionsPage.emptyColors')}</p>}
          <ul className="opt-list">
            {data?.colors.map((c, i, arr) => (
              <li key={c.id}>
                <span className="swatch-dot lg" style={{ background: c.hex }} />
                <span className="min-w-0 flex-grow-1 truncate"><b>{en ? c.name_en : c.name_ar}</b> <span className="text-muted-clay small">· {en ? c.name_ar : c.name_en}</span></span>
                <code className="small text-muted-clay" dir="ltr">{c.hex}</code>
                {canEdit && (
                  <span className="acts">
                    <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditColor(c)}><Icon name="edit" size={18} />{t('common.edit')}</button>
                    <RowMenu ariaLabel={t('admin.more')} items={[
                      { label: t('admin.categoriesPage.moveUp'), icon: 'up', disabled: i === 0, onClick: () => reorder('colors', arr, i, -1) },
                      { label: t('admin.categoriesPage.moveDown'), icon: 'down', disabled: i === arr.length - 1, onClick: () => reorder('colors', arr, i, 1) },
                      { label: t('common.delete'), icon: 'trash', danger: true, onClick: () => setDeleting({ type: 'colors', item: c, name: en ? c.name_en : c.name_ar }) },
                    ]} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>

        <section className="tile">
          <div className="d-flex flex-wrap align-items-center justify-content-between gap-2 mb-3">
            <h2 className="h3 m-0">{t('admin.optionsPage.sizes')}</h2>
            {canEdit && <button type="button" className="btn btn-outline-ink" onClick={() => setEditSize({})}><Icon name="plus" size={18} />{t('admin.optionsPage.addSize')}</button>}
          </div>
          {data?.sizes.length === 0 && <p className="text-muted-clay">{t('admin.optionsPage.emptySizes')}</p>}
          <ul className="opt-list">
            {data?.sizes.map((s, i, arr) => (
              <li key={s.id}>
                <span className="size-chip" dir="ltr">{s.name}</span>
                <span className="flex-grow-1" />
                {canEdit && (
                  <span className="acts">
                    <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditSize(s)}><Icon name="edit" size={18} />{t('common.edit')}</button>
                    <RowMenu ariaLabel={t('admin.more')} items={[
                      { label: t('admin.categoriesPage.moveUp'), icon: 'up', disabled: i === 0, onClick: () => reorder('sizes', arr, i, -1) },
                      { label: t('admin.categoriesPage.moveDown'), icon: 'down', disabled: i === arr.length - 1, onClick: () => reorder('sizes', arr, i, 1) },
                      { label: t('common.delete'), icon: 'trash', danger: true, onClick: () => setDeleting({ type: 'sizes', item: s, name: s.name }) },
                    ]} />
                  </span>
                )}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {editColor && <ColorForm color={editColor.id ? editColor : null} onClose={() => setEditColor(null)} onSaved={() => { setEditColor(null); saved() }} />}
      {editSize && <SizeForm size={editSize.id ? editSize : null} onClose={() => setEditSize(null)} onSaved={() => { setEditSize(null); saved() }} />}
      {deleting && (
        <ConfirmDelete
          title={t(deleting.type === 'colors' ? 'admin.optionsPage.deleteColor' : 'admin.optionsPage.deleteSize', { name: deleting.name })}
          text={t('admin.optionsPage.deleteLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/options/${deleting.type}/${deleting.item.id}`); setDeleting(null); toast(t('common.deleted')); load() }}
        />
      )}
    </>
  )
}

export function ColorForm({ color, onClose, onSaved }) {
  const { t } = useTranslation()
  const f = useForm({ name_ar: color?.name_ar ?? '', name_en: color?.name_en ?? '', hex: color?.hex ?? '#B5654A' }, { required: ['name_ar', 'name_en', 'hex'] })
  const onSubmit = f.submit(async (v) => {
    const { data } = color ? await api.put(`/admin/options/colors/${color.id}`, v) : await api.post('/admin/options/colors', v)
    onSaved(data.data)
  })
  return (
    <Modal busy={f.busy} title={t('admin.optionsPage.colorTitle')} onClose={onClose} footer={<>
      <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
      <button type="submit" form="color-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
    </>}>
      <form id="color-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('admin.categoriesPage.nameAr')} dir="rtl" {...f.bind('name_ar')} /></div>
          <div className="col-md-6"><Field label={t('admin.categoriesPage.nameEn')} dir="ltr" {...f.bind('name_en')} /></div>
        </div>
        <label className="form-label" htmlFor="hex">{t('admin.optionsPage.hex')}</label>
        <div className="d-flex gap-2 align-items-center">
          <input type="color" className="color-input" value={/^#[0-9a-f]{6}$/i.test(f.values.hex) ? f.values.hex : '#000000'} onChange={(e) => f.setValues((s) => ({ ...s, hex: e.target.value.toUpperCase() }))} aria-label={t('admin.optionsPage.hex')} />
          <input id="hex" className={`form-control${f.errors.hex ? ' is-invalid' : ''}`} dir="ltr" maxLength={7} value={f.values.hex} onChange={(e) => f.setValues((s) => ({ ...s, hex: e.target.value }))} />
        </div>
        {f.errors.hex && <div className="field-error">{f.errors.hex}</div>}
      </form>
    </Modal>
  )
}

export function SizeForm({ size, onClose, onSaved }) {
  const { t } = useTranslation()
  const f = useForm({ name: size?.name ?? '' }, { required: ['name'] })
  const onSubmit = f.submit(async (v) => {
    const { data } = size ? await api.put(`/admin/options/sizes/${size.id}`, v) : await api.post('/admin/options/sizes', v)
    onSaved(data.data)
  })
  return (
    <Modal busy={f.busy} title={t('admin.optionsPage.sizeTitle')} onClose={onClose} footer={<>
      <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
      <button type="submit" form="size-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
    </>}>
      <form id="size-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <Field label={t('admin.optionsPage.sizeName')} dir="ltr" maxLength={30} {...f.bind('name')} />
      </form>
    </Modal>
  )
}
