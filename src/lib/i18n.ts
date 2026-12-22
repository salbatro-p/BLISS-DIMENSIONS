import type { Lang } from './types';

const STRINGS = {
  appName: { tr: 'Math Universes', ar: 'عوالم الرياضيات' },
  tagline: { tr: 'Matematik 1 + 2 — sınav ustası ol', ar: 'الرياضيات 1 + 2 — كن خبير الامتحانات' },
  play: { tr: 'Oyna', ar: 'العب' },
  back: { tr: 'Geri', ar: 'رجوع' },
  score: { tr: 'Puan', ar: 'النقاط' },
  streak: { tr: 'Seri', ar: 'السلسلة' },
  lives: { tr: 'Can', ar: 'المحاولات' },
  time: { tr: 'Süre', ar: 'الوقت' },
  correct: { tr: 'Doğru!', ar: 'صحيح!' },
  wrong: { tr: 'Yanlış', ar: 'خطأ' },
  check: { tr: 'Kontrol Et', ar: 'تحقق' },
  next: { tr: 'Sonraki', ar: 'التالي' },
  finish: { tr: 'Bitir', ar: 'إنهاء' },
  solution: { tr: 'Çözüm', ar: 'الحل' },
  yourAnswer: { tr: 'Cevabın', ar: 'إجابتك' },
  gameOver: { tr: 'Oyun Bitti', ar: 'انتهت اللعبة' },
  victory: { tr: 'Zafer!', ar: 'النصر!' },
  playAgain: { tr: 'Tekrar Oyna', ar: 'العب مجددا' },
  home: { tr: 'Ana Ekran', ar: 'الرئيسية' },
  level: { tr: 'Seviye', ar: 'المستوى' },
  mastery: { tr: 'Ustalık', ar: 'الإتقان' },
  modeStorm: { tr: 'Taktik Fırtınası', ar: 'عاصفة التكتيك' },
  modeStormDesc: { tr: '90 saniye, kombo ve 3 can. Hız + doğruluk!', ar: '90 ثانية، مضاعفات و3 محاولات. السرعة والدقة!' },
  modeBoss: { tr: 'Calc-Chess Boss Arenası', ar: 'ساحة زعماء الشطرنج الحسابي' },
  modeBossDesc: { tr: 'Konu bosslarını yen, Elo kazan, Finisher ile bitir.', ar: 'اهزم زعماء المواضيع، اكسب تصنيفا، واختم بالضربة القاضية.' },
  modeGrader: { tr: 'Acımasız Hoca', ar: 'المصحح القاسي' },
  modeGraderDesc: { tr: 'Çözümdeki tek yanlış satırı bul.', ar: 'اعثر على السطر الخاطئ الوحيد في الحل.' },
  modeNemesis: { tr: 'Nemesis Motoru', ar: 'محرك الانتقام' },
  modeNemesisDesc: { tr: 'Yanlışların geri döner. SM-2 ile kalıcı öğren.', ar: 'أخطاؤك تعود إليك. تعلم بثبات مع التكرار المتباعد.' },
  modeIronman: { tr: 'Ironman Finali', ar: 'نهائي الرجل الحديدي' },
  modeIronmanDesc: { tr: 'Gerçek final simülasyonu: ipucu yok, geri dönüş yok.', ar: 'محاكاة امتحان نهائي حقيقي: لا تلميحات ولا رجوع.' },
  findBugLine: { tr: 'Yanlış satıra dokun!', ar: 'المس السطر الخاطئ!' },
  bugFound: { tr: 'Hata bulundu!', ar: 'وجدت الخطأ!' },
  bugMissed: { tr: 'Bu satır doğruydu.', ar: 'هذا السطر كان صحيحا.' },
  finisher: { tr: 'FİNİSHER — cevabı yaz!', ar: 'الضربة القاضية — اكتب الإجابة!' },
  bossHp: { tr: 'Boss Canı', ar: 'صحة الزعيم' },
  yourHp: { tr: 'Canın', ar: 'صحتك' },
  elo: { tr: 'Elo', ar: 'التصنيف' },
  nemesisDue: { tr: 'bekleyen nemesis', ar: 'خصم بانتظارك' },
  noNemesis: { tr: 'Henüz nemesis yok — önce diğer modlarda hata yap, onlar buraya gelsin!', ar: 'لا خصوم بعد — اخطئ أولا في الأنماط الأخرى وسيأتون إلى هنا!' },
  reverseCheck: { tr: 'Ters Kontrol: bu cevap hangi sorunun?', ar: 'التحقق العكسي: إجابة أي سؤال هذه؟' },
  examReport: { tr: 'Sınav Raporu', ar: 'تقرير الامتحان' },
  grade: { tr: 'Not', ar: 'الدرجة' },
  question: { tr: 'Soru', ar: 'السؤال' },
  reasonMissingPlusC: { tr: '+C eksik! Belirsiz integralde sabit unutulmaz.', ar: 'ينقصك +C! لا تنس الثابت في التكامل غير المحدد.' },
  reasonCNotConstant: { tr: 'C gerçek bir sabit olmalı: tek başına +C olarak yaz.', ar: 'يجب أن يكون C ثابتا حقيقيا: اكتبه وحده على صورة +C.' },
  reasonMissingAbsLog: { tr: 'ln|x| olmalı — mutlak değer olmadan tanım kümesi eksik!', ar: 'يجب أن تكون ln|x| — دون القيمة المطلقة المجال ناقص!' },
  reasonWrong: { tr: 'Matematiksel olarak eşdeğer değil.', ar: 'ليست مكافئة رياضيا.' },
  reasonParse: { tr: 'İfade okunamadı, yazımı kontrol et.', ar: 'تعذرت قراءة التعبير، تحقق من الكتابة.' },
  reasonEmpty: { tr: 'Önce bir cevap yaz.', ar: 'اكتب إجابة أولا.' },
  chooseMethod: { tr: 'Yöntemi seç!', ar: 'اختر الطريقة!' },
  methodBonus: { tr: 'Yöntem bonusu', ar: 'مكافأة الطريقة' },
  hint: { tr: 'İpucu', ar: 'تلميح' },
  tryAgain: { tr: 'Bir kez daha dene', ar: 'حاول مرة أخرى' },
  allStepsValid: { tr: 'Tüm adımlar doğru', ar: 'كل الخطوات صحيحة' },
  validSolution: { tr: 'Bu çözüm tamamen doğruydu!', ar: 'كان هذا الحل صحيحا بالكامل!' },
  errorKind: { tr: 'Hata türü', ar: 'نوع الخطأ' },
  timeUp: { tr: 'Süre doldu', ar: 'انتهى الوقت' },
  saveFailed: { tr: 'Kayıt başarısız', ar: 'تعذر الحفظ' },
  modeDaily: { tr: 'Günlük Oturum', ar: 'الجلسة اليومية' },
  modeDailyDesc: { tr: '10 soru, özet ve en iyi skor. Her gün bir tur!', ar: '10 أسئلة وملخص وأفضل نتيجة. جولة كل يوم!' },
  dailyBest: { tr: 'En iyi günlük skor', ar: 'أفضل نتيجة يومية' },
  rubric: { tr: 'Puanlama adımları', ar: 'خطوات التصحيح' },
  partialCredit: { tr: 'Kısmi puan', ar: 'نقاط جزئية' },
  dneAnswer: { tr: 'Limit yok (DNE)', ar: 'النهاية غير موجودة' },
  intervalHint: { tr: 'Aralık yaz: [a,b] veya (a,b)', ar: 'اكتب المجال: [a,b] أو (a,b)' },
  topMisconception: { tr: 'En sık hatan', ar: 'خطؤك الأكثر تكرارا' },
  universes: { tr: 'Evrenler (Konular)', ar: 'العوالم (المواضيع)' },
  mat1: { tr: 'Matematik 1', ar: 'الرياضيات 1' },
  mat2: { tr: 'Matematik 2', ar: 'الرياضيات 2' },
} as const;

export type StringKey = keyof typeof STRINGS;
export function t(lang: Lang, key: StringKey): string {
  return STRINGS[key][lang];
}
export function reasonText(lang: Lang, reason: string): string {
  if (reason === 'missing-plus-c') return t(lang, 'reasonMissingPlusC');
  if (reason === 'c-not-constant') return t(lang, 'reasonCNotConstant');
  if (reason === 'missing-abs-log') return t(lang, 'reasonMissingAbsLog');
  if (reason === 'empty') return t(lang, 'reasonEmpty');
  if (reason.startsWith('parse') || reason.startsWith('unknown') || reason === 'not-an-expression' || reason === 'too-long' || reason === 'too-complex' || reason === 'too-deep' || reason.startsWith('parse'))
    return t(lang, 'reasonParse');
  return t(lang, 'reasonWrong');
}
