import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../../lib/api'
import { formatDate } from '../../lib/format'
import { useToast } from '../../components/ui/Toast'
import { ErrorAlert } from '../../components/ui/Field'
import { Stars } from '../../components/catalog/Bits'
import { ConfirmDelete } from './Staff'
import { RowMenu } from '../../components/ui/Dropdown'
import Icon from '../../components/ui/Icon'

const TABS = ['pending', 'approved', 'rejected', '']

export default function Reviews() {
  const { t, i18n } = useTranslation()
  const toast = useToast()
  const [status, setStatus] = useState('pending')
  const [res, setRes] = useState(null)
  const [error, setError] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    try { setRes((await api.get('/admin/reviews', { params: { status: status || undefined } })).data); setError(null) } catch (e) { setError(e) }
  }, [status])
  useEffect(() => { load() }, [load])

  const set = async (r, s) => {
    try { await api.patch(`/admin/reviews/${r.id}`, { status: s }); toast(t(`admin.reviewsPage.done.${s}`)); load() } catch (e) { setError(e) }
  }
  const counts = res?.meta?.counts || {}

  return (
    <>
      <div className="admin-top">
        <div className="min-w-0">
          <h1>{t('admin.reviews')}</h1>
          <p className="text-muted-clay mb-0 mt-2" style={{ maxWidth: 620 }}>{t('admin.reviewsPage.lead')}</p>
        </div>
      </div>
      <div className="status-tabs" role="tablist">
        {TABS.map((s) => (
          <button key={s || 'all'} type="button" role="tab" aria-selected={status === s} className={`chip-link${status === s ? ' is-on' : ''}`} onClick={() => setStatus(s)}>
            {s ? t(`reviews.status.${s}`) : t('shop.all')}
            <span className="tab-n">{s ? counts[s] ?? 0 : Object.values(counts).reduce((a, b) => a + b, 0)}</span>
          </button>
        ))}
      </div>
      <ErrorAlert error={error} />
      {!res && !error && <p className="text-muted-clay">{t('common.loading')}</p>}
      {res?.data.length === 0 && <div className="empty-state">{t('admin.reviewsPage.empty')}</div>}

      <div className="people">
        {res?.data.map((r) => (
          <article key={r.id} className="person review-row">
            {r.product && (
              <Link to={`/product/${r.product.slug}`} target="_blank" className="prod-thumb">
                {r.product.image ? <img src={r.product.image} alt="" loading="lazy" /> : <span className="ph-media" />}
              </Link>
            )}
            <div className="who">
              <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                <Stars value={r.rating} size={15} />
                <span className={`status ${r.status === 'approved' ? 'on' : 'off'}`}>{t(`reviews.status.${r.status}`)}</span>
                {r.verified && <span className="chip">✓ {t('reviews.verified')}</span>}
              </div>
              {r.title && <div className="fw-semibold">{r.title}</div>}
              {r.body && <p className="mb-1" style={{ whiteSpace: 'pre-line' }}>{r.body}</p>}
              <div className="small text-muted-clay">
                {r.name}{r.email ? ` · ${r.email}` : ''} · {formatDate(r.date, i18n.resolvedLanguage)} · {r.product?.name}
              </div>
            </div>
            <div className="acts">
              {r.status !== 'approved' && <button type="button" className="btn btn-primary btn-sm-44" onClick={() => set(r, 'approved')}><Icon name="check" size={18} />{t('admin.reviewsPage.approve')}</button>}
              <RowMenu ariaLabel={t('admin.more')} items={[
                { label: t('admin.reviewsPage.reject'), icon: 'eyeOff', hidden: r.status === 'rejected', onClick: () => set(r, 'rejected') },
                { label: t('common.delete'), icon: 'trash', danger: true, onClick: () => setDeleting(r) },
              ]} />
            </div>
          </article>
        ))}
      </div>

      {deleting && (
        <ConfirmDelete title={t('admin.reviewsPage.deleteTitle')} text={t('admin.reviewsPage.deleteLead')} onClose={() => setDeleting(null)}
          onConfirm={async () => { await api.delete(`/admin/reviews/${deleting.id}`); setDeleting(null); toast(t('common.deleted')); load() }} />
      )}
    </>
  )
}
