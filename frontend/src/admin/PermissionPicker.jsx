import { useTranslation } from 'react-i18next'

/**
 * Grouped permission checkboxes. `inherited` = permissions already coming
 * from the selected roles (shown checked + locked, labelled "from role").
 */
export default function PermissionPicker({ groups, value, onChange, inherited = [], disabled = false }) {
  const { t } = useTranslation()
  const toggle = (p) => onChange(value.includes(p) ? value.filter((x) => x !== p) : [...value, p])

  return (
    <div className="perm-groups">
      {groups.map((g) => (
        <fieldset key={g.area} className="perm-group">
          <h4>{t(`admin.areas.${g.area}`)}</h4>
          {g.permissions.map((p) => {
            const fromRole = inherited.includes(p)
            return (
              <label key={p} className="form-check">
                <input
                  type="checkbox"
                  className="form-check-input"
                  checked={fromRole || value.includes(p)}
                  disabled={disabled || fromRole}
                  onChange={() => toggle(p)}
                />
                <span className="min-w-0">
                  {t(`admin.perms.${p}`)}
                  {fromRole && <span className="inherited d-block">{t('admin.staffPage.fromRole')}</span>}
                </span>
              </label>
            )
          })}
        </fieldset>
      ))}
    </div>
  )
}
