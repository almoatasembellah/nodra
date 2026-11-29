import i18n from 'i18next'
import LanguageDetector from 'i18next-browser-languagedetector'
import { initReactI18next } from 'react-i18next'
import ar from './locales/ar.json'
import en from './locales/en.json'

export const LANGS = ['ar', 'en']
const STORAGE_KEY = 'nodra.lang'

/** Keep <html lang/dir> in sync: postcss-rtlcss flips the CSS from [dir]. */
function applyDocumentLang(lng) {
  const lang = LANGS.includes(lng) ? lng : 'ar'
  document.documentElement.lang = lang
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr'
  // the server injects the first <title>; keep it in the chosen language afterwards
  if (i18n.isInitialized) document.title = i18n.t('meta.title')
}

i18n
  .use(LanguageDetector)
  .use(initReactI18next)
  .init({
    resources: { ar: { translation: ar }, en: { translation: en } },
    supportedLngs: LANGS,
    fallbackLng: 'ar',
    nonExplicitSupportedLngs: true,
    load: 'languageOnly',
    interpolation: { escapeValue: false },
    detection: {
      // ?lang=en (also used by SEO hreflang links) → saved choice → default Arabic
      order: ['querystring', 'localStorage'],
      lookupQuerystring: 'lang',
      lookupLocalStorage: STORAGE_KEY,
      caches: ['localStorage'],
    },
    returnNull: false,
  })

applyDocumentLang(i18n.resolvedLanguage)
i18n.on('languageChanged', applyDocumentLang)

export default i18n
