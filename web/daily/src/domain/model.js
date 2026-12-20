export const DEFAULT_MANAGER = 'محمد فدعم العريض';
export const DEFAULT_COMPANY = 'أضواء البتراء';

export const SettingKeys = {
  ONBOARDED: 'onboarded', MANAGER: 'manager_name', COMPANY: 'company_name',
  opening: (c) => `opening_${c}`,
};

// نفس تصنيفات تطبيق الأندرويد وبنفس الأرقام حتى تتطابق النسخ الاحتياطية
export const DEFAULT_CATEGORIES = [
  { id: 1, name: 'تنظيف يومي', kind: 'INCOME', icon: 'clean', sort: 1 },
  { id: 2, name: 'تنظيف شامل', kind: 'INCOME', icon: 'deep', sort: 2 },
  { id: 3, name: 'رعاية أطفال', kind: 'INCOME', icon: 'baby', sort: 3 },
  { id: 4, name: 'رعاية كبار السن', kind: 'INCOME', icon: 'elder', sort: 4 },
  { id: 5, name: 'غسيل وكوي', kind: 'INCOME', icon: 'iron', sort: 5 },
  { id: 6, name: 'أخرى', kind: 'INCOME', icon: 'other', sort: 6 },
  { id: 20, name: 'مواد تنظيف', kind: 'EXPENSE', icon: 'supplies', sort: 1 },
  { id: 21, name: 'أدوات ومعدات', kind: 'EXPENSE', icon: 'tools', sort: 2 },
  { id: 22, name: 'نقل وتكسي', kind: 'EXPENSE', icon: 'taxi', sort: 3 },
  { id: 23, name: 'أجور العاملات', kind: 'EXPENSE', icon: 'wages', sort: 4 },
  { id: 24, name: 'إيجار المكتب', kind: 'EXPENSE', icon: 'rent', sort: 5 },
  { id: 25, name: 'فواتير ونت', kind: 'EXPENSE', icon: 'bill', sort: 6 },
  { id: 26, name: 'إعلانات', kind: 'EXPENSE', icon: 'ads', sort: 7 },
  { id: 27, name: 'ضيافة وأكل', kind: 'EXPENSE', icon: 'food', sort: 8 },
  { id: 28, name: 'أخرى', kind: 'EXPENSE', icon: 'other', sort: 9 },
];

export function emptySnapshot() {
  return { workers: [], categories: DEFAULT_CATEGORIES.map((c) => ({ ...c })), txs: [], settings: {} };
}
