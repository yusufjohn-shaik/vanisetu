export type LangCode =
  | 'bho'
  | 'hin'
  | 'ori'
  | 'ben'
  | 'tam'
  | 'kan'
  | 'mal'
  | 'mar'
  | 'guj'

export type Side = 'labour' | 'local'

export interface Language {
  code: LangCode
  name: string
  native: string
  scriptChar: string
  /** BCP-47 locale used for speech synthesis. Bhojpuri is voiced with Hindi. */
  locale: string
  /** Locale handed to SpeechRecognition. */
  recognitionLocale: string
  side: Side
  /** Short, worker-friendly label used on tags. */
  tag: string
  speechNote?: string
}

export const LANGUAGES: Record<LangCode, Language> = {
  bho: {
    code: 'bho',
    name: 'Bhojpuri',
    native: 'भोजपुरी',
    scriptChar: 'भो',
    locale: 'hi-IN',
    recognitionLocale: 'hi-IN',
    side: 'labour',
    tag: 'BHO',
    speechNote: 'Hindi voice',
  },
  hin: {
    code: 'hin',
    name: 'Hindi',
    native: 'हिन्दी',
    scriptChar: 'हि',
    locale: 'hi-IN',
    recognitionLocale: 'hi-IN',
    side: 'labour',
    tag: 'HIN',
  },
  ori: {
    code: 'ori',
    name: 'Odia',
    native: 'ଓଡ଼ିଆ',
    scriptChar: 'ଓ',
    locale: 'or-IN',
    recognitionLocale: 'or-IN',
    side: 'labour',
    tag: 'ODI',
  },
  ben: {
    code: 'ben',
    name: 'Bengali',
    native: 'বাংলা',
    scriptChar: 'ব',
    locale: 'bn-IN',
    recognitionLocale: 'bn-IN',
    side: 'labour',
    tag: 'BEN',
  },
  tam: {
    code: 'tam',
    name: 'Tamil',
    native: 'தமிழ்',
    scriptChar: 'த',
    locale: 'ta-IN',
    recognitionLocale: 'ta-IN',
    side: 'local',
    tag: 'TAM',
  },
  kan: {
    code: 'kan',
    name: 'Kannada',
    native: 'ಕನ್ನಡ',
    scriptChar: 'ಕ',
    locale: 'kn-IN',
    recognitionLocale: 'kn-IN',
    side: 'local',
    tag: 'KAN',
  },
  mal: {
    code: 'mal',
    name: 'Malayalam',
    native: 'മലയാളം',
    scriptChar: 'മ',
    locale: 'ml-IN',
    recognitionLocale: 'ml-IN',
    side: 'local',
    tag: 'MAL',
  },
  mar: {
    code: 'mar',
    name: 'Marathi',
    native: 'मराठी',
    scriptChar: 'म',
    locale: 'mr-IN',
    recognitionLocale: 'mr-IN',
    side: 'local',
    tag: 'MAR',
  },
  guj: {
    code: 'guj',
    name: 'Gujarati',
    native: 'ગુજરાતી',
    scriptChar: 'ગ',
    locale: 'gu-IN',
    recognitionLocale: 'gu-IN',
    side: 'local',
    tag: 'GUJ',
  },
}

export const LABOUR_LANGS: LangCode[] = ['bho', 'hin', 'ori', 'ben']
export const LOCAL_LANGS: LangCode[] = ['tam', 'kan', 'mal', 'mar', 'guj']
export const ALL_LANGS: LangCode[] = [...LABOUR_LANGS, ...LOCAL_LANGS]

export const isLabourLang = (code: LangCode) => LANGUAGES[code].side === 'labour'
export const otherSide = (side: Side): Side => (side === 'labour' ? 'local' : 'labour')

