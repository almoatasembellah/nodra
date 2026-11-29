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
import { ImagePicker } from './HomeBuilder'

/** Move item at index i by d (−1 up / +1 down) inside its sibling group; returns new id order or null. */
export function moved(list, i, d) {
  const j = i + d
  if (j < 0 || j >= list.length) return null
  const next = [...list]
  ;[next[i], next[j]] = [next[j], next[i]]
  return next.map((x) => x.id)
}

export default function Categories() {
  const { t, i18n } = useTranslation()
  const { can } = useAuth()
  const toast = useToast()
  const canEdit = can('categories.manage')
  const [list, setList] = useState(null)
  const [error, setError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const en = i18n.resolvedLanguage === 'en'

  const load = useCallback(async () => {
    try { setList((await api.get('/admin/categories')).data.data); setError(null) } catch (e) { setError(e) }
  }, [])
  useEffect(() => { load() }, [load])

  const reorder = async (siblings, i, d) => {
    const ids = moved(siblings, i, d)
    if (!ids) return
    try { setList((await api.post('/admin/categories/reorder', { ids })).data.data) } catch (e) { setError(e) }
  }

  const roots = list?.filter((c) => !c.parent_id) || []
  const kids = (id) => list?.filter((c) => c.parent_id === id) || []
  const name = (c) => (en ? c.name_en : c.name_ar) || c.name

  const Row = ({ c, siblings, i, child }) => (
    <article className={`cat-row${child ? ' is-child' : ''}${c.is_active ? '' : ' is-off'}`}>
      <div className="min-w-0 flex-grow-1">
        <div className="fw-semibold truncate">{name(c)}</div>
        <div className="small text-muted-clay truncate" dir="ltr" style={{ textAlign: 'start' }}>/{c.slug} · {en ? c.name_ar : c.name_en}</div>
      </div>
      <span className="chip">{t('admin.categoriesPage.productsCount', { count: c.products_count ?? 0 })}</span>
      {!c.is_active && <span className="status off">{t('admin.categoriesPage.hidden')}</span>}
      <div className="acts">
        {canEdit && <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditing(c)}><Icon name="edit" size={18} />{t('common.edit')}</button>}
        <RowMenu ariaLabel={t('admin.more')} items={[
          { label: t('admin.categoriesPage.view'), icon: 'external', to: `/shop/${c.slug}`, target: '_blank', hidden: !c.is_active },
          { label: t('admin.categoriesPage.moveUp'), icon: 'up', hidden: !canEdit, disabled: i === 0, onClick: () => reorder(siblings, i, -1) },
          { label: t('admin.categoriesPage.moveDown'), icon: 'down', hidden: !canEdit, disabled: i === siblings.length - 1, onClick: () => reorder(siblings, i, 1) },
          { label: t('common.delete'), icon: 'trash', danger: true, hidden: !canEdit, onClick: () => setDeleting(c) },
        ]} />
      </div>
    </article>
  )

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.categories')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.categoriesPage.lead')}</p>
        </div>
        {canEdit && <button type="button" className="btn btn-primary" onClick={() => setEditing({})}><Icon name="plus" size={20} />{t('admin.categoriesPage.add')}</button>}
      </div>

      <ErrorAlert error={error} />
      {list === null && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {list?.length === 0 && <div className="empty-state">{t('admin.categoriesPage.empty')}</div>}

      <div className="cat-list">
        {roots.map((c, i) => (
          <div key={c.id} className="cat-group">
            <Row c={c} siblings={roots} i={i} />
            {kids(c.id).map((k, j, arr) => <Row key={k.id} c={k} siblings={arr} i={j} child />)}
          </div>
        ))}
      </div>

      {editing && (
        <CategoryForm
          category={editing.id ? editing : null}
          parents={roots.filter((r) => r.id !== editing.id)}
          onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); toast(t('common.saved')); load() }}
        />
      )}
      {deleting && (
        <ConfirmDelete
          title={t('admin.categoriesPage.deleteTitle', { name: name(deleting) })}
          text={t('admin.categoriesPage.deleteLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/categories/${deleting.id}`); setDeleting(null); toast(t('common.deleted')); load() }}
        />
      )}
    </>
  )
}

