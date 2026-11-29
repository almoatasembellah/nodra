import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useReveal } from '../hooks/useReveal'
import { useToast } from '../components/ui/Toast'
import { useCart } from '../context/CartContext'
import { ErrorAlert } from '../components/ui/Field'
import ProductCard, { Price, RarityBadge } from '../components/catalog/ProductCard'
import { NotFound } from './Simple'
import { HeartButton, Stars } from '../components/catalog/Bits'
import ProductReviews from './ProductReviews'

export default function Product() {
  const { slug } = useParams()
  const { i18n } = useTranslation()
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    let alive = true
    setState((s) => ({ ...s, loading: true }))
    api.get(`/catalog/products/${slug}`)
      .then(({ data }) => alive && setState({ product: data.data, related: data.related }))
      .catch((e) => alive && setState({ error: e }))
    return () => { alive = false }
  }, [slug, i18n.resolvedLanguage])

  if (state.error?.status === 404) return <NotFound />
  if (state.error) return <div className="container-xxl py-5"><ErrorAlert error={state.error} /></div>
  if (!state.product) return <div className="container-xxl py-5 text-muted-clay" role="status">…</div>
  // key: a new product starts with fresh selections
  return <ProductView key={state.product.id} product={state.product} related={state.related} />
}

function ProductView({ product, related }) {
  const { t } = useTranslation()
  const toast = useToast()
  const cart = useCart()
  const scope = useRef(null)
  const sizeGroup = useRef(null)
  useReveal(scope)

  const hasColors = product.colors.length > 0
  const hasSizes = product.sizes.length > 0
  const find = (c, s) => product.variants.find((v) => (v.color_id ?? null) === (c ?? null) && (v.size_id ?? null) === (s ?? null))

  // Start on the first colour that has anything in stock
  const [color, setColor] = useState(() => {
    if (!hasColors) return null
    return (product.colors.find((c) => product.variants.some((v) => v.color_id === c.id && v.in_stock)) || product.colors[0]).id
  })
  const [size, setSize] = useState(() => (!hasSizes ? null : product.sizes.length === 1 && find(color, product.sizes[0].id)?.in_stock ? product.sizes[0].id : null))
  const [sizeError, setSizeError] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    document.title = `${product.name} | ${t('brand')}`
  }, [product.name, t])

  const variant = hasSizes ? (size ? find(color, size) : null) : find(color, null)
  const soldOut = product.rarity.sold_out
  const price = variant?.price ?? product.price

  // Photos for the chosen colour (+ photos without a colour); all photos if none are colour-tagged
  const photos = useMemo(() => {
    const tagged = product.images.filter((i) => i.color_id === color)
    return tagged.length ? product.images.filter((i) => i.color_id === color || !i.color_id) : product.images
  }, [product.images, color])
  useEffect(() => setActive(0), [color])

  const pickColor = (id) => {
    setColor(id)
    if (size && !find(id, size)?.in_stock) setSize(null)
  }

  const add = () => {
    if (soldOut) { toast(t('product.soldOut')); return }
    if (hasSizes && !size) {
      setSizeError(true)
      sizeGroup.current?.querySelector('button:not([disabled])')?.focus()
      return
    }
    if (!variant?.in_stock) { toast(t('product.unavailable')); return }
    cart.add(variant.id, 1)
    cart.openDrawer()
  }

  const pct = product.compare_at_price > price ? Math.round((1 - price / product.compare_at_price) * 100) : 0
  const colorName = product.colors.find((c) => c.id === color)?.name

  return (
    <div ref={scope}>
      <section className="container-xxl product-wrap">
        <nav className="crumbs" aria-label="breadcrumb">
          <Link to="/">{t('product.home')}</Link><span aria-hidden="true">/</span>
          <Link to="/shop">{t('shop.title')}</Link>
          {product.category && <><span aria-hidden="true">/</span><Link to={`/shop/${product.category.slug}`}>{product.category.name}</Link></>}
        </nav>

        <div className="product-grid-2">
          <Gallery photos={photos} name={product.name} active={active} setActive={setActive} rarity={product.rarity} />

          <div className="product-info" data-reveal>
            <h1 className="product-title">{product.name}</h1>
            {product.rating?.count > 0 && (
              <a href="#reviews" className="pd-rating"><Stars value={product.rating.average} size={16} /> <span>{product.rating.average} · {t('reviews.count', { count: product.rating.count })}</span></a>
            )}
            <div className="d-flex flex-wrap align-items-center gap-3 mb-4">
              <Price price={price} compare={product.compare_at_price} className="lg" />
              {pct > 0 && <span className="save-tag">{t('product.save', { pct })}</span>}
            </div>

            {hasColors && (
              <fieldset className="opt-group">
                <legend>{t('product.chooseColor', { name: colorName || '' })}</legend>
                <div className="pill-row">
                  {product.colors.map((c) => {
                    const any = product.variants.some((v) => v.color_id === c.id && v.in_stock)
                    return (
                      <button key={c.id} type="button" className={`color-swatch${color === c.id ? ' is-on' : ''}${any ? '' : ' is-out'}`}
                        aria-pressed={color === c.id} aria-label={c.name} title={c.name} onClick={() => pickColor(c.id)}>
                        <span style={{ background: c.hex }} />
                      </button>
                    )
                  })}
                </div>
              </fieldset>
            )}

            {hasSizes && (
              <fieldset className={`opt-group${sizeError ? ' has-error' : ''}`} ref={sizeGroup}>
                <legend>{t('product.chooseSize')}</legend>
                <div className="pill-row">
                  {product.sizes.map((s) => {
                    const v = find(color, s.id)
                    const ok = !!v?.in_stock
                    return (
                      <button key={s.id} type="button" className={`size-pill${size === s.id ? ' is-on' : ''}${ok ? '' : ' is-out'}`}
                        disabled={!ok} aria-pressed={size === s.id} aria-label={ok ? s.name : `${s.name} — ${t('product.unavailable')}`}
                        onClick={() => { setSize(s.id); setSizeError(false) }}>
                        {s.name}
                      </button>
                    )
                  })}
                </div>
                {sizeError && <div className="field-error" role="alert">{t('product.pickSize')}</div>}
                {variant?.left && <div className="left-hint" role="status">{t('product.sizeLeft', { count: variant.left })}</div>}
              </fieldset>
            )}
            {!hasSizes && variant?.left && <div className="left-hint mb-3" role="status">{t('home.left', { count: variant.left })}</div>}

            <div className="add-row">
              <button type="button" className="btn btn-primary btn-lg add-btn" onClick={add}>
              {soldOut ? t('product.soldOut') : t('product.addToBag')}
            </button>
              <HeartButton productId={product.id} className="big" />
            </div>

            <div className="product-acc">
              {product.description && (
                <details open>
                  <summary>{t('product.details')}</summary>
                  <div className="acc-body desc">{product.description}</div>
                </details>
              )}
              <details>
                <summary>{t('product.delivery')}</summary>
                <div className="acc-body">{t('product.deliveryText')}</div>
              </details>
            </div>
          </div>
        </div>
      </section>

      <ProductReviews slug={product.slug} />

      {related?.length > 0 && (
        <section className="section pt-0">
          <div className="container-xxl">
            <h2 className="mb-4" data-reveal>{t('product.related')}</h2>
            <div className="product-grid">{related.map((p) => <ProductCard key={p.id} product={p} />)}</div>
          </div>
        </section>
      )}
    </div>
  )
}

