import { useTranslation } from 'react-i18next'
import { useWishlist } from '../../context/WishlistContext'
import { useToast } from '../ui/Toast'

/** ♥ toggle. Works for guests too (saved in the browser). */
export function HeartButton({ productId, className = '' }) {
  const { t } = useTranslation()
  const { has, toggle } = useWishlist()
  const toast = useToast()
  const on = has(productId)
  return (
    <button
      type="button"
      className={`heart-btn${on ? ' is-on' : ''} ${className}`}
      aria-pressed={on}
      aria-label={on ? t('wishlist.remove') : t('wishlist.add')}
      onClick={async (e) => { e.preventDefault(); e.stopPropagation(); const added = await toggle(productId); toast(added ? t('wishlist.added') : t('wishlist.removed')) }}
    >
      <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
        <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10Z" fill={on ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" />
      </svg>
    </button>
  )
}

/** ★★★★☆ — `value` may be fractional; stars are drawn, the number is for screen readers. */
export function Stars({ value = 0, size = 16, label }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100))
  return (
    <span className="stars" role="img" aria-label={label ?? `${value} / 5`} style={{ '--s': `${size}px` }}>
      <span className="stars-bg" aria-hidden="true">★★★★★</span>
      <span className="stars-fg" aria-hidden="true" style={{ width: `${pct}%` }}>★★★★★</span>
    </span>
  )
}

/** Tiny, safe formatting for CMS pages: # / ## headings, - lists, **bold**, paragraphs. No HTML is ever injected. */
export function RichText({ text }) {
  const blocks = String(text || '').replace(/\r/g, '').split(/\n{2,}/)
  const inline = (s, k) => s.split(/(\*\*[^*]+\*\*)/g).map((part, i) =>
    part.startsWith('**') && part.endsWith('**') ? <strong key={`${k}-${i}`}>{part.slice(2, -2)}</strong> : part)
  return (
    <div className="rich">
      {blocks.map((b, i) => {
        const lines = b.split('\n').filter((l) => l.trim() !== '')
        if (!lines.length) return null
        if (lines[0].startsWith('## ')) return <h2 key={i}>{inline(lines[0].slice(3), i)}</h2>
        if (lines[0].startsWith('# ')) return <h1 key={i}>{inline(lines[0].slice(2), i)}</h1>
        if (lines.every((l) => /^\s*[-•]\s+/.test(l))) {
          return <ul key={i}>{lines.map((l, j) => <li key={j}>{inline(l.replace(/^\s*[-•]\s+/, ''), `${i}-${j}`)}</li>)}</ul>
        }
        return <p key={i}>{lines.map((l, j) => <span key={j}>{inline(l, `${i}-${j}`)}{j < lines.length - 1 && <br />}</span>)}</p>
      })}
    </div>
  )
}
