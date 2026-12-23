/**
 * First-10-minutes tutorial quest chain (v2.3 Phase B, RESEARCH
 * §4.2): move → look at the Gate → companion intro → guided
 * production → bond → campfire build → gentle ambush → map tap →
 * shop wishlist → mayor → release. One verb per beat, companion is
 * the guide voice, skippable, persisted; returning players with
 * real progress are never forced through it.
 */
export type TutorialStepId =
  | 'move' | 'look-gate' | 'companion' | 'blob-help' | 'produce'
  | 'mushroom-help' | 'bond'
  | 'campfire' | 'ambush' | 'map' | 'wishlist' | 'mayor' | 'release';

export const TUTORIAL_STEPS: TutorialStepId[] = [
  'move', 'look-gate', 'companion', 'produce', 'blob-help',
  'mushroom-help', 'bond',
  'campfire', 'ambush', 'map', 'wishlist', 'mayor', 'release',
];

export interface TutorialState {
  status: 'not-started' | 'active' | 'done' | 'skipped';
  step: TutorialStepId;
  /** Bonded guide companion id (wild starter until a capture). */
  guideId: string | null;
}
export const freshTutorial = (): TutorialState => ({
  status: 'not-started', step: 'move', guideId: null,
});

export interface TutorialStepText {
  icon: string;
  /** Companion speech-bubble line (child-simple). */
  guideTr: string; guideAr: string;
  /** HUD objective line. */
  objectiveTr: string; objectiveAr: string;
  /** Action button label when the beat needs a tap; null = do it in world. */
  actionTr: string | null; actionAr: string | null;
}
export const TUTORIAL_TEXT: Record<TutorialStepId, TutorialStepText> = {
  move: {
    icon: '🕹️',
    guideTr: 'Merhaba! Ben yoldaşınım. Beni takip et!',
    guideAr: 'مرحبا! أنا رفيقك. اتبعني!',
    objectiveTr: 'Kumandayı it ve halkaya yürü',
    objectiveAr: 'ادفع عصا التحكم وامش إلى الحلقة',
    actionTr: null, actionAr: null,
  },
  'look-gate': {
    icon: '⛩️',
    guideTr: 'Bak, uzakta Kapı var. Güç onu açar!',
    guideAr: 'انظر، البوابة بعيدة. القوة تفتحها!',
    objectiveTr: 'Parmağınla ekranı kaydır, etrafa bak',
    objectiveAr: 'حرك الشاشة بإصبعك وانظر حولك',
    actionTr: 'Gördüm!', actionAr: 'رأيتها!',
  },
  companion: {
    icon: '🐾',
    guideTr: 'İki yoldaşın kapsüllerde bekler, peşine yapışmazlar. Ezber testini geçersen güç kazanır, gerektiğinde çağırırsın: Yeşil Damla parıltı bulur, Mantar Dost parçaları bir kez daha parlatır!',
    guideAr: 'رفيقاك ينتظران في الكبسولات ولا يلتصقان بك. إن نجحت في اختبار الحفظ كسبت قوة واستدعيتهما عند الحاجة: القطرة الخضراء تجد البريق، وصديق الفطر يجعل الأجزاء تلمع مرة إضافية!',
    objectiveTr: 'İki yoldaşının faydasını gör',
    objectiveAr: 'انظر فائدة رفيقيك',
    actionTr: 'Merhaba yoldaş!', actionAr: 'مرحبا أيها الرفيق!',
  },
  'blob-help': {
    icon: '🟢',
    guideTr: 'Testi geçtin, gücün doldu! Şimdi Yeşil Damlayı kapsülden çağır: parıltıyı işaretleyecek, topla, sonra geri çağırırız.',
    guideAr: 'نجحت في الاختبار وامتلأت قوتك! الآن استدع القطرة الخضراء من الكبسولة: ستعلم البريق، اجمعه، ثم نعيدها.',
    objectiveTr: 'Yeşil Damla işaretlesin, parıltıyı topla',
    objectiveAr: 'دع القطرة الخضراء تعلم، واجمع البريق',
    actionTr: '🟢 Çağır ve işaretlet', actionAr: '🟢 استدع وعلم',
  },
  produce: {
    icon: '∑',
    guideTr: 'Şimdi ilk kural: parçalar parlayacak, sonra sen üreteceksin. Dört kez!',
    guideAr: 'الآن أول قاعدة: ستلمع الأجزاء ثم تنتجها أنت. أربع مرات!',
    objectiveTr: 'Kuralı ezberden üret (ateş için köz kazan)',
    objectiveAr: 'أنتج القاعدة من الذاكرة واكسب الجمر للنار',
    actionTr: 'Başla', actionAr: 'ابدأ',
  },
  'mushroom-help': {
    icon: '🍄',
    guideTr: 'Şimdi Mantar Dostu kapsülden çağır: şarkı söyleyecek, parçalar bir kez daha parlayacak. Cevabı yine sen üreteceksin!',
    guideAr: 'الآن استدع صديق الفطر من الكبسولة: سيغني فتلمع الأجزاء مرة إضافية. وأنت تنتج الجواب بنفسك!',
    objectiveTr: 'Mantar Dost ekstra parlama versin',
    objectiveAr: 'دع صديق الفطر يعط لمعانا إضافيا',
    actionTr: '🍄 Çağır, şarkıyı dinle', actionAr: '🍄 استدع واسمع الغناء',
  },
  bond: {
    icon: '❤️',
    guideTr: 'Döngü bu: üret, güç kazan, çağır, yoldaş vursun, gerekirse değiştir, geri çağır. Beslersen bağımız büyür!',
    guideAr: 'هذه هي الدورة: أنتج واكسب قوة واستدع ليضرب الرفيق وبدل عند الحاجة ثم أعد. وإن أطعمتني كبرت رابطتنا!',
    objectiveTr: 'Yoldaşınla bağ kur',
    objectiveAr: 'ارتبط برفيقك',
    actionTr: 'Bağ kur ❤️', actionAr: 'ارتبط ❤️',
  },
  campfire: {
    icon: '🏕️',
    guideTr: 'Közlerin hazır! Kamp ateşi kur, burası yuvamız olsun.',
    guideAr: 'جمرك جاهز! ابن نار المخيم لتكون بيتنا.',
    objectiveTr: 'Kamp ateşi kur',
    objectiveAr: 'ابن نار المخيم',
    actionTr: 'İnşa menüsünü aç', actionAr: 'افتح قائمة البناء',
  },
  ambush: {
    icon: '🏴‍☠️',
    guideTr: 'Dikkat, haydut! Kılıcın kalkanlıyı bitiremez: yoldaşını çağır, kuralı üret, vuruş yoldaştan gelsin. Kaybedersen geri kazanırsın, geri çekilmek her zaman serbest.',
    guideAr: 'انتبه، قاطع طريق! سيفك لا ينهي ذا الدرع: استدع رفيقك وأنتج القاعدة لتأتي الضربة من الرفيق. وإن خسرت تستعيد ما أخذ، والانسحاب مسموح دائما.',
    objectiveTr: 'Haydudu yakala ve kuralı söyle',
    objectiveAr: 'امسك قاطع الطريق وقل القاعدة',
    actionTr: 'Hayduda git', actionAr: 'اذهب إليه',
  },
  map: {
    icon: '🗺️',
    guideTr: 'Haritayı aç: 15 Ders Şehri seni bekliyor!',
    guideAr: 'افتح الخريطة: ١٥ مدينة درس تنتظرك!',
    objectiveTr: 'Haritaya dokun (sol üstteki yuvarlak)',
    objectiveAr: 'المس الخريطة الدائرية',
    actionTr: 'Haritayı aç', actionAr: 'افتح الخريطة',
  },
  wishlist: {
    icon: '🛍️',
    guideTr: 'Dükkana bak: jetonlar üretimden gelir. Bir hayal seç!',
    guideAr: 'انظر إلى المتجر: الرموز تأتي من الإنتاج. اختر حلما!',
    objectiveTr: 'Bir şeyi istek listene ekle (🤍)',
    objectiveAr: 'أضف شيئا إلى قائمة أمنياتك',
    actionTr: 'Dükkanı aç', actionAr: 'افتح المتجر',
  },
  mayor: {
    icon: '🏙️',
    guideTr: 'İlk Ders Şehrinin başkanı seni çağırıyor!',
    guideAr: 'رئيس أول مدينة درس يناديك!',
    objectiveTr: 'Başkanın şehrine işaret koy',
    objectiveAr: 'ضع علامة على مدينة الرئيس',
    actionTr: 'Şehri işaretle', actionAr: 'علم المدينة',
  },
  release: {
    icon: '🌅',
    guideTr: 'Hazırsın! Dünya senin. Üret, güçlen, Kapıyı aç!',
    guideAr: 'أنت جاهز! العالم لك. أنتج وتقو وافتح البوابة!',
    objectiveTr: 'Özgürsün: işaretli şehre git ya da keşfet',
    objectiveAr: 'أنت حر: اذهب إلى المدينة المعلمة أو استكشف',
    actionTr: 'Maceraya başla!', actionAr: 'ابدأ المغامرة!',
  },
};

export function nextTutorialStep(
  step: TutorialStepId,
): TutorialStepId | null {
  const i = TUTORIAL_STEPS.indexOf(step);
  return i >= 0 && i + 1 < TUTORIAL_STEPS.length
    ? (TUTORIAL_STEPS[i + 1] as TutorialStepId) : null;
}

/** Advance one beat; finishing 'release' completes the chain. */
export function advanceTutorial(state: TutorialState): TutorialState {
  if (state.status !== 'active') return state;
  const next = nextTutorialStep(state.step);
  if (!next) return { ...state, status: 'done' };
  return { ...state, step: next };
}

export function skipTutorial(state: TutorialState): TutorialState {
  return state.status === 'done' ? state : { ...state, status: 'skipped' };
}

/**
 * Decide on world entry: a brand-new player starts the chain; a
 * returning player with real progress is marked skipped silently
 * (never forced); an active chain resumes where it left off.
 */
export function ensureTutorial(
  state: TutorialState, hasRealProgress: boolean,
): TutorialState {
  if (state.status === 'active' || state.status === 'done'
    || state.status === 'skipped') return state;
  return hasRealProgress
    ? { ...state, status: 'skipped' }
    : { ...state, status: 'active', step: 'move' };
}
