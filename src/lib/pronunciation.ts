import type { LangCode } from '../data/languages'

const SPOKEN_RUPEE: Record<LangCode, string> = {
  bho: 'रुपये',
  hin: 'रुपये',
  mar: 'रुपये',
  ori: 'ଟଙ୍କା',
  ben: 'টাকা',
  tam: 'ரூபாய்',
  tel: 'రూపాయలు',
  kan: 'ರೂಪಾಯಿ',
  mal: 'രൂപ',
  guj: 'રૂપિયા',
  eng: 'rupees',
}

const SPOKEN_OVERTIME_HOURS: Record<LangCode, string> = {
  bho: 'घंटा ओवरटाइम',
  hin: 'घंटे ओवरटाइम',
  mar: 'तास ओव्हरटाइम',
  ori: 'ଘଣ୍ଟା ଓଭରଟାଇମ୍',
  ben: 'ঘণ্টা ওভারটাইম',
  tam: 'மணி நேரம் ஓவர்டைம்',
  tel: 'గంటల ఓవర్‌టైమ్',
  kan: 'ಗಂಟೆ ಓವರ್‌ಟೈಮ್',
  mal: 'മണിക്കൂർ ഓവർടൈം',
  guj: 'કલાક ઓવરટાઇમ',
  eng: 'hours overtime',
}

const SPOKEN_OVERTIME: Record<LangCode, string> = {
  bho: 'ओवरटाइम',
  hin: 'ओवरटाइम',
  mar: 'ओव्हरटाइम',
  ori: 'ଓଭରଟାଇମ୍',
  ben: 'ওভারটাইম',
  tam: 'ஓவர்டைம்',
  tel: 'ఓవర్‌టైమ్',
  kan: 'ಓವರ್‌ಟೈಮ್',
  mal: 'ഓവർടൈം',
  guj: 'ઓવરટાઇમ',
  eng: 'overtime',
}

/**
 * Optimal speech cadence per Indian language for clear intelligibility over phone
 * speakers in noisy job-site environments.
 */
export function recommendedSpeechRate(lang: LangCode): number {
  if (lang === 'bho') return 0.85
  if (lang === 'ori' || lang === 'tam' || lang === 'tel' || lang === 'kan' || lang === 'mal') {
    return 0.88
  }
  if (lang === 'eng') return 0.92
  return 0.9
}

/**
 * Normalize currency symbols, site abbreviations, and punctuation into natural
 * spoken Indian phrasing before handing text to device or cloud TTS.
 */
export function formatSpeechForIndianTts(rawText: string, lang: LangCode): string {
  let out = rawText.trim()
  if (!out) return ''

  // Expand ₹1,200 / Rs. 500 / INR 500 -> "1200 रुपये" / "500 rupees"
  const currencyUnit = SPOKEN_RUPEE[lang]
  out = out.replace(
    /(?:₹|rs\.?|inr)\s*(\d[\d,]*(?:\.\d+)?)/gi,
    (_match, num: string) => `${num.replace(/,/g, '')} ${currencyUnit}`,
  )

  // Expand "2h OT" or "2 hrs OT" -> localized spoken overtime phrase
  out = out.replace(
    /\b(\d+(?:\.\d+)?)\s*(?:h|hr|hrs)\s+OT\b/gi,
    (_match, hrs: string) => `${hrs} ${SPOKEN_OVERTIME_HOURS[lang]}`,
  )
  out = out.replace(/\bOT\b/g, SPOKEN_OVERTIME[lang])

  // Prevent TTS from reading short Latin acronyms as awkward words ("oopy", "peepee")
  out = out
    .replace(/\bUPI\b/g, 'U P I')
    .replace(/\bPPE\b/g, 'P P E')
    .replace(/\bBP\b/g, 'B P')
    .replace(/\bSOS\b/g, 'S O S')

  // Replace punctuation marks that cause robotic pauses or literal symbol reading
  out = out
    .replace(/\s*[•·]\s*/g, ', ')
    .replace(/\s*[—–]\s*/g, ', ')
    .replace(/([^\s\d])\s*\/\s*([^\s\d])/g, '$1, $2')
    .replace(/\s*\((\d+(?:\.\d+)?)\)/g, ', $1')
    .replace(/\s{2,}/g, ' ')
    .trim()

  return out
}
