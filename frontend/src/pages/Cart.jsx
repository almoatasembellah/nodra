import { Link } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useCart } from '../context/CartContext'
import { CartLine, CouponBox, FreeShippingBar, Totals } from '../components/cart/CartParts'
import { ErrorAlert } from '../components/ui/Field'
import Icon from '../components/ui/Icon'

export default function Cart() {
  const { t } = useTranslation()
  const { items, quote, error, loading, acceptQuote } = useCart()

  return (
    <section className="container-xxl cart-page">
      <h1 className="mb-4">{t('cart.title')}</h1>
      {!items.length ? (
        <div className="empty-state py-5">
          <Icon name="bag" size={44} />
          <p className="my-3">{t('cart.empty')}</p>
          <Link to="/" className="btn btn-primary">{t('cart.startShopping')}</Link>
        </div>
      ) : (
        <div className="cart-grid">
          <div className="min-w-0">
            <ErrorAlert error={error} />
            {quote?.has_issues && (
              <div className="alert-clay mb-3 d-flex flex-wrap gap-3 align-items-center justify-content-between" role="alert">
                <span>{t('cart.changedNote')}</span>
                <button type="button" className="btn btn-outline-ink" onClick={() => acceptQuote(quote)}>{t('cart.update')}</button>
              </div>
            )}
            {!quote && loading && <p className="text-muted-clay">{t('common.loading')}</p>}
            <ul className="cart-lines big">{quote?.lines.map((l) => <CartLine key={l.variant_id} line={l} />)}</ul>
            <Link to="/" className="btn-link-clay mt-3 d-inline-flex">{t('cart.continue')}</Link>
          </div>
          <aside className="summary-box">
            <h2 className="h4 mb-3">{t('cart.summary')}</h2>
            <FreeShippingBar quote={quote} />
            <CouponBox />
            <Totals quote={quote} />
            <Link to="/checkout" className={`btn btn-primary btn-lg w-100 mt-3${quote?.count ? '' : ' disabled'}`} aria-disabled={!quote?.count}>{t('cart.checkout')}</Link>
            <p className="small text-muted-clay mt-3 mb-0">{t('cart.codNote')}</p>
          </aside>
        </div>
      )}
    </section>
  )
}
