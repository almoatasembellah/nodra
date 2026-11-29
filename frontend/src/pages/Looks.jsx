import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { api } from '../lib/api'
import { formatPrice } from '../lib/format'
import { RunwayController } from '../lib/runway'
import { useCart } from '../context/CartContext'
import { useToast } from '../components/ui/Toast'
import { ErrorAlert } from '../components/ui/Field'
import '../styles/runway.css'

/*
 * Looks page ("Runway"): every look stands on a turning ring; the front one opens in place
 * with numbered pins, and the panel on the side lists its pieces with size pickers.
 * React renders the markup once; lib/runway.js animates it.
 */

/** Ring bodies: each look appears more than once so the ring is always full. */
const ringSize = (n) => n * Math.max(1, Math.ceil(12 / n))

/**
 * Natural aspect of each look photo (pins are % of the photo, so the figure must match it).
 * The API sends it (image_ar), so the runway shows at once; only a photo without one is downloaded first.
 */
function loadAspects(looks) {
  return Promise.all(looks.map((l) => (l.image_ar > 0 ? Promise.resolve(l.image_ar) : new Promise((resolve) => {
    const img = new Image()
    const done = (ar) => { clearTimeout(timer); resolve(ar) }
    const timer = setTimeout(() => done(0.5625), 5000)
    img.onload = () => done(img.naturalWidth && img.naturalHeight ? img.naturalWidth / img.naturalHeight : 0.5625)
    img.onerror = () => done(0.5625)
    img.src = l.image
  }))))
}

/** One piece: the colour worn in the look, its variants and sizes. */
function pieceInfo(item) {
  const p = item.product
  const colorId = item.color_id && p.colors.some((c) => c.id === item.color_id)
    ? item.color_id
    : p.colors.length ? (p.colors.find((c) => p.variants.some((v) => v.color_id === c.id && v.in_stock)) || p.colors[0]).id : null
  const variants = p.variants.filter((v) => (v.color_id ?? null) === colorId)
  const sizes = p.sizes.filter((s) => variants.some((v) => v.size_id === s.id))
  const image = p.images.find((i) => i.color_id === colorId) || p.images[0]
  const firstIn = variants.find((v) => v.in_stock)
  return { p, n: item.n, pin: item.pin, variants, sizes, image, soldOut: !firstIn, price: (firstIn || variants[0])?.price ?? p.price }
}

export default function Looks() {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const [state, setState] = useState({ loading: true })

  useEffect(() => {
    let alive = true
    api.get('/looks')
      .then(async ({ data }) => {
        const looks = data.data
        const aspects = await loadAspects(looks)
        if (alive) setState({ looks: looks.map((l, i) => ({ ...l, ar: aspects[i] })) })
      })
      .catch((e) => alive && setState({ error: e }))
    return () => { alive = false }
  }, [lang])

  useEffect(() => { document.title = `${t('looks.title')} | ${t('brand')}` }, [t])

  if (state.looks?.length) return <Runway key={lang} looks={state.looks} />

  return (
    <div className="looks-page">
      <section className="looks-head container-xxl">
        <h1 className="mb-2">{t('looks.title')}</h1>
        <p className="lead mb-0">{t('looks.lead')}</p>
      </section>
      {state.error && <div className="container-xxl py-4"><ErrorAlert error={state.error} /></div>}
      {state.loading && <div className="container-xxl py-5 text-muted-clay" role="status">…</div>}
      {state.looks && (
        <section className="container-xxl looks-empty">
          <p className="lead">{t('looks.empty')}</p>
        </section>
      )}
    </div>
  )
}

