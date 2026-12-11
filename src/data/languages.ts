export type LangCode =
  | 'bho'
  | 'hin'
  | 'ori'
  | 'ben'
  | 'tam'
  | 'tel'
  | 'kan'
  | 'mal'
  | 'mar'
  | 'guj'
  | 'eng'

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
  /** Native-script micro-hint on the hold-to-talk button for low-literacy users. */
  holdHint: string
  /** Native-script micro-hint shown while holding the talk button. */
  releaseHint: string
  /** Spoken 1-sentence onboarding instruction in this language. */
  welcomePrompt: string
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
    holdHint: 'दबा के बोलीं',
    releaseHint: 'छोड़ीं',
    welcomePrompt: 'पीला बटन दबा के राउर बात बोलीं, आ छोड़ीं। दोसर आदमी के भाषा में अपने आप आवाज सुनाई देई।',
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
    holdHint: 'दबाकर बोलें',
    releaseHint: 'छोड़ें',
    welcomePrompt: 'पीला बटन दबाकर अपनी बात बोलें और छोड़ दें। सामने वाले को उनकी भाषा में जवाब सुनाई देगा।',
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
    holdHint: 'ଚାପି କୁହନ୍ତୁ',
    releaseHint: 'ଛାଡ଼ନ୍ତୁ',
    welcomePrompt: 'ହଳଦିଆ ବଟନ୍ ଚାପି ଧରି ନିଜ କଥା କୁହନ୍ତୁ ଏବଂ ଛାଡ଼ନ୍ତୁ। ଅନ୍ୟ ଜଣେ ନିଜ ଭାଷାରେ ଶୁଣିପାରିବେ।',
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
    holdHint: 'চেপে বলুন',
    releaseHint: 'ছাড়ুন',
    welcomePrompt: 'হলুদ বোতাম চেপে ধরে আপনার কথা বলুন এবং ছেড়ে দিন। অন্যজন নিজের ভাষায় শুনতে পাবেন।',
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
    holdHint: 'அழுத்திப் பேசுங்க',
    releaseHint: 'விடுங்க',
    welcomePrompt: 'பச்சை பட்டனை அழுத்திப் பிடித்து பேசுங்கள், பிறகு விடுங்கள். மற்றவர் மொழியில் பதில் ஒலிக்கும்.',
  },
  tel: {
    code: 'tel',
    name: 'Telugu',
    native: 'తెలుగు',
    scriptChar: 'తె',
    locale: 'te-IN',
    recognitionLocale: 'te-IN',
    side: 'local',
    tag: 'TEL',
    holdHint: 'నొక్కి మాట్లాడండి',
    releaseHint: 'వదలండి',
    welcomePrompt: 'ఆకుపచ్చ బటన్ నొక్కి పట్టుకుని మీ విషయం చెప్పండి, తర్వాత వదలండి. ఎదుటివారి భాషలో సమాధానం వినిపిస్తుంది.',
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
    holdHint: 'ಒತ್ತಿ ಮಾತನಾಡಿ',
    releaseHint: 'ಬಿಡಿ',
    welcomePrompt: 'ಹಸಿರು ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮಾತನಾಡಿ, ನಂತರ ಬಿಡಿ. ಇನ್ನೊಬ್ಬರ ಭಾಷೆಯಲ್ಲಿ ಉತ್ತರ ಕೇಳಿಸುತ್ತದೆ.',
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
    holdHint: 'അമർത്തി പറയൂ',
    releaseHint: 'വിടൂ',
    welcomePrompt: 'പച്ച ബട്ടൺ അമർത്തിപ്പിടിച്ച് സംസാരിക്കൂ, എന്നിട്ട് വിടൂ. മറ്റെയാളുടെ ഭാഷയിൽ ഉത്തരം കേൾക്കാം.',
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
    holdHint: 'दाबून बोला',
    releaseHint: 'सोडा',
    welcomePrompt: 'हिरवे बटण दाबून धरून बोला आणि सोडा. समोरच्या व्यक्तीला त्यांच्या भाषेत आवाज ऐकू येईल.',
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
    holdHint: 'દબાવીને બોલો',
    releaseHint: 'છોડો',
    welcomePrompt: 'લીલું બટન દબાવીને તમારી વાત બોલો અને છોડી દો. સામેની વ્યક્તિને તેમની ભાષામાં સંભળાશે.',
  },
  eng: {
    code: 'eng',
    name: 'English',
    native: 'English',
    scriptChar: 'En',
    locale: 'en-IN',
    recognitionLocale: 'en-IN',
    side: 'local',
    tag: 'ENG',
    holdHint: 'Hold to speak',
    releaseHint: 'Release',
    welcomePrompt: 'Hold the button and speak naturally, then release. The other person hears it clearly in their language.',
  },
}

export const LABOUR_LANGS: LangCode[] = ['bho', 'hin', 'ori', 'ben']
export const LOCAL_LANGS: LangCode[] = ['tam', 'tel', 'kan', 'mal', 'mar', 'guj', 'eng']
export const ALL_LANGS: LangCode[] = [...LABOUR_LANGS, ...LOCAL_LANGS]

export const isLabourLang = (code: LangCode) => LANGUAGES[code].side === 'labour'
export const otherSide = (side: Side): Side => (side === 'labour' ? 'local' : 'labour')

/** Neutral, role-agnostic labels for the two conversation sides. */
export const SIDE_LABEL: Record<Side, string> = {
  labour: 'Speaker 1',
  local: 'Speaker 2',
}

