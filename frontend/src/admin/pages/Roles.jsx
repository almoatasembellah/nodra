import { useCallback, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { useToast } from '../../components/ui/Toast'
import { useAuth } from '../../context/AuthContext'
import { useForm } from '../../hooks/useForm'
import Modal from '../../components/ui/Modal'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { ChipsMore, RowMenu } from '../../components/ui/Dropdown'
import PermissionPicker from '../PermissionPicker'
import { ConfirmDelete, roleLabel } from './Staff'

export default function Roles() {
  const { t } = useTranslation()
  const toast = useToast()
  const { refresh: refreshMe } = useAuth()
  const [roles, setRoles] = useState(null)
  const [groups, setGroups] = useState([])
  const [loadError, setLoadError] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    try { setRoles((await api.get('/admin/roles')).data.data); setLoadError(null) } catch (e) { setLoadError(e) }
  }, [])
  useEffect(() => {
    load()
    api.get('/admin/permissions').then(({ data }) => setGroups(data.data)).catch(() => {})
  }, [load])

  const saved = async (msg) => { toast(msg); await load(); await refreshMe() }

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.roles')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.rolesPage.lead')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}><Icon name="plus" size={20} />{t('admin.rolesPage.add')}</button>
      </div>

      <ErrorAlert error={loadError} />
      {roles === null && !loadError && <p className="text-muted-clay">{t('common.loading')}</p>}

      <div className="tile-grid">
        {roles?.map((r) => (
          <article key={r.id} className="tile d-flex flex-column">
            <div className="tile-kicker mb-2">
              {r.locked ? t('admin.rolesPage.locked') : t('admin.rolesPage.permsCount', { count: r.permissions.length })} · {t('admin.rolesPage.usersCount', { count: r.users_count })}
            </div>
            <h3 className="text-break">{roleLabel(t, r.name)}</h3>
            <div className="small text-muted-clay mb-3" dir="ltr" style={{ textAlign: 'start' }}>{r.name}</div>
            <div className="mb-3">
              {r.locked
                ? <span className="chip is-super">{t('admin.allPermissions')}</span>
                : <ChipsMore max={4} moreLabel={t('admin.morePerms')} chips={r.permissions.map((p) => ({ key: p, label: t(`admin.perms.${p}`) }))} />}
            </div>
            {!r.locked && (
              <div className="d-flex flex-wrap align-items-center gap-2 mt-auto">
                <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditing(r)}><Icon name="edit" size={18} />{t('common.edit')}</button>
                <span className="ms-auto"><RowMenu ariaLabel={t('admin.more')} items={[{ label: t('common.delete'), icon: 'trash', danger: true, onClick: () => setDeleting(r) }]} /></span>
              </div>
            )}
          </article>
        ))}
      </div>

      {editing && <RoleForm role={editing.id ? editing : null} groups={groups} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); saved(t('common.saved')) }} />}
      {deleting && (
        <ConfirmDelete
          title={t('admin.rolesPage.deleteTitle', { name: roleLabel(t, deleting.name) })}
          text={t('admin.rolesPage.deleteLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/roles/${deleting.id}`); setDeleting(null); saved(t('common.deleted')) }}
        />
      )}
    </>
  )
}

function RoleForm({ role, groups, onClose, onSaved }) {
  const { t } = useTranslation()
  const f = useForm({ name: role?.name ?? '', permissions: role?.permissions ?? [] }, { required: ['name'] })
  const onSubmit = f.submit(async (v) => {
    if (role) await api.put(`/admin/roles/${role.id}`, v)
    else await api.post('/admin/roles', v)
    onSaved()
  })
  return (
    <Modal
      wide
      busy={f.busy}
      title={role ? t('admin.rolesPage.editTitle', { name: roleLabel(t, role.name) }) : t('admin.rolesPage.createTitle')}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
        <button type="submit" form="role-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
      </>}
    >
      <form id="role-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <Field label={t('admin.rolesPage.name')} dir="ltr" autoComplete="off" {...f.bind('name')} />
        <PermissionPicker groups={groups} value={f.values.permissions} onChange={(permissions) => f.setValues((s) => ({ ...s, permissions }))} />
        {f.errors.permissions && <div className="field-error mt-2" role="alert">{f.errors.permissions}</div>}
      </form>
    </Modal>
  )
}
