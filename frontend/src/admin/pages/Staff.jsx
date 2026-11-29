import { useCallback, useEffect, useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useAuth } from '../../context/AuthContext'
import { useToast } from '../../components/ui/Toast'
import { useForm } from '../../hooks/useForm'
import Modal from '../../components/ui/Modal'
import Field, { ErrorAlert } from '../../components/ui/Field'
import Icon from '../../components/ui/Icon'
import { ChipsMore, RowMenu } from '../../components/ui/Dropdown'
import PermissionPicker from '../PermissionPicker'

export const roleLabel = (t, name) => t(`admin.roleNames.${name}`, { defaultValue: name })

export default function Staff() {
  const { t, i18n } = useTranslation()
  const { user: me, refresh: refreshMe } = useAuth()
  const toast = useToast()
  const [list, setList] = useState(null)
  const [loadError, setLoadError] = useState(null)
  const [q, setQ] = useState('')
  const [roles, setRoles] = useState([])
  const [groups, setGroups] = useState([])
  const [editing, setEditing] = useState(null) // {} = create, user = edit
  const [resetting, setResetting] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async (query = '') => {
    try {
      const { data } = await api.get('/admin/staff', { params: { q: query || undefined } })
      setList(data.data)
      setLoadError(null)
    } catch (e) { setLoadError(e) }
  }, [])

  useEffect(() => {
    load()
    api.get('/admin/roles').then(({ data }) => setRoles(data.data)).catch(() => {})
    api.get('/admin/permissions').then(({ data }) => setGroups(data.data)).catch(() => {})
  }, [load])

  useEffect(() => {
    const id = setTimeout(() => load(q.trim()), 300)
    return () => clearTimeout(id)
  }, [q, load])

  const afterSave = async (msg, savedId) => {
    toast(msg)
    await load(q.trim())
    if (savedId === me.id) await refreshMe()
  }

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.staff')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.staffPage.lead')}</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setEditing({})}><Icon name="plus" size={20} />{t('admin.staffPage.add')}</button>
      </div>

      <div className="toolbar">
        <div className="search position-relative">
          <input
            type="search"
            className="form-control"
            placeholder={t('admin.staffPage.searchPh')}
            aria-label={t('common.search')}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
      </div>

      <ErrorAlert error={loadError} />
      {list === null && !loadError && <p className="text-muted-clay">{t('common.loading')}</p>}
      {list?.length === 0 && <div className="empty-state">{t('admin.staffPage.empty')}</div>}

      <div className="people">
        {list?.map((u) => (
          <article key={u.id} className={`person${u.is_active ? '' : ' is-off'}`}>
            <div className="avatar" aria-hidden="true">{u.name.trim().charAt(0).toUpperCase()}</div>
            <div className="who">
              <div className="nm truncate">
                {u.name} {u.id === me.id && <span className="chip ms-1">{t('admin.staffPage.you')}</span>}
              </div>
              <div className="em truncate" dir="ltr" style={{ textAlign: 'start' }}>{u.email}</div>
              <div className="small text-muted-clay mt-1">
                <span className={`status ${u.is_active ? 'on' : 'off'} me-2`}>{u.is_active ? t('admin.staffPage.active') : t('admin.staffPage.inactive')}</span>
                {u.last_login_at ? t('admin.staffPage.lastLogin', { date: formatDate(u.last_login_at, i18n.resolvedLanguage) }) : t('admin.staffPage.neverLoggedIn')}
              </div>
            </div>
            <div className="chips">
              <ChipsMore max={3} moreLabel={t('admin.morePerms')} chips={[
                ...u.roles.map((r) => ({ key: `r-${r}`, label: roleLabel(t, r), className: r === 'super-admin' ? 'is-super' : '' })),
                ...u.direct_permissions.map((p) => ({ key: `p-${p}`, label: t(`admin.perms.${p}`), className: 'is-perm' })),
              ]} />
            </div>
            <div className="acts">
              <button type="button" className="btn btn-outline-ink btn-sm-44" onClick={() => setEditing(u)}><Icon name="edit" size={18} />{t('common.edit')}</button>
              <RowMenu ariaLabel={t('admin.more')} items={[
                { label: t('admin.staffPage.resetPassword'), icon: 'key', onClick: () => setResetting(u) },
                { label: t('common.delete'), icon: 'trash', danger: true, hidden: u.id === me.id, onClick: () => setDeleting(u) },
              ]} />
            </div>
          </article>
        ))}
      </div>

      {editing && (
        <StaffForm
          member={editing.id ? editing : null}
          roles={roles}
          groups={groups}
          isSelf={editing.id === me.id}
          onClose={() => setEditing(null)}
          onSaved={(u, created) => { setEditing(null); afterSave(created ? t('admin.staffPage.created') : t('admin.staffPage.updated'), u.id) }}
        />
      )}
      {resetting && <ResetPassword member={resetting} onClose={() => setResetting(null)} onDone={() => { setResetting(null); toast(t('admin.staffPage.passwordChanged')) }} />}
      {deleting && (
        <ConfirmDelete
          title={t('admin.staffPage.deleteTitle', { name: deleting.name })}
          text={t('admin.staffPage.deleteLead')}
          onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/staff/${deleting.id}`); setDeleting(null); afterSave(t('common.deleted')) }}
        />
      )}
    </>
  )
}

function StaffForm({ member, roles, groups, isSelf, onClose, onSaved }) {
  const { t } = useTranslation()
  const creating = !member
  const f = useForm(
    {
      name: member?.name ?? '',
      email: member?.email ?? '',
      phone: member?.phone ?? '',
      password: '',
      is_active: member?.is_active ?? true,
      roles: member?.roles ?? [],
      permissions: member?.direct_permissions ?? [],
    },
    { required: creating ? ['name', 'email', 'password'] : ['name', 'email'] },
  )
  const v = f.values
  const isSuper = v.roles.includes('super-admin')
  const inherited = useMemo(
    () => [...new Set(roles.filter((r) => v.roles.includes(r.name)).flatMap((r) => r.permissions))],
    [roles, v.roles],
  )
  const accessLocked = isSelf

  const toggleRole = (name) => f.setValues((s) => ({ ...s, roles: s.roles.includes(name) ? s.roles.filter((r) => r !== name) : [...s.roles, name] }))

  const onSubmit = f.submit(async (vals) => {
    const payload = { name: vals.name, email: vals.email, phone: vals.phone || null }
    if (!accessLocked) {
      Object.assign(payload, {
        is_active: vals.is_active,
        roles: vals.roles,
        // direct permissions already covered by a role are dropped to keep things tidy
        permissions: vals.roles.includes('super-admin') ? [] : vals.permissions.filter((p) => !inherited.includes(p)),
      })
    }
    if (creating) payload.password = vals.password
    const { data } = creating ? await api.post('/admin/staff', payload) : await api.patch(`/admin/staff/${member.id}`, payload)
    onSaved(data.data, creating)
  })

  return (
    <Modal
      wide
      busy={f.busy}
      title={creating ? t('admin.staffPage.createTitle') : t('admin.staffPage.editTitle', { name: member.name })}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
        <button type="submit" form="staff-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
      </>}
    >
      <form id="staff-form" onSubmit={onSubmit} noValidate>
        <ErrorAlert error={f.error} />
        <div className="row g-0 gx-md-3">
          <div className="col-md-6"><Field label={t('auth.name')} {...f.bind('name')} /></div>
          <div className="col-md-6"><Field label={t('auth.email')} type="email" dir="ltr" autoComplete="off" {...f.bind('email')} /></div>
          <div className="col-md-6"><Field label={t('auth.phone')} type="tel" dir="ltr" optional inputMode="numeric" maxLength={11} {...f.bind('phone')} /></div>
          {creating && <div className="col-md-6"><Field label={t('auth.password')} type="password" dir="ltr" autoComplete="new-password" hint={t('auth.passwordHint')} {...f.bind('password')} /></div>}
        </div>

        {accessLocked && <p className="alert-clay py-2 small" style={{ color: '#56644A', borderColor: 'rgba(86,100,74,.35)', background: 'rgba(138,154,123,.12)' }}>{t('admin.staffPage.selfLocked')}</p>}

        <label className="form-check mb-4">
          <input type="checkbox" className="form-check-input" checked={!!v.is_active} disabled={accessLocked} onChange={(e) => f.setValues((s) => ({ ...s, is_active: e.target.checked }))} />
          <span className="fw-semibold">{t('admin.staffPage.isActive')}</span>
        </label>

        <h3 className="h5 mb-2">{t('admin.staffPage.rolesLabel')}</h3>
        <div className="d-flex flex-wrap gap-2 mb-1">
          {roles.map((r) => (
            <label key={r.id} className="form-check border px-3 py-2" style={{ borderColor: 'rgba(43,33,28,.2)' }}>
              <input type="checkbox" className="form-check-input" checked={v.roles.includes(r.name)} disabled={accessLocked} onChange={() => toggleRole(r.name)} />
              <span>{roleLabel(t, r.name)}</span>
            </label>
          ))}
        </div>
        {f.errors.roles && <div className="field-error mb-2" role="alert">{f.errors.roles}</div>}

        <h3 className="h5 mt-4 mb-2">{t('admin.staffPage.extraPerms')}</h3>
        {isSuper
          ? <p className="text-muted-clay">{t('admin.staffPage.superLocked')}</p>
          : <PermissionPicker groups={groups} value={v.permissions} inherited={inherited} disabled={accessLocked} onChange={(permissions) => f.setValues((s) => ({ ...s, permissions }))} />}
        {f.errors.permissions && <div className="field-error mt-2" role="alert">{f.errors.permissions}</div>}
      </form>
    </Modal>
  )
}

function ResetPassword({ member, onClose, onDone }) {
  const { t } = useTranslation()
  const f = useForm({ password: '' }, { required: ['password'] })
  const onSubmit = f.submit(async (v) => {
    await api.post(`/admin/staff/${member.id}/reset-password`, v)
    onDone()
  })
  return (
    <Modal
      busy={f.busy}
      title={t('admin.staffPage.resetTitle', { name: member.name })}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={f.busy}>{t('common.cancel')}</button>
        <button type="submit" form="reset-form" className="btn btn-primary" disabled={f.busy}>{f.busy ? t('common.saving') : t('common.save')}</button>
      </>}
    >
      <form id="reset-form" onSubmit={onSubmit} noValidate>
        <p className="text-muted-clay">{t('admin.staffPage.resetLead')}</p>
        <ErrorAlert error={f.error} />
        <Field label={t('auth.password')} type="password" dir="ltr" autoComplete="new-password" hint={t('auth.passwordHint')} {...f.bind('password')} />
      </form>
    </Modal>
  )
}

export function ConfirmDelete({ title, text, onClose, onConfirm }) {
  const { t } = useTranslation()
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const go = async () => {
    setBusy(true); setError(null)
    try { await onConfirm() } catch (e) { setError(e); setBusy(false) }
  }
  return (
    <Modal
      busy={busy}
      title={title}
      onClose={onClose}
      footer={<>
        <button type="button" className="btn btn-outline-ink" onClick={onClose} disabled={busy}>{t('common.cancel')}</button>
        <button type="button" className="btn btn-danger" onClick={go} disabled={busy}>{busy ? t('common.loading') : t('common.delete')}</button>
      </>}
    >
      <ErrorAlert error={error} />
      <p className="mb-0">{text}</p>
    </Modal>
  )
}
