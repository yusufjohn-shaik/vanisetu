import type { LangCode } from './languages'

/** Spoken when free-form speech cannot be matched confidently without an AI key. */
export const NO_MATCH: Record<LangCode, { text: string; phon: string }> = {
  bho: {
    text: 'हमरा ठीक से समझ नइखे आइल। फेर से बोलीं, भा नीचे तस्वीर दबाईं।',
    phon: 'Hamra theek se samajh naikhe aail. Pher se boleen, bha neeche tasveer dabaeen.',
  },
  hin: {
    text: 'मैं ठीक से समझ नहीं पाया। फिर से बोलिए, या नीचे तस्वीर दबाइए।',
    phon: 'Main theek se samajh nahin paaya. Phir se boliye, ya neeche tasveer dabaiye.',
  },
  ori: {
    text: 'ମୁଁ ଠିକ ଭାବରେ ବୁଝିପାରିଲି ନାହିଁ। ପୁଣି କୁହନ୍ତୁ, କିମ୍ବା ତଳେ ଚିତ୍ର ଦବାନ୍ତୁ।',
    phon: 'Mun thika bhabare bujhiparili nahin. Puni kuhantu, kimba tale chitra dabantu.',
  },
  ben: {
    text: 'আমি ঠিকভাবে বুঝতে পারিনি। আবার বলুন, বা নিচের ছবিতে চাপ দিন।',
    phon: 'Ami thikbhabe bujhte parini. Abar bolun, ba nicher chobite chap din.',
  },
  tam: {
    text: 'எனக்கு சரியா புரியல. திரும்ப சொல்லுங்க, இல்லை கீழே படத்தை தொட்டு சொல்லுங்க.',
    phon: 'Enakku sariya puriyala. Thirumba sollunga, illai keezhe padathai thottu sollunga.',
  },
  kan: {
    text: 'ನಂಗೆ ಸರಿಯಾಗಿ ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ, ಅಥವಾ ಕೆಳಗಿನ ಚಿತ್ರ ಒತ್ತಿ.',
    phon: 'Nange sariyagi artha aagalilla. Innomme heli, athava kelagina chitra otti.',
  },
  mal: {
    text: 'എനിക്ക് വ്യക്തമായി മനസ്സിലായില്ല. വീണ്ടും പറയൂ, അല്ലെങ്കിൽ താഴെയുള്ള ചിത്രം അമർത്തൂ.',
    phon: 'Enikku vyakthamayi manassilayilla. Veendum parayoo, allenkil thaazheyulla chithram amartthoo.',
  },
  mar: {
    text: 'मला नीट समजलं नाही. पुन्हा बोला, किंवा खाली चित्र दाबा.',
    phon: 'Mala neet samajla nahi. Punha bola, kinva khali chitra daba.',
  },
  guj: {
    text: 'મને સરખું સમજાયું નહીં. ફરી બોલો, અથવા નીચે ચિત્ર દબાવો.',
    phon: 'Mane sarkhu samjayu nahi. Fari bolo, athava niche chitra dabavo.',
  },
  tel: {
    text: 'నాకు సరిగ్గా అర్థం కాలేదు. మళ్లీ చెప్పండి, లేదా కింద చిత్రాన్ని నొక్కండి.',
    phon: 'Naaku sarigga artham kaaledu. Mallee cheppandi, leda kinda chitraanni nokkandi.',
  },
  eng: {
    text: 'I could not understand clearly. Please say it again, or tap a picture below.',
    phon: 'I could not understand clearly. Please say it again, or tap a picture below.',
  },
}
