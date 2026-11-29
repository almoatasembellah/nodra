import { useCallback, useEffect, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { formatDate } from '../lib/format'
import { useAuth } from '../context/AuthContext'
import { Stars } from '../components/catalog/Bits'
import { ErrorAlert } from '../components/ui/Field'

export default function ProductReviews({ slug }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const { user } = useAuth()
  const loc = useLocation()
  const [res, setRes] = useState(null)
  const [more, setMore] = useState([])
  const [page, setPage] = useState(1)
  const [writing, setWriting] = useState(false)

  const load = useCallback(() => {
    api.get(`/catalog/products/${slug}/reviews`).then(({ data }) => { setRes(data); setMore([]); setPage(1) }).catch(() => {})
  }, [slug])
  useEffect(() => { load() }, [load, user?.id, lang])

  const loadMore = async () => {
    const { data } = await api.get(`/catalog/products/${slug}/reviews`, { params: { page: page + 1 } })
    setMore((m) => [...m, ...data.data]); setPage(page + 1)
  }

  if (!res) return null
  const m = res.meta
  const list = [...res.data, ...more]

  return (
    <section className="reviews container-xxl" id="reviews" aria-labelledby="reviews-title">
      <div className="rv-grid">
        <div className="rv-summary">
          <h2 id="reviews-title" className="h3 mb-3">{t('reviews.title')}</h2>
          {m.count > 0 ? (
            <>
              <div className="d-flex align-items-center gap-3 mb-3">
                <span className="rv-avg">{m.average}</span>
                <div><Stars value={m.average} size={20} /><div className="small text-muted-clay">{t('reviews.count', { count: m.count })}</div></div>
              </div>
              <ul className="rv-dist" aria-label={t('reviews.distribution')}>
                {[5, 4, 3, 2, 1].map((r) => (
                  <li key={r}><span>{r} ★</span><span className="bar"><span style={{ width: `${m.count ? (m.distribution[r] / m.count) * 100 : 0}%` }} /></span><span className="n">{m.distribution[r]}</span></li>
                ))}
              </ul>
            </>
          ) : <p className="text-muted-clay">{t('reviews.none')}</p>}

          {m.mine && (
            <div className="rv-mine">
              <div className="small fw-semibold mb-1">{t('reviews.yours')} — {t(`reviews.status.${m.mine.status}`)}</div>
              <Stars value={m.mine.rating} size={14} />
            </div>
          )}
          {user
            ? <button type="button" className="btn btn-outline-ink w-100 mt-3" onClick={() => setWriting((w) => !w)}>{m.mine ? t('reviews.edit') : t('reviews.write')}</button>
            : <p className="small mt-3 mb-0"><Link to={`/login?next=${encodeURIComponent(loc.pathname + '#reviews')}`}>{t('reviews.signIn')}</Link></p>}
        </div>

        <div className="min-w-0">
          {writing && <ReviewForm slug={slug} mine={m.mine} onDone={() => { setWriting(false); load() }} />}
          <div className="rv-list">
            {list.map((r) => (
              <article key={r.id} className="rv-item">
                <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                  <Stars value={r.rating} size={14} />
                  {r.title && <b className="min-w-0">{r.title}</b>}
                </div>
                {r.body && <p className="mb-2" style={{ whiteSpace: 'pre-line' }}>{r.body}</p>}
                <div className="small text-muted-clay">
                  {r.name} · {formatDate(r.date, lang).split('،')[0]}
                  {r.verified && <span className="rv-verified">✓ {t('reviews.verified')}</span>}
                </div>
              </article>
            ))}
          </div>
          {m.last_page > page && <button type="button" className="btn btn-outline-ink mt-3" onClick={loadMore}>{t('shop.loadMore')}</button>}
        </div>
      </div>
    </section>
  )
}

function ReviewForm({ slug, mine, onDone }) {
  const { t } = useTranslation()
  const [rating, setRating] = useState(mine?.rating || 0)
  const [title, setTitle] = useState(mine?.title || '')
  const [body, setBody] = useState(mine?.body || '')
  const [error, setError] = useState(null)
  const [busy, setBusy] = useState(false)
  const [done, setDone] = useState(null)

  const submit = async (e) => {
    e.preventDefault()
    if (!rating) { setError({ message: t('reviews.pickRating') }); return }
    setBusy(true); setError(null)
    try {
      const { data } = await api.post(`/catalog/products/${slug}/reviews`, { rating, title: title || null, body: body || null })
      setDone(data.message)
      setTimeout(onDone, 1800)
    } catch (err) { setError(err) } finally { setBusy(false) }
  }

  if (done) return <div className="alert-ok mb-3" role="status">{done}</div>
  return (
    <form className="tile mb-3" onSubmit={submit} noValidate>
      <ErrorAlert error={error} />
      <fieldset className="mb-3">
        <legend className="form-label">{t('reviews.yourRating')}</legend>
        <div className="star-pick" role="radiogroup">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} type="button" role="radio" aria-checked={rating === n} aria-label={t('reviews.stars', { count: n })}
              className={n <= rating ? 'is-on' : ''} onClick={() => setRating(n)}>★</button>
          ))}
        </div>
      </fieldset>
      <div className="mb-3">
        <label className="form-label" htmlFor="rv-title">{t('reviews.titleLabel')} <span className="text-muted-clay fw-normal">({t('common.optional')})</span></label>
        <input id="rv-title" className="form-control" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
      </div>
      <div className="mb-3">
        <label className="form-label" htmlFor="rv-body">{t('reviews.bodyLabel')} <span className="text-muted-clay fw-normal">({t('common.optional')})</span></label>
        <textarea id="rv-body" className="form-control" rows={4} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t('reviews.bodyPh')} />
      </div>
      <button type="submit" className="btn btn-primary" disabled={busy}>{busy ? t('common.saving') : t('reviews.send')}</button>
      <p className="small text-muted-clay mt-2 mb-0">{t('reviews.moderationNote')}</p>
    </form>
  )
}
