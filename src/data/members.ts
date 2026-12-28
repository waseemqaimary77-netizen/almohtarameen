export interface Member { id: string; name: string; title: string; bio: string; }

/** القائمة الرسمية الأولية. يعدّلها المشرف من لوحة الإدارة. */
export const seedMembers: Member[] = [
  { id: 'waseem', name: 'وسيم قيمري', title: 'الضفاوي', bio: '' },
  { id: 'anas', name: 'أنس أبو رميلة', title: '', bio: '' },
  { id: 'akram', name: 'أكرم عواد', title: 'صاحب الواد', bio: 'أقوى وأضخم أعضاء المجموعة.' },
  { id: 'omar', name: 'عمر سلهب', title: 'مهندس الحلول التقنية', bio: 'يحل مشاكل الكمبيوتر والهاتف والألعاب.' },
  { id: 'afifi', name: 'أحمد عفيفي', title: '', bio: '' },
  { id: 'ibrahim', name: 'إبراهيم رويدي', title: '', bio: '' },
  { id: 'munib', name: 'منيب', title: 'الشيخ', bio: '' },
  { id: 'amir', name: 'أمير اشتي', title: '', bio: '' },
  { id: 'majd', name: 'مجد نبهان', title: '', bio: '' },
  { id: 'taim', name: 'تيم شجاعية', title: '', bio: '' },
  { id: 'rouhi', name: 'روحي أبو هدوان', title: '', bio: '' },
  { id: 'hashem', name: 'أحمد هاشم', title: '', bio: '' },
  { id: 'bilal', name: 'بلال كرد', title: '', bio: '' },
  { id: 'yaman', name: 'يامن مصري', title: '', bio: '' },
  { id: 'naseem', name: 'نسيم دويك', title: '', bio: '' },
  { id: 'qais', name: 'قيس', title: '', bio: '' },
];
