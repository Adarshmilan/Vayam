export const languages = {
  en: ['English', 'English', 'अंग्रेजी ইংরেজি'],
  hi: ['हिन्दी', 'Hindi', 'हिंदी হিন্দি'],
  bn: ['বাংলা', 'Bengali', 'bangla bangali বাঙালি बंगाली बांग्ला'],
  bho: ['भोजपुरी', 'Bhojpuri', 'bojpuri ভোজপুরি'],
  mr: ['मराठी', 'Marathi', 'मराठी भाषा'],
  ta: ['தமிழ்', 'Tamil', 'tamizh தமிழ்'],
  te: ['తెలుగు', 'Telugu', 'telgu తెలుగు'],
  gu: ['ગુજરાતી', 'Gujarati', 'gujrati gujarati गुजराती'],
  kn: ['ಕನ್ನಡ', 'Kannada', 'kannad ಕನ್ನಡ कन्नड़'],
  ml: ['മലയാളം', 'Malayalam', 'malayali malayalam मलयालम'],
  or: ['ଓଡ଼ିଆ', 'Odia', 'oriya od ଓଡିଆ ଓଡ଼ିଆ उड़िया'],
  pa: ['ਪੰਜਾਬੀ', 'Punjabi', 'panjabi ਪੰਜਾਬੀ पंजाबी'],
} as const
export type Language = keyof typeof languages
export const languageCodes = Object.keys(languages) as Language[]
export const locale = (language: Language) => language + '-IN'
// Bhojpuri has its own text, but uses the closest available speech engine.
export const speechLanguage = (language: Language) => (language === 'bho' ? 'hi' : language)
export const speechLocale = (language: Language) => locale(speechLanguage(language))
