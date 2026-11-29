import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { useAuth } from '../context/AuthContext'
import { useWishlist } from '../context/WishlistContext'
import { useReveal } from '../hooks/useReveal'
import ProductCard from '../components/catalog/ProductCard'
import Icon from '../components/ui/Icon'

export default function Wishlist() {
  const { t, i18n } = useTranslation()
  const { user } = useAuth()
  const { ids } = useWishlist()
  const [items, setItems] = useState(null)
  const scope = useRef(null)
  useReveal(scope, [items?.length ?? -1])
  const key = ids.slice().sort().join(',')

  // The ids in the wishlist context are the truth (guest list, or the account list once the
  // sign-in merge finishes), so the cards always load from them — no race with the merge.
  useEffect(() => {
    if (!ids.length) { setItems([]); return }
    api.get('/catalog/products', { params: { ids } }).then(({ data }) => setItems(data.data)).catch(() => setItems([]))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, i18n.resolvedLanguage])

  // removing a heart on this page hides the card right away
  const shown = (items || []).filter((p) => ids.includes(p.id))

  return (
    <section className="container-xxl section" ref={scope}>
      <h1 className="mb-2">{t('nav.wishlist')}</h1>
      <p className="lead mb-4">{user ? t('wishlist.leadUser') : t('wishlist.leadGuest')}</p>
      {items !== null && shown.length === 0 && (
        <div className="empty-state py-5">
          <Icon name="heart" size={44} />
          <p className="my-3">{t('wishlist.empty')}</p>
          <Link to="/shop" className="btn btn-primary">{t('cart.startShopping')}</Link>
        </div>
      )}
      <div className="product-grid">{shown.map((p) => <ProductCard key={p.id} product={p} />)}</div>
      {!user && shown.length > 0 && <p className="small text-muted-clay mt-4"><Link to="/login?next=/wishlist">{t('nav.signIn')}</Link> {t('wishlist.saveHint')}</p>}
    </section>
  )
}
