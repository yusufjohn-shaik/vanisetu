import type { Phrase } from './scenarioTypes'

/**
 * Telugu and English translations for every guide and reply.
 * Kept in one file so the inline scenario tables stay untouched.
 */
export const EXTRA_PHRASES: Record<string, { tel: Phrase; eng: Phrase }> = {
  'helmet-needed': {
    tel: { text: 'నాకు ఒక సేఫ్టీ హెల్మెట్ కావాలి. నా హెల్మెట్ పగిలిపోయింది.', phon: 'Naaku oka safety helmet kaavali. Naa helmet pagilipoyindi.' },
    eng: { text: 'I need a safety helmet. Mine is broken.', phon: 'I need a safety helmet. Mine is broken.' },
  },
  'scaffold-loose': {
    tel: { text: 'స్కాఫోల్డ్ ప్లాంక్ వదులుగా ఉంది. ఎవరైనా ఎక్కే ముందు ఒకసారి చూడండి.', phon: 'Scaffold plank vaduluga undi. Evaraina ekke mundu okasaari chudandi.' },
    eng: { text: 'The scaffold plank is loose. Please check it before anyone climbs.', phon: 'The scaffold plank is loose. Please check it before anyone climbs.' },
  },
  'live-wire': {
    tel: { text: 'నీళ్ల దగ్గర కరెంట్ వైర్ ఉంది. ముందు కరెంట్ ఆపండి.', phon: 'Neella daggara current wire undi. Mundu current aapandi.' },
    eng: { text: 'There is a live wire near the water. Please switch off the power first.', phon: 'There is a live wire near the water. Please switch off the power first.' },
  },
  'machine-broken': {
    tel: { text: 'ఈ మెషీన్ పని చేయడం లేదు. దీన్ని బాగు చేయించండి.', phon: 'Ee machine pani cheyadam ledu. Deenni baagu cheyinchandi.' },
    eng: { text: 'This machine is not working. Please get it repaired.', phon: 'This machine is not working. Please get it repaired.' },
  },
  'worker-fell': {
    tel: { text: 'ఒక కూలీ నిచ్చెన మీద నుంచి పడిపోయాడు. బాగా గాయపడ్డాడు.', phon: 'Oka kooli nicchena meeda nunchi padipoyaadu. Baaga gaayapaddaadu.' },
    eng: { text: 'A worker fell from the ladder and is badly hurt.', phon: 'A worker fell from the ladder and is badly hurt.' },
  },
  'gloves-shoes': {
    tel: { text: 'ఈ పని కోసం నాకు సేఫ్టీ గ్లౌజులు, చెప్పులు కావాలి.', phon: 'Ee pani kosam naaku safety gloves, cheppulu kaavali.' },
    eng: { text: 'For this work I need safety gloves and shoes.', phon: 'For this work I need safety gloves and shoes.' },
  },
  'harness-height': {
    tel: { text: 'ఎత్తులో పని చేసే ముందు మాకు సేఫ్టీ బెల్ట్ కావాలి.', phon: 'Ettulo pani chese mundu maaku safety belt kaavali.' },
    eng: { text: 'We need a safety belt before working at height.', phon: 'We need a safety belt before working at height.' },
  },
  'dust-mask': {
    tel: { text: 'చాలా దుమ్ము ఉంది. మాకు మాస్కులు కావాలి.', phon: 'Chaala dhummu undi. Maaku masks kaavali.' },
    eng: { text: 'There is a lot of dust. We need masks.', phon: 'There is a lot of dust. We need masks.' },
  },
  'heat-water': {
    tel: { text: 'చాలా ఎండగా ఉంది. మాకు తాగునీళ్లు, కొంచెం విశ్రాంతి కావాలి.', phon: 'Chaala endaga undi. Maaku taaguneellu, konchem vishraanti kaavali.' },
    eng: { text: 'It is very hot. We need drinking water and a rest break.', phon: 'It is very hot. We need drinking water and a rest break.' },
  },
  'scaffold-fixed': {
    tel: { text: 'సరే, ఇప్పుడే కొత్త ప్లాంక్ పెట్టిస్తాను. మీరు హెల్మెట్ పెట్టుకోండి.', phon: 'Sare, ippude kotta plank pettistaanu. Meeru helmet pettukondi.' },
    eng: { text: 'Okay, I will get a new plank fitted now. You wear your helmet.', phon: 'Okay, I will get a new plank fitted now. You wear your helmet.' },
  },
  'reply-wait-five': {
    tel: { text: 'ఐదు నిమిషాలు ఆగండి, నేను ఇప్పుడే వస్తున్నాను.', phon: 'Aidu nimishaalu aagandi, nenu ippude vastunnaanu.' },
    eng: { text: 'Wait five minutes, I am coming now.', phon: 'Wait five minutes, I am coming now.' },
  },
  'reply-show-where': {
    tel: { text: 'వచ్చి చూపించండి. సమస్య ఎక్కడ ఉంది?', phon: 'Vachhi choopinchandi. Samasya ekkada undi?' },
    eng: { text: 'Come and show me. Where is the problem?', phon: 'Come and show me. Where is the problem?' },
  },
  'reply-yes-approved': {
    tel: { text: 'సరే, నేను ఇప్పుడే ఏర్పాటు చేస్తాను.', phon: 'Sare, nenu ippude erpaatu chestaanu.' },
    eng: { text: 'Okay, I will arrange it right now.', phon: 'Okay, I will arrange it right now.' },
  },
  fever: {
    tel: { text: 'నిన్న రాత్రి నుంచి నాకు జ్వరం ఉంది.', phon: 'Ninna raatri nunchi naaku jvaram undi.' },
    eng: { text: 'I have had a fever since last night.', phon: 'I have had a fever since last night.' },
  },
  'stomach-pain': {
    tel: { text: 'నా కడుపు నొప్పిగా ఉంది.', phon: 'Naa kadupu noppiga undi.' },
    eng: { text: 'My stomach is paining.', phon: 'My stomach is paining.' },
  },
  'stomach-vomit': {
    tel: { text: 'కడుపు బాగా లేదు, వాంతి వచ్చినట్టు ఉంది.', phon: 'Kadupu baaga ledu, vaanti vacchinaattu undi.' },
    eng: { text: 'My stomach feels upset and I feel like vomiting.', phon: 'My stomach feels upset and I feel like vomiting.' },
  },
  'cut-bleeding': {
    tel: { text: 'నా చేయి కోసుకుపోయింది, రక్తం వస్తోంది.', phon: 'Naa cheyi kosukupoyindi, raktam vastondi.' },
    eng: { text: 'My hand is cut and it is bleeding.', phon: 'My hand is cut and it is bleeding.' },
  },
  'headache-dizzy': {
    tel: { text: 'నా తల నొప్పిగా ఉంది, తల తిరుగుతోంది.', phon: 'Naa tala noppiga undi, tala tirugutondi.' },
    eng: { text: 'My head is aching and I feel dizzy.', phon: 'My head is aching and I feel dizzy.' },
  },
  'clinic-register': {
    tel: { text: 'క్లినిక్‌లో నా పేరు ఎలా నమోదు చేయించాలి?', phon: 'Cliniclo naa peru elaa namodu cheyinchali?' },
    eng: { text: 'How do I register my name at the clinic?', phon: 'How do I register my name at the clinic?' },
  },
  'medicine-dose': {
    tel: { text: 'ఎన్ని మాత్రలు, ఎప్పుడు తీసుకోవాలి?', phon: 'Enni maatralu, eppudu teesukovaali?' },
    eng: { text: 'How many tablets should I take, and when?', phon: 'How many tablets should I take, and when?' },
  },
  'loose-motion': {
    tel: { text: 'ఉదయం నుంచి విరేచనాలు అవుతున్నాయి, నీరసంగా ఉంది.', phon: 'Udayam nunchi virechanaalu avutunnayi, neerasanga undi.' },
    eng: { text: 'I have had loose motions since morning and I feel weak.', phon: 'I have had loose motions since morning and I feel weak.' },
  },
  'eye-dust': {
    tel: { text: 'నా కంట్లో దుమ్ము పడింది, కాలుతోంది.', phon: 'Naa kantlo dhummu padindi, kaalutondi.' },
    eng: { text: 'Dust got into my eye and it is burning.', phon: 'Dust got into my eye and it is burning.' },
  },
  'dosage-advice': {
    tel: { text: 'ఉదయం ఒక మాత్ర, రాత్రి ఒక మాత్ర, భోజనం తర్వాత తీసుకోండి.', phon: 'Udayam oka maatra, raatri oka maatra, bhojanam tarvata teesukondi.' },
    eng: { text: 'Take one tablet in the morning and one at night, after food.', phon: 'Take one tablet in the morning and one at night, after food.' },
  },
  'dosage-empty-stomach': {
    tel: { text: 'ఖాళీ కడుపుతో తీసుకోవద్దు. రోజూ మూడు లీటర్ల నీళ్లు తాగండి.', phon: 'Khaali kadupulo teesukovaddu. Roju moodu litres neellu taagandi.' },
    eng: { text: 'Do not take it on an empty stomach. Drink three litres of water every day.', phon: 'Do not take it on an empty stomach. Drink three litres of water every day.' },
  },
  'medicine-side-effects': {
    tel: { text: 'ఈ మందు వల్ల కడుపులో మంట వస్తుందా?', phon: 'Ee mandu valla kadupulo manta vastundaa?' },
    eng: { text: 'Will this medicine cause burning in my stomach?', phon: 'Will this medicine cause burning in my stomach?' },
  },
  thanks: {
    tel: { text: 'సరే, ధన్యవాదాలు.', phon: 'Sare, dhanyavaadaalu.' },
    eng: { text: 'Okay, thank you.', phon: 'Okay, thank you.' },
  },
  'chest-pain-breath': {
    tel: { text: 'నా ఛాతీలో బాగా నొప్పి ఉంది, శ్వాస తీసుకోవడంలో ఇబ్బంది ఉంది. వెంటనే ఆస్పత్రికి తీసుకెళ్లండి.', phon: 'Naa chaatilo baaga noppi undi, shvaasa teesukovadamlo ibbandi undi. Ventane aaspatriki teesukellandi.' },
    eng: { text: 'I have severe chest pain and trouble breathing. Please take me to the hospital now.', phon: 'I have severe chest pain and trouble breathing. Please take me to the hospital now.' },
  },
  'leg-foot-injury': {
    tel: { text: 'నా కాలుకు గాయం అయింది, కట్టు కావాలి.', phon: 'Naa kaaluku gaayam ayindi, kattu kaavali.' },
    eng: { text: 'My leg is hurt and I need a bandage.', phon: 'My leg is hurt and I need a bandage.' },
  },
  'daily-wage-confirm': {
    tel: { text: 'ఈరోజు దినకూలి ఐదు వందల రూపాయలేనా?', phon: 'Eeroju dinakooli aidu vandala roopaayalenaa?' },
    eng: { text: 'Is today\'s daily wage five hundred rupees?', phon: 'Is today\'s daily wage five hundred rupees?' },
  },
  'pay-overtime-check': {
    tel: { text: 'ఈరోజు కూలి ఐదు వందలేనా? నేను రెండు గంటలు ఓవర్‌టైమ్ చేశాను.', phon: 'Eeroju kooli aidu vandalennaa? Nenu rendu gantalu overtime chesaanu.' },
    eng: { text: 'Is today\'s wage five hundred? I worked two hours overtime.', phon: 'Is today\'s wage five hundred? I worked two hours overtime.' },
  },
  'advance-request': {
    tel: { text: 'ఇంట్లో అవసరం ఉంది. నాకు వెయ్యి రూపాయల అడ్వాన్స్ కావాలి.', phon: 'Intlo avasaram undi. Naaku veyyi roopaayala advance kaavali.' },
    eng: { text: 'I have a family need. I need one thousand rupees in advance.', phon: 'I have a family need. I need one thousand rupees in advance.' },
  },
  'pay-not-received': {
    tel: { text: 'గత వారం జీతం ఇంకా రాలేదు.', phon: 'Gata vaaram jeetam inkaa raaledu.' },
    eng: { text: 'Last week\'s pay has not reached me yet.', phon: 'Last week\'s pay has not reached me yet.' },
  },
  'ration-card': {
    tel: { text: 'ఈ నెల బియ్యం రేషన్ షాప్ ఎప్పుడు ఇస్తుంది?', phon: 'Ee nela biyyam ration shop eppudu istundi?' },
    eng: { text: 'When will the ration shop give this month\'s rice?', phon: 'When will the ration shop give this month\'s rice?' },
  },
  'ration-short': {
    tel: { text: 'రేషన్ కార్డులో ఉన్నదానికంటే తక్కువ బియ్యం వచ్చింది.', phon: 'Ration cardulo unnadanikante takkuva biyyam vachindi.' },
    eng: { text: 'I got less rice than it says on the ration card.', phon: 'I got less rice than it says on the ration card.' },
  },
  'deduction-why': {
    tel: { text: 'నా జీతం నుంచి రెండు వందల రూపాయలు ఎందుకు కట్ చేశారు?', phon: 'Naa jeetam nunchi rendu vandala roopaayalu enduku cut chesaaru?' },
    eng: { text: 'Why were two hundred rupees cut from my pay?', phon: 'Why were two hundred rupees cut from my pay?' },
  },
  'leave-request': {
    tel: { text: 'ఇంట్లో ఫంక్షన్ ఉంది. నాకు రెండు రోజుల సెలవు కావాలి.', phon: 'Intlo function undi. Naaku rendu rojula selavu kaavali.' },
    eng: { text: 'There is a family function. I need two days\' leave.', phon: 'There is a family function. I need two days\' leave.' },
  },
  'pay-confirmed': {
    tel: { text: 'అవును, ఈరోజు కూలి 500. ఓవర్‌టైమ్ గంటకు 100, రెండు గంటలకు 200. మొత్తం 700 రూపాయలు.', phon: 'Avunu, eeroju kooli 500. Overtime gantaku 100, rendu gantalaku 200. Mottam 700 roopaayalu.' },
    eng: { text: 'Yes, today\'s wage is 500. Overtime is 100 per hour, 200 for two hours. Total 700 rupees.', phon: 'Yes, today\'s wage is 500. Overtime is 100 per hour, 200 for two hours. Total 700 rupees.' },
  },
  'pay-will-transfer': {
    tel: { text: 'సరే, ఈ సాయంత్రం డబ్బు పంపిస్తాను.', phon: 'Sare, ee saayantram dabbu pampistaanu.' },
    eng: { text: 'Okay, I will send the money this evening.', phon: 'Okay, I will send the money this evening.' },
  },
  'pay-notify': {
    tel: { text: 'సరే, డబ్బు బ్యాంకుకు వచ్చాక చెప్తాను.', phon: 'Sare, dabbu bankuku vachchaka cheptaanu.' },
    eng: { text: 'Okay, I will tell you when the money reaches the bank.', phon: 'Okay, I will tell you when the money reaches the bank.' },
  },
  'reply-go-office': {
    tel: { text: 'సరే, ఆఫీసుకు వచ్చి లెక్కలు చూసుకోండి.', phon: 'Sare, officeku vachhi lekkalu choosukondi.' },
    eng: { text: 'Okay, come to the office and we will check the accounts.', phon: 'Okay, come to the office and we will check the accounts.' },
  },
}