/* ─────────────────────────────── the section (rendered once, driven by RunwayController) */
const Runway = memo(function Runway({ looks }) {
  const { t, i18n } = useTranslation()
  const lang = i18n.resolvedLanguage
  const cart = useCart()
  const toast = useToast()
  const root = useRef(null)
  const live = useRef({ cart, toast, t })
  useLayoutEffect(() => { live.current = { cart, toast, t } })

  const n = looks.length
  const N = ringSize(n)
  const infos = looks.map((l) => l.items.map(pieceInfo))
  const price = (v) => formatPrice(v, lang)
  const num = (v) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en').format(v)
  const num2 = (v) => new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en', { minimumIntegerDigits: 2 }).format(v)
  const lookLabel = (i) => t('looks.lookN', { n: num(i + 1), name: looks[i].name })

  useLayoutEffect(() => {
    const c = new RunwayController(root.current, {
      rtl: document.documentElement.dir === 'rtl',
      kicker: (i) => t('looks.kicker', { n: num2(i + 1) }),
      msgSoldout: t('shop.soldOut'),
      msgError: t('looks.addError'),
      msgChoose: (names) => t('looks.pickFor', { items: names.join(lang === 'ar' ? '، ' : ', ') }),
      playLabel: t('looks.play'),
      pauseLabel: t('looks.pause'),
      onAdd: (ids) => {
        const { cart: bag, toast: say, t: tr } = live.current
        ids.forEach((id) => bag.add(id, 1))
        say(ids.length > 1 ? tr('looks.addedMany', { count: ids.length }) : tr('looks.addedOne'))
      },
    })
    return () => c.destroy()
    // rendered once per language (the parent keys this component on it)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <section
      ref={root}
      className="rw rw--add-icon rw--popup rw--list has-dividers has-border"
      data-blur="true" data-style="ring" data-mstyle="classic" data-fit="true"
      data-mheight-vh="109" data-autoplay="true" data-speed="5000"
      style={{ '--rw-panel-w': '380px', '--rw-progress': (1 / n).toFixed(3) }}
    >
      <div className="rw__sticky">
        <div className="rw__grid">
          <div className="rw__left">
            <div className="rw__head">
              <div className="rw__intro">
                <h1 className="rw__title">{t('looks.rwTitle')}</h1>
                <p className="rw__sub">{t('looks.rwSub', { count: n })}</p>
              </div>
              <span className="rw__sr" aria-live="polite" aria-atomic="true" data-rw-live></span>
            </div>

            <div className="rw__stage" tabIndex={0} role="region" aria-roledescription="carousel" aria-label={t('looks.stageLabel')} data-rw-stage>
              <div className="rw__actors" data-rw-actors>
                {Array.from({ length: N }, (_, a) => {
                  const i = a % n
                  const l = looks[i]
                  return (
                    <div key={a} className="rw__model" data-rw-model data-index={i} aria-hidden="true">
                      <span className="rw__shadow"></span>
                      <div className="rw__figure" style={{ '--rw-ar': l.ar }}>
                        <div className="rw__art">
                          <img src={l.image} loading={a < n ? 'eager' : 'lazy'} fetchPriority={a < 3 ? 'high' : 'low'} decoding="async" draggable="false" data-model-image alt={l.name} />
                          <button type="button" className="rw__hit" data-rw-go={i} aria-label={lookLabel(i)} tabIndex={-1}></button>
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>

              <div className="rw__heroes" data-rw-heroes>
                {looks.map((l, i) => (
                  <div key={l.id} className={`rw__hero${i === 0 ? ' is-on' : ''}`} data-rw-hero data-index={i}
                    data-name={l.name} data-label={lookLabel(i)} data-probe={l.image} aria-hidden={i === 0 ? undefined : 'true'}>
                    <div className="rw__morph">
                      <span className="rw__shadow"></span>
                      <div className="rw__figure" style={{ '--rw-ar': l.ar }}>
                        <div className="rw__art">
                          <img src={l.image} loading="eager" fetchPriority={i === 0 ? 'high' : 'low'} decoding="async" draggable="false" data-model-image alt={l.name} />
                          <button type="button" className="rw__zoom" data-rw-zoom aria-label={t('looks.openLook', { name: l.name })} tabIndex={i === 0 ? 0 : -1}></button>
                          <div className="rw__pins">
                            {infos[i].filter((f) => f.pin && f.pin.x != null).map((f) => (
                              <button key={f.n} type="button" className="rw__pin" data-rw-pin={f.n} data-tip={f.p.name}
                                style={{ left: `${f.pin.x}%`, top: `${f.pin.y}%`, '--pi': f.n }}
                                aria-label={t('looks.pinLabel', { n: num(f.n), name: f.p.name })} tabIndex={-1}>
                                <span className="rw__pin-dot">{num(f.n)}</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              <span className="rw__sweep" aria-hidden="true"></span>
              <span className="rw__cursor" data-rw-cursor aria-hidden="true">
                <span className="rw__cursor-in">
                  <span className="rw__cursor-label rw__cursor-drag">{t('looks.drag')}</span>
                  <span className="rw__cursor-label rw__cursor-view">{t('looks.view')}</span>
                </span>
              </span>
              <span className="rw__walk" aria-hidden="true"><span className="rw__walk-line"></span></span>
            </div>

            <div className="rw__controls">
              <button type="button" className="rw__icon" data-rw-prev aria-label={t('looks.prev')}>
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M25 7H1M7 1L1 7l6 6" /></svg>
              </button>
              <div className="rw__ticks">
                {looks.map((l, i) => (
                  <button key={l.id} type="button" className="rw__tick" data-rw-tick={i} aria-current={i === 0 ? 'true' : 'false'} aria-label={lookLabel(i)}>
                    <span className="rw__tick-bar"></span>
                    <span className="rw__tick-label">{num2(i + 1)}<span className="rw__tick-name">{'  '}{l.name}</span></span>
                  </button>
                ))}
              </div>
              <button type="button" className="rw__icon rw__auto" data-rw-auto aria-pressed="false" aria-label={t('looks.play')}>
                <svg className="rw__auto-play" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l12.5-7.5z" /></svg>
                <svg className="rw__auto-pause" width="14" height="14" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6.5 4.5h3.5v15H6.5zM14 4.5h3.5v15H14z" /></svg>
              </button>
              <button type="button" className="rw__icon" data-rw-next aria-label={t('looks.next')}>
                <svg width="26" height="14" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 7h24M19 1l6 6-6 6" /></svg>
              </button>
            </div>

            <div className="rw__lb" data-rw-lb role="region" aria-label={t('looks.viewLook')} aria-hidden="true">
              <div className="rw__lb-stage" data-rw-lb-stage></div>
              <div className="rw__lb-top">
                <p className="rw__lb-cap">
                  <span className="rw__lb-kicker" data-rw-lb-kicker></span>
                  <span className="rw__lb-name" data-rw-lb-name></span>
                </p>
                <button type="button" className="rw__lb-close" data-rw-zoom-close aria-label={t('nav.close')}>
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
                </button>
              </div>
              <p className="rw__lb-hint">{t('looks.tapDot')}</p>
            </div>
          </div>

          <aside className="rw__panel has-rule">
            <div className="rw__panel-inner">
              <div className="rw__panel-head">
                <h2 className="rw__panel-title">{t('looks.inLook')}</h2>
                <span className="rw__label" data-rw-pieces>{t('looks.pieces', { count: looks[0].items.length })}</span>
              </div>
              {looks.map((l, i) => (
                <LookPanel key={l.id} look={l} index={i} infos={infos[i]} price={price} num={num} />
              ))}
            </div>
          </aside>
        </div>
      </div>
    </section>
  )
})

function LookPanel({ look, index, infos, price, num }) {
  const { t } = useTranslation()
  const piecesText = t('looks.pieces', { count: infos.length })
  const available = infos.filter((f) => !f.soldOut)
  const sum = available.reduce((s, f) => s + f.price, 0)
  const pct = Math.min(90, look.bundle_discount || 0)
  const bundleOn = pct > 0 && available.length >= 2 && available.length === infos.length
  const total = bundleOn ? Math.round(sum * (100 - pct)) / 100 : sum

  return (
    <div className={`rw__look-panel${index === 0 ? ' is-in' : ''}`} data-rw-panel={index} data-pieces={piecesText} hidden={index !== 0}>
      <div className="rw__mhead">
        <span className="rw__mhead-title">{look.name}</span>
        <span className="rw__label">{piecesText}</span>
      </div>
      <ul className="rw__items" role="list">
        {infos.map((f) => <Piece key={f.n} look={look} f={f} price={price} num={num} />)}
      </ul>
      <div className="rw__bundle has-rule">
        <p className="rw__msg" data-rw-msg role="status" aria-live="polite"></p>
        <div className="rw__bundle-row">
          <div className="rw__bundle-copy">
            <span className="rw__bundle-title">{t('looks.complete')}</span>
            <span className="rw__bundle-note">
              {bundleOn ? t('looks.bundleNote', { count: infos.length, pct: num(pct) }) : piecesText}
            </span>
          </div>
          <div className="rw__bundle-price">
            {bundleOn && <s>{price(sum)}</s>}
            <strong>{price(total)}</strong>
          </div>
        </div>
        <button type="button" className="rw__cta" data-rw-all>
          <span className="rw__cta-add">{t('looks.addAll')}</span>
          <span className="rw__cta-m">{t('looks.addAllPrice', { price: price(total) })}</span>
          <span className="rw__cta-done">{t('looks.allIn')}</span>
          <svg className="rw__cta-arrow" width="22" height="12" viewBox="0 0 26 14" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M1 7h24M19 1l6 6-6 6" /></svg>
          <svg className="rw__cta-spin" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 1-9 9" /></svg>
        </button>
      </div>
    </div>
  )
}

function Piece({ look, f, price, num }) {
  const { t } = useTranslation()
  const id = `rw-pick-${look.id}-${f.n}`
  // sizes in display order; in-stock variants first so a size-less piece picks one that exists
  const variants = [...f.variants].sort((a, b) => Number(b.in_stock) - Number(a.in_stock))
    .map((v) => ({ id: v.id, a: v.in_stock, o: f.sizes.length ? [f.sizes.find((s) => s.id === v.size_id)?.name ?? ''] : [] }))
  const sizeOk = (s) => f.variants.some((v) => v.size_id === s.id && v.in_stock)
  const firstOk = f.sizes.find(sizeOk)
  // nothing to choose → no need to open the picker before "add the whole look"
  const single = f.sizes.filter(sizeOk).length <= 1 && !f.soldOut

  return (
    <li className="rw__item" data-rw-card={f.n} style={{ '--i': f.n }} data-title={f.p.name} data-touched={single ? '1' : undefined}>
      <span className="rw__media" aria-hidden="true">
        {f.image && <img src={f.image.url} width={f.image.width || 400} height={f.image.height || 500} loading="lazy" decoding="async" alt="" />}
        <span className="rw__num">{num(f.n)}</span>
      </span>
      <div className="rw__info">
        {f.p.category && <span className="rw__type">{f.p.category.name}</span>}
        <span className="rw__name">{f.p.name}</span>
        <span className="rw__price"><span>{price(f.price)}</span></span>
      </div>
      <button type="button" className="rw__add" data-rw-add aria-expanded="false" aria-controls={id}
        aria-label={t('looks.addTo', { name: f.p.name })} data-added-label={t('looks.addedTo', { name: f.p.name })}>
        <svg className="rw__add-plus" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" aria-hidden="true"><path d="M12 4v16M4 12h16" /></svg>
        <svg className="rw__add-check" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 12.5l5 5L19.5 7" /></svg>
        <svg className="rw__add-spin" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M12 3a9 9 0 1 1-9 9" /></svg>
      </button>
      <div className="rw__picker" id={id} data-rw-picker hidden>
        <script type="application/json" data-rw-variants dangerouslySetInnerHTML={{ __html: JSON.stringify(variants) }} />
        <div className="rw__picker-head">
          {f.image && <img src={f.image.url} width="160" height="200" loading="lazy" decoding="async" alt="" />}
          <div className="rw__picker-meta">
            <span className="rw__picker-title">{f.p.name}</span>
            <span className="rw__picker-price">{price(f.price)}</span>
          </div>
          <button type="button" className="rw__picker-close" data-rw-pick-close aria-label={t('nav.close')}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden="true"><path d="M5 5l14 14M19 5L5 19" /></svg>
          </button>
        </div>
        {f.sizes.length > 0 && (
          <fieldset className="rw__opt">
            <legend className="rw__opt-name">{t('looks.size')}</legend>
            <div className="rw__opt-vals">
              {f.sizes.map((s) => (
                <label key={s.id} className="rw__pill">
                  <input type="radio" name={`${id}-size`} value={s.name} data-rw-option="0" defaultChecked={s === (firstOk || f.sizes[0])} />
                  <span className="rw__pill-label">{s.name}</span>
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <button type="button" className="rw__confirm" data-rw-confirm>
          <span data-rw-confirm-label data-add={t('looks.addToBag')}>{t('looks.addToBag')}</span>
          <span className="rw__sr"> — {f.p.name}</span>
        </button>
      </div>
    </li>
  )
}
