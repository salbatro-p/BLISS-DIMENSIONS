import { z } from 'zod';

export const ChoiceSchema = z.object({ tex: z.string(), correct: z.boolean() });
export const TrapSchema = z.object({
  linesTex: z.array(z.string()).min(3),
  bugLine: z.number().int().nonnegative(),
  explanationTr: z.string(),
  explanationAr: z.string(),
});
export const AnswerSchema = z.object({
  value: z.number().optional(),
  tolerance: z.number().optional(),
  expression: z.string().optional(),
  requiresAbsLog: z.boolean().optional(),
});
export const ProblemSchema = z.object({
  id: z.string(),
  course: z.enum(['mat1', 'mat2']),
  topic: z.string(),
  difficulty: z.number().int().min(1).max(3),
  type: z.enum(['mcq', 'numeric', 'expression', 'antiderivative']),
  promptTex: z.string(),
  promptTr: z.string(),
  promptAr: z.string(),
  choices: z.array(ChoiceSchema).optional(),
  answer: AnswerSchema.optional(),
  solutionStepsTr: z.array(z.string()),
  solutionStepsAr: z.array(z.string()),
  trap: TrapSchema.optional(),
}).passthrough();
export const BankSchema = z.object({ version: z.number(), problems: z.array(ProblemSchema) });

export type Problem = z.infer<typeof ProblemSchema>;
export type Lang = 'tr' | 'ar';

export const TOPICS: { id: string; course: 'mat1' | 'mat2'; tr: string; ar: string }[] = [
  { id: 'preliminaries', course: 'mat1', tr: 'Önbilgiler', ar: 'المعلومات الأولية' },
  { id: 'functions', course: 'mat1', tr: 'Fonksiyonlar', ar: 'الدوال' },
  { id: 'limits', course: 'mat1', tr: 'Limit', ar: 'النهايات' },
  { id: 'continuity', course: 'mat1', tr: 'Süreklilik', ar: 'الاتصال' },
  { id: 'derivative-definition', course: 'mat1', tr: 'Türev Tanımı', ar: 'تعريف المشتقة' },
  { id: 'derivative-rules', course: 'mat1', tr: 'Türev Kuralları', ar: 'قواعد الاشتقاق' },
  { id: 'implicit-parametric', course: 'mat1', tr: 'Kapalı ve Parametrik Türev', ar: 'الاشتقاق الضمني والوسيطي' },
  { id: 'lhopital', course: 'mat1', tr: "L'Hôpital Kuralı", ar: 'قاعدة لوبيتال' },
  { id: 'extrema-optimization', course: 'mat1', tr: 'Ekstremum ve Optimizasyon', ar: 'القيم القصوى والأمثلية' },
  { id: 'curve-sketching', course: 'mat1', tr: 'Eğri Çizimi', ar: 'رسم المنحنيات' },
  { id: 'indefinite-integrals', course: 'mat2', tr: 'Belirsiz İntegral', ar: 'التكامل غير المحدد' },
  { id: 'substitution-parts', course: 'mat2', tr: 'Değişken Değiştirme ve Kısmi İntegrasyon', ar: 'التعويض والتكامل بالأجزاء' },
  { id: 'rational-integrals', course: 'mat2', tr: 'Rasyonel Fonksiyonların İntegrali', ar: 'تكامل الدوال النسبية' },
  { id: 'trig-integrals', course: 'mat2', tr: 'Trigonometrik İntegraller', ar: 'التكاملات المثلثية' },
  { id: 'irrational-integrals', course: 'mat2', tr: 'İrrasyonel İntegraller', ar: 'تكامل الدوال غير النسبية' },
  { id: 'definite-integrals', course: 'mat2', tr: 'Belirli İntegral', ar: 'التكامل المحدد' },
  { id: 'integral-derivative-mvt', course: 'mat2', tr: 'İntegralin Türevi ve Ortalama Değer', ar: 'مشتقة التكامل والقيمة المتوسطة' },
  { id: 'area', course: 'mat2', tr: 'Alan Hesabı', ar: 'حساب المساحة' },
  { id: 'volume', course: 'mat2', tr: 'Hacim Hesabı', ar: 'حساب الحجم' },
  { id: 'arc-length-surface', course: 'mat2', tr: 'Yay Uzunluğu ve Yüzey Alanı', ar: 'طول القوس ومساحة السطح' },
  { id: 'improper-integrals', course: 'mat2', tr: 'Genelleştirilmiş İntegral', ar: 'التكامل المعمم' },
];
