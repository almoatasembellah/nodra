/** EGP price, Arabic or English digits by language (e.g. "١٬٨٥٠ ج.م" / "EGP 1,850"). */
export function formatPrice(value, lang = 'ar') {
  const n = new Intl.NumberFormat(lang === 'ar' ? 'ar-EG' : 'en-EG', { maximumFractionDigits: 0 }).format(value)
  return lang === 'ar' ? `${n} ج.م` : `EGP ${n}`
}

export function formatDate(iso, lang = 'ar') {
  if (!iso) return ''
  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}
