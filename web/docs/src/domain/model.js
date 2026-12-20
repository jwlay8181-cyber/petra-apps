// نفس نموذج بيانات تطبيق الأندرويد (حتى النسخ الاحتياطية تنتقل بين الجهازين).
export const DOC_TYPES = {
  PASSPORT: 'جواز سفر', VISA: 'فيزا / سمة دخول', CONTRACT: 'عقد عمل', SPONSOR_ID: 'هوية الكفيل', RESIDENCE: 'إقامة',
  MEDICAL: 'فحص طبي', ENTRY_STAMP: 'ختم الدخول', PAGE: 'الصفحة الأصلية', PHOTO: 'صورة شخصية', OTHER: 'مستند آخر',
};
export const docTypeOf = (s) => (s && DOC_TYPES[String(s).trim().toUpperCase()] ? String(s).trim().toUpperCase() : 'OTHER');
export const STATUSES = ['NEW', 'VISA_PENDING', 'VISA_ISSUED', 'ARRIVED', 'WITH_SPONSOR', 'ENDED'];
export const STATUS_AR = { NEW: 'ملف جديد', VISA_PENDING: 'بانتظار الفيزا', VISA_ISSUED: 'الفيزا صدرت', ARRIVED: 'وصلت', WITH_SPONSOR: 'عند الكفيل', ENDED: 'انتهى العقد' };
export const statusOf = (s) => (STATUSES.includes(s) ? s : 'NEW');
export const SettingKeys = { ONBOARDED: 'onboarded', MANAGER: 'manager_name', COMPANY: 'company_name' };
export const DEFAULT_MANAGER = 'محمد فدعم العريض';
export const DEFAULT_COMPANY = 'أضواء البتراء';

export const newWorker = (o = {}) => ({
  id: 0, nameEn: '', nameAr: '', passportNo: '', nationality: '', birthDate: null, sex: null, passportExpiry: null, sponsorId: null,
  status: 'NEW', phone: '', notes: '', createdAt: Date.now(), birthPlace: '', passportIssue: null, entryDate: null, entryExpiry: null, entryPort: '', photo: '', ...o,
});
export const newSponsor = (o = {}) => ({ id: 0, nameAr: '', nameEn: '', nationalId: '', phone: '', address: '', notes: '', createdAt: Date.now(), ...o });
export const newDocument = (o = {}) => ({
  id: 0, type: 'OTHER', workerId: null, sponsorId: null, title: '', fileName: '', storedName: '', mime: 'application/pdf', pages: 1,
  number: '', issueDate: null, expiryDate: null, extracted: '', source: 'MANUAL', createdAt: Date.now(), ...o,
});
export const displayName = (w) => (w.nameAr || '').trim() || w.nameEn;
export const emptySnapshot = () => ({ workers: [], sponsors: [], documents: [], settings: {} });
