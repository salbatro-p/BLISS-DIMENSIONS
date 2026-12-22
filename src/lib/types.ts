import { z } from 'zod';

export const TrapCategorySchema = z.enum([
  'sign', 'missing_chain_factor', 'substitution_factor',
  'extra_term', 'domain', 'constant',
]);
export type TrapCategory = z.infer<typeof TrapCategorySchema>;

export const ChoiceSchema = z.strictObject({ tex: z.string().min(1), correct: z.boolean() });
export const MethodOptionSchema = z.strictObject({
  id: z.string().min(1), tr: z.string().min(1), ar: z.string().min(1),
});
export const TrapSchema = z.strictObject({
  linesTex: z.array(z.string().min(1)).length(4),
  bugLine: z.number().int().min(0).max(3),
  explanationTr: z.string().min(1),
  explanationAr: z.string().min(1),
  category: TrapCategorySchema,
  reasonTr: z.string().min(1),
  reasonAr: z.string().min(1),
  validLinesTex: z.array(z.string().min(1)).length(3),
  wrongTex: z.string().min(1),
  correctTex: z.string().min(1),
});
export const IntervalSchema = z.strictObject({
  lo: z.number().nullable(), hi: z.number().nullable(),
  loOpen: z.boolean(), hiOpen: z.boolean(),
});
export type IntervalAnswer = z.infer<typeof IntervalSchema>;
export const AnswerSchema = z.strictObject({
  value: z.number().optional(),
  tolerance: z.number().positive().max(0.01).optional(),
  expression: z.string().min(1).optional(),
  requiresAbsLog: z.boolean().optional(),
  dne: z.boolean().optional(),
  interval: IntervalSchema.optional(),
});
export const CheckSchema = z.strictObject({
  kind: z.enum(['value', 'expression', 'expression_xy', 'set',
    'antiderivative', 'interval', 'dne']),
  expr: z.string().optional(),
  integrand: z.string().optional(),
  expected: z.string(),
  expectedTex: z.string(),
});
export const ProblemSchema = z.strictObject({
  id: z.string().regex(/^mat[12]-[a-z-]+-\d{2}$/),
  course: z.enum(['mat1', 'mat2']),
  topic: z.string(),
  difficulty: z.number().int().min(1).max(3),
  type: z.enum(['mcq', 'numeric', 'expression', 'antiderivative',
    'interval', 'scalar_or_dne']),
  promptTex: z.string().min(1),
  promptTr: z.string().min(1),
  promptAr: z.string().min(1),
  choices: z.array(ChoiceSchema).length(4).optional(),
  answer: AnswerSchema.optional(),
  solutionStepsTr: z.array(z.string().min(1)).min(2).max(4),
  solutionStepsAr: z.array(z.string().min(1)).min(2).max(4),
  trap: TrapSchema.optional(),
  check: CheckSchema,
  methodOptions: z.array(MethodOptionSchema).length(4),
  correctMethod: z.string().min(1),
  hintTr: z.string().min(1),
  hintAr: z.string().min(1),
  rubricStepsTr: z.array(z.string().min(1)).length(3),
  rubricStepsAr: z.array(z.string().min(1)).length(3),
  elo: z.number().int().min(800).max(1600),
  modeTags: z.array(z.enum(['storm', 'boss', 'grader', 'nemesis',
    'ironman', 'finisher'])).min(4),
  sampleComponents: z.array(z.strictObject({
    points: z.array(z.number()).min(1),
  })).min(2).optional(),
}).superRefine((p, ctx) => {
  if (!p.methodOptions.some((m) => m.id === p.correctMethod)) {
    ctx.addIssue({ code: 'custom', message: 'correctMethod not in methodOptions' });
  }
  const prefix = p.course === 'mat1' ? 'mat1-' : 'mat2-';
  if (!p.id.startsWith(prefix)) {
    ctx.addIssue({ code: 'custom', message: 'id/course prefix mismatch' });
  }
});
export const BankSchema = z.strictObject({
  version: z.literal(2),
  problems: z.array(ProblemSchema).min(168),
});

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
