import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useReveal } from '../hooks/useReveal'
import { api } from '../lib/api'
import ProductCard, { Price, RarityBadge } from '../components/catalog/ProductCard'

// Shown in the product sections only until real products exist
const PLACEHOLDERS = [
  { id: 1, price: 1850, rarity: { limited: true } },
  { id: 2, price: 2400, rarity: { left: 3 } },
  { id: 3, price: 1250, rarity: {} },
  { id: 4, price: 3100, rarity: { left: 2 } },
]

/** The home page is a list of sections the admin orders and edits (Admin → Home page). */
export default function Home() {
  const { i18n } = useTranslation()
  const scope = useRef(null)
  const [sections, setSections] = useState(null)
  useReveal(scope, [sections ? sections.length : -1])

  useEffect(() => {
    api.get('/home').then(({ data }) => setSections(data.data)).catch(() => setSections([]))
  }, [i18n.resolvedLanguage])

  if (!sections) return <div className="home-loading" aria-busy="true" />

  return (
    <div ref={scope}>
      {sections.map((s) => {
        switch (s.type) {
          case 'hero': return <Hero key={s.type} s={s} />
          case 'featured':
          case 'new_arrivals': return <ProductsSection key={s.type} s={s} />
          case 'categories': return <Categories key={s.type} s={s} />
          case 'banner': return <Banner key={s.type} s={s} />
          case 'values': return <Values key={s.type} s={s} />
          default: return null
        }
      })}
    </div>
  )
}

function Hero({ s }) {
  return (
    <section className="hero">
      <div className="container-xxl hero-grid">
        <div>
          {s.eyebrow && <div className="eyebrow mb-3" data-reveal>{s.eyebrow}</div>}
          <h1 className="display-hero mb-4" data-reveal>{s.title}</h1>
          {s.text && <p className="lead mb-4" style={{ maxWidth: 520 }} data-reveal>{s.text}</p>}
          <div className="hero-actions" data-reveal>
            {s.cta_label && <Link to={s.cta_link || '/shop'} className="btn btn-primary btn-lg">{s.cta_label}</Link>}
            {s.cta2_label && <Link to={s.cta2_link || '/looks'} className="btn-link-clay">{s.cta2_label}</Link>}
          </div>
        </div>
        {s.image ? (
          <div className="hero-media" data-reveal><img src={s.image} alt="" fetchpriority="high" /></div>
        ) : (
          <div className="ph-media ph-hero" data-reveal><div className="arch" /></div>
        )}
      </div>
    </section>
  )
}

function ProductsSection({ s }) {
  const { t } = useTranslation()
  const products = s.products || []
  // the "new in" section is simply hidden while there are no products
  if (!products.length && s.type === 'new_arrivals') return null
  return (
    <section className="section">
      <div className="container-xxl">
        <div className="section-head">
          <div>
            <h2 className="mb-1" data-reveal>{s.title}</h2>
            {s.subtitle && <p className="text-muted-clay mb-0" data-reveal>{s.subtitle}</p>}
          </div>
          <Link to="/shop" className="btn-link-clay" data-reveal>{t('home.viewAll')}</Link>
        </div>
        <div className="product-grid">
          {products.length
            ? products.map((p, i) => <ProductCard key={p.id} product={p} eager={i < 4} />)
            : PLACEHOLDERS.map((p) => (
              <article key={p.id} className="product-card" data-reveal>
                <div className="card-media"><span className="ph-media card-ph" /><RarityBadge rarity={p.rarity} /></div>
                <div className="meta"><span className="name">{t('home.productPh')} {p.id}</span><Price price={p.price} /></div>
              </article>
            ))}
        </div>
      </div>
    </section>
  )
}

function Categories({ s }) {
  if (!s.categories?.length) return null
  return (
    <section className="section pt-0">
      <div className="container-xxl">
        <h2 className="mb-4" data-reveal>{s.title}</h2>
        <div className="cat-tiles">
          {s.categories.map((c) => (
            <Link key={c.slug} to={`/shop/${c.slug}`} className="cat-tile" data-reveal>
              {c.image ? <img src={c.image} alt="" loading="lazy" /> : <span className="ph-media" />}
              <span className="cat-name">{c.name}</span>
            </Link>
          ))}
        </div>
      </div>
    </section>
  )
}

function Banner({ s }) {
  return (
    <section className="section pt-0">
      <div className="container-xxl">
        <div className={`home-banner${s.image ? ' has-img' : ''}`} data-reveal>
          {s.image && <img src={s.image} alt="" loading="lazy" />}
          <div className="hb-body">
            <h2>{s.title}</h2>
            {s.text && <p>{s.text}</p>}
            {s.cta_label && <Link to={s.cta_link || '/shop'} className="btn btn-ink">{s.cta_label}</Link>}
          </div>
        </div>
      </div>
    </section>
  )
}

function Values({ s }) {
  return (
    <section className="pb-5">
      <div className="container-xxl">
        <div className="values">
          {s.items.map((v, i) => (
            <div key={i} data-reveal>
              <h3 className="h4 mb-2">{v.title}</h3>
              <p className="text-muted-clay mb-0">{v.text}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}
