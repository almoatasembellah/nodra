import { useTranslation } from 'react-i18next'

export default function LanguageSwitch({ className = 'lang-switch' }) {
  const { t, i18n } = useTranslation()
  const next = i18n.resolvedLanguage === 'ar' ? 'en' : 'ar'
  return (
    <button type="button" className={className} onClick={() => i18n.changeLanguage(next)} aria-label={t('lang.label')} lang={next}>
      {t('lang.switch')}
    </button>
  )
}