/** Spoken urgently in emergency mode, in the language of the local person. */
export const EMERGENCY_PHRASES: Record<LangCode, string> = {
  bho: 'आपातकाल! एक मजदूर के तुरंत इलाज भा सुरक्षा मदद चाही!',
  hin: 'आपातकाल! एक मजदूर को तुरंत इलाज या सुरक्षा मदद चाहिए!',
  ori: 'ଆପାତକାଳ! ଜଣେ ଶ୍ରମିକଙ୍କୁ ତୁରନ୍ତ ଡାକ୍ତରୀ କିମ୍ବା ସୁରକ୍ଷା ସାହାଯ୍ୟ ଦରକାର!',
  ben: 'জরুরি অবস্থা! একজন শ্রমিকের এখনই চিকিৎসা বা নিরাপত্তা সাহায্য দরকার!',
  tam: 'அவசரம்! ஒரு தொழிலாளிக்கு உடனே மருத்துவ அல்லது பாதுகாப்பு உதவி தேவை!',
  tel: 'అత్యవసరం! ఒక కార్మికుడికి వెంటనే వైద్య లేదా భద్రతా సహాయం కావాలి!',
  kan: 'ತುರ್ತು! ಒಬ್ಬ ಕೆಲಸಗಾರನಿಗೆ ತಕ್ಷಣ ವೈದ್ಯಕೀಯ ಅಥವಾ ಸುರಕ್ಷತಾ ಸಹಾಯ ಬೇಕು!',
  mal: 'അടിയന്തരം! ഒരു തൊഴിലാളിക്ക് ഉടൻ വൈദ്യസഹായമോ സുരക്ഷാ സഹായമോ വേണം!',
  mar: 'आपत्काल! एका कामगाराला तातडीने वैद्यकीय किंवा सुरक्षा मदत हवी आहे!',
  guj: 'ઇમરજન્સી! એક મજૂરને તાત્કાલિક તબીબી કે સુરક્ષા મદદની જરૂર છે!',
  eng: 'Emergency! A worker needs immediate medical or safety help!',
}

export const EMERGENCY_PHONETIC: Record<LangCode, string> = {
  bho: 'Aapatkaal! Ek majdoor ke turant ilaaj bha suraksha madad chaahi!',
  hin: 'Aapatkaal! Ek majdoor ko turant ilaaj ya suraksha madad chahiye!',
  ori: 'Aapatkaal! Jane shramikanku turanta daaktaree kimba suraksha sahayya darakara!',
  ben: 'Joruri obostha! Ekjon sromiker ekhoni chikitsa ba nirapotta sahajjo dorkar!',
  tam: 'Avasaram! Oru thozhilaalikku udane maruthuva allathu paathukappu udhavi thevai!',
  tel: 'Atyavasaram! Oka kaarmikudiki ventane vaidya leda bhadrata sahaayam kaavaali!',
  kan: 'Turthu! Obba kelasagarige takshana vaidyakiya athava surakshata sahaaya beku!',
  mal: 'Adiyantharam! Oru thozhilaalikku udan vaidyasahaayamo suraksha sahaayamo venam!',
  mar: 'Aapatkaal! Eka kamgarala tatadine vaidyakiya kinva suraksha madat havi aahe!',
  guj: 'Emergency! Ek majoorne tatkalik tabibi ke suraksha madadni jarur chhe!',
  eng: 'Emergency! A worker needs immediate medical or safety help!',
}

export const VOICE_TEST_PHRASES: Record<LangCode, string> = {
  bho: 'नमस्ते, ई आवाज़ साफ़ सुनाई दे त? हमरा सेफ्टी हेलमेट चाहीं।',
  hin: 'नमस्ते, यह आवाज़ साफ़ सुनाई दे रही है? मुझे सेफ्टी हेलमेट चाहिए।',
  ori: 'ନମସ୍କାର, ଏହି ସ୍ୱର ସ୍ପଷ୍ଟ ଶୁଣାଯାଉଛି କି? ମୋତେ ସେଫ୍ଟି ହେଲମେଟ ଦରକାର।',
  ben: 'নমস্কার, এই আওয়াজ পরিষ্কার শোনা যাচ্ছে? আমার সেফটি হেলমেট দরকার।',
  tam: 'வணக்கம், இந்தக் குரல் தெளிவா கேக்குதா? எனக்கு சேஃப்டி ஹெல்மெட் வேணும்.',
  tel: 'నమస్కారం, ఈ వాయిస్ స్పష్టంగా వినిపిస్తుందా? నాకు సేఫ్టీ హెల్మెట్ కావాలి.',
  kan: 'ನಮಸ್ಕಾರ, ಈ ಧ್ವನಿ ಸ್ಪಷ್ಟವಾಗಿ ಕೇಳಿಸುತ್ತಿದೆಯಾ? ನಂಗೆ ಸೇಫ್ಟಿ ಹೆಲ್ಮೆಟ್ ಬೇಕು.',
  mal: 'നമസ്കാരം, ഈ ശബ്ദം വ്യക്തമായി കേൾക്കുന്നുണ്ടോ? എനിക്ക് സേഫ്റ്റി ഹെൽമെറ്റ് വേണം.',
  mar: 'नमस्कार, हा आवाज नीट ऐकू येतो का? मला सेफ्टी हेल्मेट हवा आहे.',
  guj: 'નમસ્તે, આ અવાજ સ્પષ્ટ સંભળાય છે? મને સેફ્ટી હેલ્મેટ જોઈએ.',
  eng: 'Hello, can you hear this voice clearly? I need a safety helmet.',
}

export const LANG_NAMES: Record<LangCode, string> = Object.fromEntries(
  ALL_LANGS.map((code) => [code, LANGUAGES[code].name]),
) as Record<LangCode, string>
