import { LANGUAGES, type LangCode } from './languages'

export type TourActiveStep = 1 | 2 | 3 | 4

export const TOUR_STEP_ORDER: readonly TourActiveStep[] = [1, 2, 3, 4]

export interface TourUiCopy {
  skip: string
  tapAnywhere: string
  replayTour: string
  replayAudio: string
  stepOf: (step: TourActiveStep) => string
  hindiFallbackNote: (lang: LangCode) => string
  voiceReadyNote: (lang: LangCode) => string
}

/**
 * 44 spoken walk-through lines (11 languages × 4 steps).
 * Each line is a short, natural spoken instruction matching the highlighted control:
 *  1. Worker (orange/amber) hold-to-talk button
 *  2. Local (teal/green) hold-to-talk button
 *  3. Translation card / large-text billboard stage
 *  4. Picture Guides grid
 */
export const TOUR_LINES: Record<LangCode, Record<TourActiveStep, string>> = {
  eng: {
    1: 'Hold the orange button and speak. Release when done.',
    2: 'The green button is the other person’s turn.',
    3: 'Large words appear here.',
    4: 'Small pictures below. Tap to see the guides.',
  },
  hin: {
    1: 'नारंगी बटन दबाकर बोलें। बात पूरी होने पर छोड़ दें।',
    2: 'हरा बटन सामने वाले की बारी के लिए है।',
    3: 'बड़े अक्षर यहाँ दिखाई देते हैं।',
    4: 'नीचे छोटे चित्र हैं। गाइड देखने के लिए दबाएं।',
  },
  bho: {
    1: 'नारंगी बटन दबा के बोलीं। बात पूरा भइला पर छोड़ दीं।',
    2: 'हरियर बटन दोसर आदमी के बारी खातिर बा।',
    3: 'बड़का अक्षर इहाँ लउकेला।',
    4: 'नीचे छोट तस्वीर बा। गाइड देखे खातिर दबाईं।',
  },
  ori: {
    1: 'କମଳା ରଙ୍ଗର ବଟନ୍ ଚାପି ଧରି କୁହନ୍ତୁ। କଥା ସରିଲେ ଛାଡ଼ି ଦିଅନ୍ତୁ।',
    2: 'ସବୁଜ ବଟନ୍ ଅନ୍ୟ ଲୋକଙ୍କ ପାଳି ପାଇଁ ଅଟେ।',
    3: 'ବଡ଼ ଅକ୍ଷର ଏଠାରେ ଦେଖାଯାଏ।',
    4: 'ତଳେ ଛୋଟ ଛବି ଅଛି। ଗାଇଡ୍ ଦେଖିବାକୁ ଟ୍ୟାପ୍ করুন।',
  },
  ben: {
    1: 'কমলা বোতাম চেপে ধরে বলুন। বলা শেষ হলে ছেড়ে দিন।',
    2: 'সবুজ বোতামটি অন্যজনের বলার পালা।',
    3: 'বড় লেখা এখানে দেখা যায়।',
    4: 'নিচে ছোট ছবি আছে। গাইড দেখতে ট্যাপ করুন।',
  },
  tam: {
    1: 'ஆரஞ்சு பொத்தானை அழுத்திப் பிடித்து பேசுங்கள். முடிந்ததும் விடுங்கள்.',
    2: 'பச்சை பொத்தான் மற்றவர் பேசுவதற்கான முறை.',
    3: 'பெரிய எழுத்துகள் இங்கே தெரியும்.',
    4: 'கீழே சிறிய படங்கள் உள்ளன. வழிகாட்டியைப் பார்க்க தட்டவும்.',
  },
  tel: {
    1: 'నారింజ రంగు బటన్ నొక్కి పట్టుకుని మాట్లాడండి. పూర్తయ్యాక వదిలేయండి.',
    2: 'ఆకుపచ్చ బటన్ ఎదుటివారి వంతు కోసం.',
    3: 'పెద్ద అక్షరాలు ఇక్కడ కనిపిస్తాయి.',
    4: 'కింద చిన్న బొమ్మలు ఉన్నాయి. గైడ్స్ చూడటానికి నొక్కండి.',
  },
  kan: {
    1: 'ಕಿತ್ತಳೆ ಬಣ್ಣದ ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮಾತನಾಡಿ. ಮುಗಿದ ಮೇಲೆ ಬಿಡಿ.',
    2: 'ಹಸಿರು ಬಟನ್ ಇನ್ನೊಬ್ಬರ ಸರದಿಗೆ ಇದೆ.',
    3: 'ದೊಡ್ಡ ಅಕ್ಷರಗಳು ಇಲ್ಲಿ ಕಾಣಿಸುತ್ತವೆ.',
    4: 'ಕೆಳಗೆ ಚಿಕ್ಕ ಚಿತ್ರಗಳಿವೆ. ಮಾರ್ಗದರ್ಶಿ ನೋಡಲು ಒತ್ತಿರಿ.',
  },
  mal: {
    1: 'ഓറഞ്ച് ബട്ടൺ അമർത്തിപ്പിടിച്ച് സംസാരിക്കൂ. കഴിയുമ്പോൾ വിടൂ.',
    2: 'പച്ച ബട്ടൺ മറ്റേയാളുടെ ഊഴമാണ്.',
    3: 'വലിയ അക്ഷരങ്ങൾ ഇവിടെ കാണാം.',
    4: 'താഴെ ചെറിയ ചിത്രങ്ങളുണ്ട്. ഗൈഡുകൾ കാണാൻ തൊടൂ.',
  },
  mar: {
    1: 'केशरी बटण दाबून धरून बोला. बोलून झाल्यावर सोडा.',
    2: 'हिरवे बटण समोरच्या व्यक्तीच्या पाळीसाठी आहे.',
    3: 'मोठे शब्द इथे दिसतात.',
    4: 'खाली छोटी चित्रे आहेत. मार्गदर्शक पाहण्यासाठी दाबा.',
  },
  guj: {
    1: 'કેસરી બટન દબાવીને બોલો. વાત પૂરી થાય એટલે છોડી દો.',
    2: 'લીલું બટન સામેની વ્યક્તિના વારા માટે છે.',
    3: 'મોટા અક્ષરો અહીં દેખાય છે.',
    4: 'નીચે નાના ચિત્રો છે. માર્ગદર્શિકા જોવા ટૅપ કરો.',
  },
}

