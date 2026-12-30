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
    objectiveAr: 'حرّك عصا التحكم وامشِ إلى الحلقة',
    actionTr: null, actionAr: null,
  },
  'look-gate': {
    icon: '⛩️',
    guideTr: 'Bak, uzakta Kapı var. Güç onu açar!',
    guideAr: 'انظر، البوابة بعيدة. القوة تفتحها!',
    objectiveTr: 'Parmağınla ekranı kaydır, etrafa bak',
    objectiveAr: 'حرّك إصبعك على الشاشة وانظر حولك',
    actionTr: 'Gördüm!', actionAr: 'رأيتها!',
  },
  companion: {
    icon: '🐾',
    guideTr: 'İki yoldaşın var. Kapsüllerinde beklerler. Ezber sorusunu doğru cevaplarsan güç kazanırsın. Gerektiğinde yoldaşını çağırırsın. Yeşil Damla parlayan şeyi bulur. Mantar Dost cevabın parçalarını bir kez daha gösterir.',
    guideAr: 'عندك رفيقان. ينتظران في الكبسولات. إذا أجبت عن سؤال الحفظ إجابة صحيحة كسبت قوة. وعند الحاجة تستدعي رفيقك. القطرة الخضراء تجد الشيء اللامع. وصديق الفطر يريك أجزاء الجواب مرة أخرى.',
    objectiveTr: 'İki yoldaşının faydasını gör',
    objectiveAr: 'تعرّف على فائدة رفيقيك',
    actionTr: 'Merhaba yoldaş!', actionAr: 'مرحبا أيها الرفيق!',
  },
  'blob-help': {
    icon: '🟢',
    guideTr: 'Doğru cevap verdin, gücün doldu! Şimdi Yeşil Damla\'yı çağır. Parlayan şeyi işaretleyecek. Sen de onu topla.',
    guideAr: 'أجبت إجابة صحيحة وامتلأت قوتك! الآن استدعِ القطرة الخضراء. ستضع علامة على الشيء اللامع، وأنت اجمعه.',
    objectiveTr: 'Yeşil Damla\'yı çağır, parlayan şeyi topla',
    objectiveAr: 'استدعِ القطرة الخضراء واجمع الشيء اللامع',
    actionTr: '🟢 Çağır ve işaretlet', actionAr: '🟢 استدعِها',
  },
  produce: {
    icon: '∑',
    guideTr: 'Şimdi ilk kuralı öğreneceksin. Önce cevabın parçalarını göreceksin. Sonra cevabı kendin yazacaksın. Bunu dört kez yapacaksın.',
    guideAr: 'الآن ستتعلم أول قاعدة. أولا سترى أجزاء الجواب. ثم ستكتب الجواب بنفسك من ذاكرتك. ستفعل هذا أربع مرات.',
    objectiveTr: 'Kuralı ezberden yaz, ateş için köz kazan',
    objectiveAr: 'اكتب القاعدة من ذاكرتك واكسب الجمر للنار',
    actionTr: 'Başla', actionAr: 'ابدأ',
  },
  'mushroom-help': {
    icon: '🍄',
    guideTr: 'Şimdi Mantar Dost\'u çağır. Şarkı söyleyecek ve cevabın parçalarını bir kez daha gösterecek. Cevabı yine sen yazacaksın.',
    guideAr: 'الآن استدعِ صديق الفطر. سيغني وسيريك أجزاء الجواب مرة أخرى. وأنت ستكتب الجواب بنفسك.',
    objectiveTr: 'Mantar Dost\'u çağır, parçaları tekrar gör',
    objectiveAr: 'استدعِ صديق الفطر لترى الأجزاء مرة أخرى',
    actionTr: '🍄 Çağır, şarkıyı dinle', actionAr: '🍄 استدعِه واسمع غناءه',
  },
  bond: {
    icon: '❤️',
    guideTr: 'Oyunun yolu şudur: cevabı ezberden yaz, güç kazan, yoldaşını çağır, yoldaşın vursun. Gerekirse yoldaşı değiştir. Yoldaşını beslersen aranızdaki bağ güçlenir.',
    guideAr: 'طريقة اللعب هي: اكتب الجواب من ذاكرتك، واكسب قوة، واستدعِ رفيقك ليضرب. وبدّله عند الحاجة. وإذا أطعمت رفيقك صارت علاقتكما أقوى.',
    objectiveTr: 'Yoldaşınla bağ kur',
    objectiveAr: 'قوِّ علاقتك برفيقك',
    actionTr: 'Bağ kur ❤️', actionAr: 'قوِّ العلاقة ❤️',
  },
  campfire: {
    icon: '🏕️',
    guideTr: 'Közlerin hazır! Kamp ateşi kur, burası yuvamız olsun.',
    guideAr: 'الجمر جاهز! ابنِ نار المخيم. ستكون بيتنا.',
    objectiveTr: 'Kamp ateşi kur',
    objectiveAr: 'ابنِ نار المخيم',
    actionTr: 'İnşa menüsünü aç', actionAr: 'افتح قائمة البناء',
  },
  ambush: {
    icon: '🏴‍☠️',
    guideTr: 'Dikkat, bir haydut var! Kılıcın kalkanlı düşmanı yenemez. Yoldaşını çağır ve kuralı ezberden yaz. Vuruşu yoldaşın yapacak. Kaybedersen kaybettiklerini geri alabilirsin. İstediğinde geri çekilebilirsin.',
    guideAr: 'انتبه، يوجد قاطع طريق! سيفك لا يستطيع هزيمة العدو صاحب الدرع. استدعِ رفيقك واكتب القاعدة من ذاكرتك. رفيقك هو الذي سيضرب. وإذا خسرت يمكنك استرجاع ما خسرته. ويمكنك الانسحاب في أي وقت.',
    objectiveTr: 'Hayduda git ve kuralı ezberden yaz',
    objectiveAr: 'اذهب إلى قاطع الطريق واكتب القاعدة من ذاكرتك',
    actionTr: 'Hayduda git', actionAr: 'اذهب إليه',
  },
  map: {
    icon: '🗺️',
    guideTr: 'Haritayı aç: 15 Ders Şehri seni bekliyor!',
    guideAr: 'افتح الخريطة. تنتظرك 15 مدينة درس!',
    objectiveTr: 'Sağ üstteki yuvarlak haritaya dokun',
    objectiveAr: 'المس الخريطة الدائرية في الأعلى على اليمين',
    actionTr: 'Haritayı aç', actionAr: 'افتح الخريطة',
  },
  wishlist: {
    icon: '🛍️',
    guideTr: 'Dükkâna bak. Jetonları doğru cevap yazarak kazanırsın. Beğendiğin bir şeyi seç!',
    guideAr: 'انظر إلى المتجر. تكسب العملات عندما تكتب الجواب الصحيح. اختر شيئا يعجبك!',
    objectiveTr: 'Bir şeyi istek listene ekle (🤍)',
    objectiveAr: 'أضف شيئا يعجبك إلى قائمتك',
    actionTr: 'Dükkanı aç', actionAr: 'افتح المتجر',
  },
  mayor: {
    icon: '🏙️',
    guideTr: 'İlk Ders Şehrinin başkanı seni çağırıyor!',
    guideAr: 'مسؤول أول مدينة درس يناديك!',
    objectiveTr: 'Başkanın şehrine işaret koy',
    objectiveAr: 'ضع علامة على مدينة المسؤول',
    actionTr: 'Şehri işaretle', actionAr: 'ضع علامة على المدينة',
  },
  release: {
    icon: '🌅',
    guideTr: 'Hazırsın! Dünya senin. Cevapları ezberden yaz, güçlen ve Kapı\'yı aç!',
    guideAr: 'أنت جاهز! العالم لك. اكتب الأجوبة من ذاكرتك، وازدد قوة، وافتح البوابة!',
    objectiveTr: 'Özgürsün: işaretli şehre git ya da keşfet',
    objectiveAr: 'أنت حر: اذهب إلى المدينة التي وضعت عليها علامة، أو استكشف',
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
