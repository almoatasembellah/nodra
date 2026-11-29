import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { RichText } from '../components/catalog/Bits'
import { NotFound } from './Simple'

export default function ContentPage() {
  const { slug } = useParams()
  const { t, i18n } = useTranslation()
  const [page, setPage] = useState(null)
  const [missing, setMissing] = useState(false)

  useEffect(() => {
    setPage(null); setMissing(false)
    api.get(`/pages/${slug}`).then(({ data }) => {
      setPage(data.data)
      document.title = `${data.data.title} | ${t('brand')}`
    }).catch(() => setMissing(true))
  }, [slug, i18n.resolvedLanguage, t])

  if (missing) return <NotFound />
  if (!page) return <div className="container-xxl py-5 text-muted-clay" role="status">…</div>

  // a body that starts with its own "# title" doesn't need the page title twice
  const ownTitle = page.body?.trimStart().startsWith('# ')
  return (
    <article className="container-xxl content-page">
      <nav className="crumbs" aria-label="breadcrumb"><Link to="/">{t('product.home')}</Link><span aria-hidden="true">/</span><span>{page.title}</span></nav>
      {!ownTitle && <h1>{page.title}</h1>}
      <RichText text={page.body} />
    </article>
  )
}