function CategoryForm({ category, parents, onClose, onSaved }) {
  const { t, i18n } = useTranslation()
  const en = i18n.resolvedLanguage === 'en'
  const f = useForm({
    name_ar: category?.name_ar ?? '',
    name_en: category?.name_en ?? '',
    slug: category?.slug ?? '',
    description_ar: category?.description_ar ?? '',
    description_en: category?.description_en ?? '',
    parent_id: category?.parent_id ?? '',
    is_active: category?.is_active ?? true,
    image_path: category?.image_path ?? null,
    image_url: category?.image ?? null,
  }, { required: ['name_ar', 'name_en'] })

  const onSubmit = f.submit(async (v) => {
    const { image_url, ...rest } = v // eslint-disable-line no-unused-vars
    const payload = { ...rest, parent_id: v.parent_id ? Number(v.parent_id) : null, slug: v.slug.trim() || null }
    if (category) await api.put(`/admin/categories/${category.id}`, payload)
    else await api.post('/admin/categories', payload)
    onSaved()
  })

  return (
    <Modal
      busy={f.busy}
      title={category ? t('admin.categoriesPage.editTitle', { name: en ? category.name_en : category.name_ar }) : t('admin.categoriesPage.createTitle')}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
        <button type="submit" form="cat-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
      </>}
    >
      <form id="cat-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('admin.categoriesPage.nameAr')} dir="rtl" {...f.bind('name_ar')} /></div>
          <div className="col-md-6"><Field label={t('admin.categoriesPage.nameEn')} dir="ltr" {...f.bind('name_en')} /></div>
        </div>
        <Field label={t('admin.categoriesPage.slug')} dir="ltr" optional hint={t('admin.categoriesPage.slugHint')} {...f.bind('slug')} />
        <div className="mb-3">
          <label className="form-label" htmlFor="cat-parent">{t('admin.categoriesPage.parent')}</label>
          <select id="cat-parent" className="form-select" value={f.values.parent_id ?? ''} onChange={(e) => f.setValues((s) => ({ ...s, parent_id: e.target.value }))}>
            <option value="">{t('admin.categoriesPage.noParent')}</option>
            {parents.map((p) => <option key={p.id} value={p.id}>{en ? p.name_en : p.name_ar}</option>)}
          </select>
          {f.errors.parent_id && <div className="field-error">{f.errors.parent_id}</div>}
        </div>
        <div className="row g-0 gx-md-3">
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="cat-da">{t('admin.categoriesPage.descAr')}</label>
            <textarea id="cat-da" className="form-control" rows={3} dir="rtl" value={f.values.description_ar} onChange={(e) => f.setValues((s) => ({ ...s, description_ar: e.target.value }))} />
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="cat-de">{t('admin.categoriesPage.descEn')}</label>
            <textarea id="cat-de" className="form-control" rows={3} dir="ltr" value={f.values.description_en} onChange={(e) => f.setValues((s) => ({ ...s, description_en: e.target.value }))} />
          </div>
        </div>
        <div className="mb-3">
          <div className="form-label">{t('admin.categoriesPage.image')}</div>
          <ImagePicker label="cat" url={f.values.image_url} onChange={(path, url) => f.setValues((s) => ({ ...s, image_path: path, image_url: url }))} />
          <div className="form-text text-muted-clay">{t('admin.categoriesPage.imageHint')}</div>
        </div>
        <label className="form-check">
          <input type="checkbox" className="form-check-input" checked={!!f.values.is_active} onChange={(e) => f.setValues((s) => ({ ...s, is_active: e.target.checked }))} />
          <span className="fw-semibold">{t('admin.categoriesPage.active')}</span>
        </label>
      </form>
    </Modal>
  )
}
