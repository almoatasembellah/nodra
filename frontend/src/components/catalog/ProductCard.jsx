import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { formatPrice } from '../../lib/format'
import { HeartButton, Stars } from './Bits'

/** "قطعة نادرة" / "باقي X قطع" / "خلصت", from the API's rarity object. */
export function RarityBadge({ rarity, className = '' }) {
  const { t } = useTranslation()
  if (!rarity) return null
  if (rarity.sold_out) return <span className={`badge-rarity is-out ${className}`}>{t('shop.soldOut')}</span>
  const parts = []
  if (rarity.limited) parts.push(t('home.rare'))
  if (rarity.left) parts.push(t('home.left', { count: rarity.left }))
  if (!parts.length) return null
  return <span className={`badge-rarity${rarity.left ? ' is-low' : ''} ${className}`}>{parts.join(' · ')}</span>
}

export function Price({ price, compare, className = '' }) {
  const { i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  return (
    <span className={`price-tag ${className}`}>
      <span className="now">{formatPrice(price, lang)}</span>
      {compare > price && <s className="was">{formatPrice(compare, lang)}</s>}
    </span>
  )
}

export default function ProductCard({ product, eager = false }) {
  const { t } = useTranslation()
  const [main, alt] = product.images || []
  return (
    <article className="product-card" data-reveal>
      <Link to={`/product/${product.slug}`} className="card-media" aria-label={product.name}>
        {main ? (
          <>
            <img
              src={main.url}
              alt={product.name}
              width={main.width || undefined}
              height={main.height || undefined}
              loading={eager ? 'eager' : 'lazy'}
              decoding="async"
              className="img-main"
            />
            {alt && <img src={alt.url} alt="" aria-hidden="true" loading="lazy" decoding="async" className="img-alt" />}
          </>
        ) : (
          <span className="ph-media card-ph"><span className="ph-label">{t('product.noPhoto')}</span></span>
        )}
        <RarityBadge rarity={product.rarity} />
      </Link>
      {/* a sibling of the image link (a button can't sit inside a link) */}
      <HeartButton productId={product.id} className="on-card" />
      <div className="meta">
        <Link to={`/product/${product.slug}`} className="name">{product.name}</Link>
        <Price price={product.price} compare={product.compare_at_price} />
      </div>
      {product.rating?.count > 0 && (
        <div className="card-rating"><Stars value={product.rating.average} size={13} /> <span>({product.rating.count})</span></div>
      )}
      {product.colors?.length > 1 && (
        <div className="swatches" aria-hidden="true">
          {product.colors.slice(0, 5).map((c) => <span key={c.id} className="swatch-dot" style={{ background: c.hex }} title={c.name} />)}
          {product.colors.length > 5 && <span className="swatch-more">+{product.colors.length - 5}</span>}
        </div>
      )}
    </article>
  )
}