/** Spoken urgently in emergency mode, in the language of the local person. */
export const EMERGENCY_PHRASES: Record<LangCode, string> = {
  bho: 'आपातकाल! एक मजदूर के तुरंत इलाज भा सुरक्षा मदद चाही!',
  hin: 'आपातकाल! एक मजदूर को तुरंत इलाज या सुरक्षा मदद चाहिए!',
  ori: 'ଆପାତକାଳ! ଜଣେ ଶ୍ରମିକଙ୍କୁ ତୁରନ୍ତ ଡାକ୍ତରୀ କିମ୍ବା ସୁରକ୍ଷା ସାହାଯ୍ୟ ଦରକାର!',
  ben: 'জরুরি অবস্থা! একজন শ্রমিকের এখনই চিকিৎসা বা নিরাপত্তা সাহায্য দরকার!',
  tam: 'அவசரம்! ஒரு தொழிலாளிக்கு உடனே மருத்துவ அல்லது பாதுகாப்பு உதவி தேவை!',
  kan: 'ತುರ್ತು! ಒಬ್ಬ ಕೆಲಸಗಾರನಿಗೆ ತಕ್ಷಣ ವೈದ್ಯಕೀಯ ಅಥವಾ ಸುರಕ್ಷತಾ ಸಹಾಯ ಬೇಕು!',
  mal: 'അടിയന്തരം! ഒരു തൊഴിലാളിക്ക് ഉടൻ വൈദ്യസഹായമോ സുരക്ഷാ സഹായമോ വേണം!',
  mar: 'आपत्काल! एका कामगाराला तातडीने वैद्यकीय किंवा सुरक्षा मदत हवी आहे!',
  guj: 'ઇમરજન્સી! એક મજૂરને તાત્કાલિક તબીબી કે સુરક્ષા મદદની જરૂર છે!',
}

export const EMERGENCY_PHONETIC: Record<LangCode, string> = {
  bho: 'Aapatkaal! Ek majdoor ke turant ilaaj bha suraksha madad chaahi!',
  hin: 'Aapatkaal! Ek majdoor ko turant ilaaj ya suraksha madad chahiye!',
  ori: 'Aapatkaal! Jane shramikanku turanta daaktaree kimba suraksha sahayya darakara!',
  ben: 'Joruri obostha! Ekjon sromiker ekhoni chikitsa ba nirapotta sahajjo dorkar!',
  tam: 'Avasaram! Oru thozhilaalikku udane maruthuva allathu paathukappu udhavi thevai!',
  kan: 'Turthu! Obba kelasagarige takshana vaidyakiya athava surakshata sahaaya beku!',
  mal: 'Adiyantharam! Oru thozhilaalikku udan vaidyasahaayamo suraksha sahaayamo venam!',
  mar: 'Aapatkaal! Eka kamgarala tatadine vaidyakiya kinva suraksha madat havi aahe!',
  guj: 'Emergency! Ek majoorne tatkalik tabibi ke suraksha madadni jarur chhe!',
}

export const VOICE_TEST_PHRASES: Record<LangCode, string> = {
  bho: 'नमस्ते, ई आवाज़ साफ़ सुनाई दे त? हमरा सेफ्टी हेलमेट चाहीं।',
  hin: 'नमस्ते, यह आवाज़ साफ़ सुनाई दे रही है? मुझे सेफ्टी हेलमेट चाहिए।',
  ori: 'ନମସ୍କାର, ଏହି ସ୍ୱର ସ୍ପଷ୍ଟ ଶୁଣାଯାଉଛି କି? ମୋତେ ସେଫ୍ଟି ହେଲମେଟ ଦରକାର।',
  ben: 'নমস্কার, এই আওয়াজ পরিষ্কার শোনা যাচ্ছে? আমার সেফটি হেলমেট দরকার।',
  tam: 'வணக்கம், இந்தக் குரல் தெளிவா கேக்குதா? எனக்கு சேஃப்டி ஹெல்மெட் வேணும்.',
  kan: 'ನಮಸ್ಕಾರ, ಈ ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸುತ್ತಿದೆಯಾ? ನಂಗೆ ಸೇಫ್ಟಿ ಹೆಲ್ಮೆಟ್ ಬೇಕು.',
  mal: 'നമസ്കാരം, ഈ ശബ്ദം വ്യക്തമായി കേൾക്കുന്നുണ്ടോ? എനിക്ക് സേഫ്റ്റി ഹെൽമെറ്റ് വേണം.',
  mar: 'नमस्कार, हा आवाज नीट ऐकू येतो का? मला सेफ्टी हेल्मेट हवा आहे.',
  guj: 'નમસ્તે, આ અવાજ સ્પષ્ટ સંભળાય છે? મને સેફ્ટી હેલ્મેટ જોઈએ.',
}

export const LANG_NAMES: Record<LangCode, string> = Object.fromEntries(
  ALL_LANGS.map((code) => [code, LANGUAGES[code].name]),
) as Record<LangCode, string>
