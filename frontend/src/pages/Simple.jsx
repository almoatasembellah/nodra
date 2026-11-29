import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'

/** Placeholder for pages that arrive in later phases (shop, wishlist, cart, CMS pages, looks). */
export function ComingSoon({ titleKey, textKey }) {
  const { t } = useTranslation()
  return (
    <section className="section">
      <div className="container-xxl" style={{ maxWidth: 760 }}>
        <div className="eyebrow mb-3">{t('common.soon')}</div>
        <h1 className="mb-3">{t(titleKey)}</h1>
        {textKey && <p className="lead">{t(textKey)}</p>}
        <Link to="/" className="btn btn-outline-ink mt-3">{t('errors.backHome')}</Link>
      </div>
    </section>
  )
}

export function NotFound() {
  const { t } = useTranslation()
  return (
    <section className="section">
      <div className="container-xxl text-center" style={{ maxWidth: 640 }}>
        <div className="font-serif" style={{ fontSize: '6rem', color: '#B5654A', lineHeight: 1 }}>404</div>
        <h1 className="mt-3">{t('errors.notFoundTitle')}</h1>
        <p className="lead">{t('errors.notFoundLead')}</p>
        <Link to="/" className="btn btn-primary mt-2">{t('errors.backHome')}</Link>
      </div>
    </section>
  )
}