/** Desktop: thumbnails + big photo. Phone: swipeable strip with a counter. */
function Gallery({ photos, name, active, setActive, rarity }) {
  const { t } = useTranslation()
  const strip = useRef(null)

  const onScroll = () => {
    const el = strip.current
    if (!el) return
    const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth)
    if (i !== active) setActive(i)
  }
  const go = (i) => {
    setActive(i)
    const el = strip.current
    if (el && getComputedStyle(el).overflowX !== 'visible') {
      const dir = getComputedStyle(el).direction === 'rtl' ? -1 : 1
      el.scrollTo({ left: dir * i * el.clientWidth, behavior: 'smooth' })
    }
  }

  if (!photos.length) {
    return <div className="gallery"><div className="ph-media gallery-ph"><span className="ph-label">{t('product.noPhoto')}</span><RarityBadge rarity={rarity} /></div></div>
  }

  return (
    <div className="gallery" data-reveal>
      {photos.length > 1 && (
        <div className="thumbs" role="tablist" aria-label={name}>
          {photos.map((p, i) => (
            <button key={p.id} type="button" role="tab" aria-selected={i === active} className={i === active ? 'is-on' : ''} onClick={() => go(i)} aria-label={t('product.photo', { n: i + 1, total: photos.length })}>
              <img src={p.url} alt="" loading="lazy" decoding="async" />
            </button>
          ))}
        </div>
      )}
      <div className="stage">
        <div className="strip" ref={strip} onScroll={onScroll}>
          {photos.map((p, i) => (
            <figure key={p.id} className={`slide${i === active ? ' is-on' : ''}`} aria-hidden={i !== active}>
              <img src={p.url} alt={p.alt || name} width={p.width || undefined} height={p.height || undefined} loading={i === 0 ? 'eager' : 'lazy'} decoding="async" />
            </figure>
          ))}
        </div>
        <RarityBadge rarity={rarity} />
        {photos.length > 1 && <span className="counter" aria-hidden="true">{active + 1} / {photos.length}</span>}
      </div>
    </div>
  )
}