const SKIP_LABELS: Record<LangCode, string> = {
  eng: 'Skip',
  hin: 'छोड़ें',
  bho: 'छोड़ीं',
  ori: 'ଛାଡ଼ନ୍ତୁ',
  ben: 'এড়িয়ে যান',
  tam: 'தவிர்',
  tel: 'దాటవేయి',
  kan: 'ಬಿಡಿ',
  mal: 'ഒഴിവാക്കുക',
  mar: 'वगळा',
  guj: 'છોડો',
}

const TAP_LABELS: Record<LangCode, string> = {
  eng: 'Tap anywhere',
  hin: 'कहीं भी दबाएं',
  bho: 'कहीं भी दबाईं',
  ori: 'ଯେକୌଣସି ସ୍ଥାନରେ ଟ୍ୟାପ୍ କରନ୍ତୁ',
  ben: 'যেকোনো জায়গায় ট্যাপ করুন',
  tam: 'எங்கேயாவது தட்டவும்',
  tel: 'ఎక్కడైనా నొక్కండి',
  kan: 'ಎಲ್ಲಿಯಾದರೂ ಒತ್ತಿರಿ',
  mal: 'എവിടെയെങ്കിലും തൊടൂ',
  mar: 'कुठेही दाबा',
  guj: 'ગમે ત્યાં ટૅપ કરો',
}

const REPLAY_TOUR_LABELS: Record<LangCode, string> = {
  eng: 'Replay tour',
  hin: 'टूर फिर देखें',
  bho: 'टूर फेर देखीं',
  ori: 'ଟୁର୍ ପୁଣି ଦେଖନ୍ତୁ',
  ben: 'ট্যুর আবার দেখুন',
  tam: 'வழிகாட்டியை மீண்டும் பார்',
  tel: 'టూర్ మళ్లీ చూడండి',
  kan: 'ಮಾರ್ಗದರ್ಶಿ ಮತ್ತೆ ನೋಡಿ',
  mal: 'ടൂർ വീണ്ടും കാണുക',
  mar: 'टूर पुन्हा पहा',
  guj: 'ટૂર ફરી જુઓ',
}

export function getTourUiCopy(lang: LangCode): TourUiCopy {
  return {
    skip: SKIP_LABELS[lang] ?? SKIP_LABELS.eng,
    tapAnywhere: TAP_LABELS[lang] ?? TAP_LABELS.eng,
    replayTour: REPLAY_TOUR_LABELS[lang] ?? REPLAY_TOUR_LABELS.eng,
    replayAudio: 'Replay',
    stepOf: (step) => `${step} / 4`,
    hindiFallbackNote: (targetLang) =>
      `Your phone cannot speak ${LANGUAGES[targetLang].name}. The tour uses Hindi instead.`,
    voiceReadyNote: (targetLang) =>
      `Spoken tour plays in ${LANGUAGES[targetLang].name} on this device.`,
  }
}
