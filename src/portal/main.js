import './portal.css';
import { createClient } from '@supabase/supabase-js';

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
const demo = import.meta.env.DEV && params.has('demo');

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

/* ------------------------------------------------------------------ copy */

const STRINGS = {
  ar: {
    'nav.home': 'الرئيسية', 'nav.logbooks': 'اللوجبوك', 'nav.specialties': 'التخصصات',
    'nav.admin': 'الإدارة', 'nav.account': 'حسابي', 'nav.lang': 'English',
    'auth.tagline': 'إرشاد سريري في مصر',
    'auth.signupTitle': 'ابدأ تدريبك',
    'auth.signupLede': 'سجّل بياناتك، ويصل طلبك إلى فريق mentoro للمراجعة، وبعد الموافقة يُفتح لك لوجبوك تخصصك.',
    'auth.loginTitle': 'أهلًا بعودتك',
    'auth.loginLede': 'سجّل دخولك لمتابعة عملك من حيث توقفت.',
    'field.name': 'الاسم بالكامل', 'field.namePh': 'الاسم كما هو في الكلية',
    'field.email': 'البريد الإلكتروني', 'field.phone': 'رقم الموبايل (واتساب)',
    'field.phoneHint': 'نستخدمه في التنبيهات فقط.', 'field.password': 'كلمة السر',
    'field.passwordPh': '8 حروف على الأقل', 'field.university': 'الجامعة',
    'field.universityPh': 'طب المنصورة', 'field.year': 'السنة الدراسية',
    'field.specialty': 'التخصص الذي تريد البدء به', 'field.specialtyPh': 'اختر التخصص',
    'field.specialtyHint': 'يمكنك طلب تخصص آخر لاحقًا من دون حساب جديد.',
    'year.4': 'سنة رابعة', 'year.5': 'سنة خامسة', 'year.6': 'سنة سادسة', 'year.7': 'امتياز',
    'consent': 'أوافق على عدم كتابة أي بيانات مرضى في اللوجبوك: بلا أسماء أو أرقام ملفات أو صور تكشف هوية المريض.',
    'auth.submitSignup': 'أرسل الطلب', 'auth.submitLogin': 'دخول',
    'auth.signupNote': 'سيصلك إشعار عند قبولك.',
    'auth.haveAccount': 'هل لديك حساب؟', 'auth.signIn': 'سجّل دخول',
    'auth.noAccount': 'تحتاج حسابًا؟', 'auth.createAccount': 'أنشئ حساب متدرب',
    'home.eyebrow': 'لوحتك التدريبية', 'home.hello': 'أهلًا، {name}',
    'home.ledeOpen': 'لديك {n} لوحات مفتوحة', 'home.ledePending': '، و{n} طلب قيد المراجعة',
    'home.ledeOpen1': 'لديك لوحة واحدة مفتوحة', 'home.ledePending1': '، وطلب واحد قيد المراجعة',
    'admin.yearLine': 'سنة {n}',
    'home.ledeAwaiting': 'وصل طلبك وهو قيد المراجعة.',
    'home.ledeEmpty': 'لا توجد لوحة مفتوحة بعد — اختر تخصصًا من الأسفل واطلب الوصول.',
    'home.leadTitle': 'لوحة {specialty}', 'home.leadDirect': 'تدريب فردي · متابعة فريق mentoro',
    'home.leadMentored': 'تدريب مع مرشد',
    'home.meter': '{done} بند في خطة المنهج · {sessions} تسجيل',
    'home.meterTotal': '{done} من {total} بندًا في خطة المنهج · {sessions}',
    'home.open': 'افتح اللوجبوك', 'home.specialties': 'التخصصات',
    'home.available': '{n} متاحة', 'home.rowOpen': 'مفتوحة · {n} تدريب',
    'home.rowPending': 'طلبك لدى فريق mentoro', 'home.rowLocked': 'يحتاج موافقة للفتح',
    'home.request': 'اطلب الوصول', 'home.caption': '{university} · سنة {year}',
    'chip.approved': 'معتمد', 'chip.open': 'مفتوح', 'chip.review': 'قيد المراجعة',
    'admin.eyebrow': 'لوحة الإدارة', 'admin.title': 'الطلبات',
    'admin.lede': 'كل طلب هنا ينتظر قرارك. الموافقة تفتح لوجبوك التخصص فورًا.',
    'admin.tabRequests': 'الطلبات · {n}', 'admin.tabTrainees': 'المتدربون · {n}',
    'admin.approve': 'الموافقة وفتح اللوجبوك', 'admin.reject': 'رفض',
    'admin.reviewCard': 'راجع بطاقة الجامعة', 'admin.closeCard': 'اقفل بطاقة الجامعة',
    'admin.viewImage': 'اعرض الصورة', 'admin.imageError': 'تعذّر فتح الصورة الآن.',
    'admin.imageHint': 'الرابط صالح 60 ثانية فقط ولا يُخزَّن.',
    'admin.university': 'الجامعة', 'admin.faculty': 'الكلية', 'admin.year': 'السنة',
    'admin.email': 'البريد', 'admin.notProvided': 'غير مذكورة',
    'admin.noDocs': 'لا توجد مستندات جامعة مرفوعة على الحساب.',
    'card.title': 'بطاقة الجامعة',
    'card.lede': 'ارفع صورة بطاقة الكلية أو إيصال القيد. الملف خاص، ويشاهده فريق المراجعة فقط.',
    'card.choose': 'اختر صورة أو ملف PDF',
    'card.hint': 'JPG أو PNG أو PDF · 8 ميجابايت كحد أقصى',
    'card.uploading': 'جارٍ الرفع…',
    'card.uploaded': 'تم رفع البطاقة، وهي في انتظار المراجعة.',
    'card.badType': 'الملف يجب أن يكون صورة أو PDF.',
    'card.badSize': 'الملف أكبر من 8 ميجابايت.',
    'card.failed': 'تعذّر رفع الملف. جرّب مرة أخرى.',
    'card.verified': 'موثّقة',
    'logbooks.title': 'اللوجبوك',
    'logbooks.empty': 'لا توجد لوحة مفتوحة بعد. اطلب تخصصًا من صفحة التخصصات، ويُفتح لوجبوكه بعد الموافقة.',
    'logbooks.goSpecialties': 'اذهب إلى التخصصات',
    'specialties.title': 'التخصصات',
    'specialties.lede': 'كل تخصص وحالته: مفتوح، أو قيد المراجعة، أو يحتاج موافقة قبل فتح اللوجبوك.',
    'specialties.note': 'الموافقة تفتح لوجبوك التخصص كاملًا، ويمكنك طلب تخصص آخر في أي وقت.',
    'account.title': 'حسابي',
    'account.role': 'الدور',
    'account.roleAdmin': 'مدير المنصة',
    'account.roleTrainee': 'متدرب',
    'account.study': 'الدراسة',
    'account.signOutLede': 'تسجيل الخروج ينهي الجلسة على هذا الجهاز، ويحتاج تسجيل الدخول مرة أخرى.',
    'account.signOut': 'تسجيل الخروج',
    'account.signOutConfirm': 'تسجيل الخروج من هذا الجهاز؟',
    'admin.incomplete': 'بيانات الجامعة غير مكتملة',
    'admin.emptyQueue': 'لا توجد طلبات جديدة الآن.', 'admin.emptyTrainees': 'لا يوجد متدربون معتمدون بعد.',
    'admin.revoke': 'إلغاء الوصول',
    'admin.revokeConfirm': 'إلغاء وصول المتدرب؟ تبقى بياناته محفوظة ويصبح اللوجبوك للقراءة فقط.',
    'admin.approved': 'تمت الموافقة، وفُتح اللوجبوك للمتدرب.', 'admin.rejected': 'تم الرفض.',
    'admin.revoked': 'تم إلغاء الوصول.', 'admin.decideError': 'لم يُحفظ القرار، حاول مرة أخرى.',
    'admin.revokeError': 'تعذّر إلغاء الوصول الآن.',
    'admin.rejectReasonPrompt': 'سبب الرفض (سيظهر للمتدرب):',
    'admin.rejectReasonRequired': 'اكتب سبب الرفض أولًا حتى يراه المتدرب.',
    'admin.afterSpecialty': '{specialty} · {when}',
    'time.now': 'الآن', 'time.minutes': 'من {n} دقيقة', 'time.hours': 'من {n} ساعة', 'time.days': 'من {n} يوم',
    'msg.requestSent': 'أُرسل طلبك إلى فريق mentoro. بعد قبولك يُفتح اللوجبوك هنا.',
    'msg.signupDone': 'وصل طلبك. بعد قبولك يُفتح هنا لوجبوك تخصصك.',
    'msg.confirmEmail': 'أرسلنا إليك بريد تأكيد. افتحه ثم سجّل دخولك.',
    'msg.signupError': 'حدثت مشكلة، حاول مرة أخرى.',
    'msg.loginError': 'البريد الإلكتروني أو كلمة المرور غير صحيح.',
    'msg.requestError': 'تعذّر إرسال الطلب الآن.',
    'msg.connection': 'إعدادات الاتصال بالخادم غير موجودة.',
    'msg.popup': 'منع المتصفح فتح النافذة. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.',
    'msg.notWired': 'هذا اللوجبوك غير مرتبط بتشغيل بعد.',
    'msg.saveFailed': 'تعذّر الحفظ.', 'msg.saveConflict': 'تغيّر اللوجبوك في نافذة أخرى. أغلق النافذة وافتحه من جديد.',
    'msg.loadFailed': 'تعذّر تحميل اللوجبوك.',
    'doc.UNIVERSITY_ID': 'بطاقة جامعية', 'doc.STUDENT_CARD': 'كارنيه الكلية', 'doc.TRANSCRIPT': 'بيان درجات',
    'doc.ENROLLMENT_PROOF': 'إثبات قيد', 'doc.NATIONAL_ID': 'بطاقة رقم قومي', 'doc.OTHER': 'مستند آخر',
    'docStatus.PENDING': 'قيد المراجعة', 'docStatus.APPROVED': 'مقبول', 'docStatus.REJECTED': 'مرفوض',
    'doc.default': 'مستند', 'docStatus.default': 'قيد المراجعة',
    'field.faculty': 'الكلية', 'field.facultyPh': 'كلية الطب',
    'field.phonePh': '01xxxxxxxxx', 'field.phoneInvalid': 'اكتب رقم موبايل مصري صحيح، مثل 01012345678.',
    'msg.emailTaken': 'هذا البريد مسجل بالفعل. سجّل الدخول بدل إنشاء حساب جديد.',
    'msg.network': 'تعذّر الوصول إلى الخادم. تحقق من الاتصال وحاول مرة أخرى.',
    'msg.notTrainee': 'الحساب غير مهيأ كحساب متدرب بعد. سجّل الخروج ثم الدخول مرة أخرى.',
    'msg.alreadyHasAccess': 'لديك وصول إلى هذا التخصص بالفعل.',
    'msg.specialtyUnavailable': 'هذا التخصص غير متاح الآن. اختر تخصصًا آخر أو حاول لاحقًا.',
    'msg.profileIncomplete': 'أكمل اسمك وجامعتك وكليتك وسنتك الدراسية.',
    'msg.profileNotSaved': 'أُنشئ حسابك، لكن بيانات الجامعة لم تُحفظ. أرسلها لفريق mentoro على واتساب.',
    'msg.phoneNotSaved': 'تم إنشاء حسابك، لكن رقم الموبايل لم يُحفظ. أرسله لفريق mentoro على واتساب.',
    'msg.uploadFailed': 'تعذّر رفع الملف. جرّب صورة أصغر أو صيغة أخرى.',
    'admin.noTemplate': 'لوجبوك هذا التخصص لم يُنشر بعد، فلا يمكن فتحه للمتدرب. انشر نسخة المنهج أولًا.',
    'admin.alreadyDecided': 'هذا الطلب تمت معالجته بالفعل. حدّث الصفحة.',
    'admin.reRequest': 'طلب متكرر — رُفض سابقًا',
    'admin.phone': 'واتساب',
    'home.rowRejected': 'رُفض طلبك',
    'home.reRequest': 'اطلب مرة أخرى',
    'home.reRequestConfirm': 'رُفض طلبك سابقًا في هذا التخصص. إرسال طلب جديد؟',
    'home.rejectedNote': 'سبب الرفض: {note}',
    'home.rejectedNoNote': 'لم يُذكر سبب.',
    'home.meter': '{done} في خطة المنهج · {sessions}',
    'home.rowOpen': 'مفتوحة · {n}',
    'home.available': '{n}',
    'home.ledeRefused': 'طلبك لم يُقبل. السبب ظاهر أسفل الصفحة، ويمكنك إرسال طلب جديد.',
    'msg.specialtiesUnavailable': 'تعذّر تحميل قائمة التخصصات. اسحب لأسفل لتحديث الصفحة.'
  },
  en: {
    'nav.home': 'Home', 'nav.logbooks': 'Logbooks', 'nav.specialties': 'Specialties',
    'nav.admin': 'Admin', 'nav.account': 'Account', 'nav.lang': 'العربية',
    'auth.tagline': 'Clinical mentorship in Egypt',
    'auth.signupTitle': 'Start your training',
    'auth.signupLede': 'Register your details. The mentoro team reviews your request, and your specialty logbook opens once you are approved.',
    'auth.loginTitle': 'Welcome back',
    'auth.loginLede': 'Sign in to pick up where you left off.',
    'field.name': 'Full name', 'field.namePh': 'As it appears at your faculty',
    'field.email': 'Email', 'field.phone': 'Mobile (WhatsApp)',
    'field.phoneHint': 'Used for notifications only.', 'field.password': 'Password',
    'field.passwordPh': 'At least 8 characters', 'field.university': 'University',
    'field.universityPh': 'Mansoura Medicine', 'field.year': 'Year of study',
    'field.specialty': 'Specialty to start with', 'field.specialtyPh': 'Choose a specialty',
    'field.specialtyHint': 'You can request another specialty later without a new account.',
    'year.4': 'Fourth year', 'year.5': 'Fifth year', 'year.6': 'Sixth year', 'year.7': 'Intern',
    'consent': 'I agree that no patient data goes into the logbook: no names, file numbers, or identifying photos.',
    'auth.submitSignup': 'Send request', 'auth.submitLogin': 'Sign in',
    'auth.signupNote': 'You will get a notification once you are approved.',
    'auth.haveAccount': 'Already have an account?', 'auth.signIn': 'Sign in',
    'auth.noAccount': 'Need an account?', 'auth.createAccount': 'Create a trainee account',
    'home.eyebrow': 'Your training board', 'home.hello': 'Hello, {name}',
    'home.ledeOpen': 'You have {n} open logbooks', 'home.ledePending': ', and {n} requests awaiting review',
    'home.ledeOpen1': 'You have 1 open logbook', 'home.ledePending1': ', and 1 request awaiting review',
    'admin.yearLine': 'year {n}',
    'home.ledeAwaiting': 'Your request is in and awaiting review.',
    'home.ledeEmpty': 'No open logbook yet. Pick a specialty below and request access.',
    'home.leadTitle': '{specialty} logbook', 'home.leadDirect': 'Individual training · mentoro follow-up',
    'home.leadMentored': 'Training with a mentor',
    'home.meter': '{done} curriculum items · {sessions} entries',
    'home.meterTotal': '{done} of {total} curriculum items · {sessions}',
    'home.open': 'Open the logbook', 'home.specialties': 'Specialties',
    'home.available': '{n} available', 'home.rowOpen': 'Open · {n} training',
    'home.rowPending': 'Your request is with the mentoro team', 'home.rowLocked': 'Needs approval to open',
    'home.request': 'Request access', 'home.caption': '{university} · year {year}',
    'chip.approved': 'Approved', 'chip.open': 'Open', 'chip.review': 'Under review',
    'admin.eyebrow': 'Admin', 'admin.title': 'Requests',
    'admin.lede': 'Everyone here is waiting on your decision. Approval opens the specialty logbook immediately.',
    'admin.tabRequests': 'Requests · {n}', 'admin.tabTrainees': 'Trainees · {n}',
    'admin.approve': 'Approve and open the logbook', 'admin.reject': 'Reject',
    'admin.reviewCard': 'Review university card', 'admin.closeCard': 'Close university card',
    'admin.viewImage': 'View image', 'admin.imageError': 'Could not open the image right now.',
    'admin.imageHint': 'The link is valid for 60 seconds and is never stored.',
    'admin.university': 'University', 'admin.faculty': 'Faculty', 'admin.year': 'Year',
    'admin.email': 'Email', 'admin.notProvided': 'Not provided',
    'admin.noDocs': 'No university documents uploaded on this account.',
    'card.title': 'University card',
    'card.lede': 'Upload a photo of your faculty card or enrolment letter. The file stays private and only the review team sees it.',
    'card.choose': 'Choose an image or PDF',
    'card.hint': 'JPG, PNG or PDF · 8 MB maximum',
    'card.uploading': 'Uploading…',
    'card.uploaded': 'Card uploaded and waiting for review.',
    'card.badType': 'The file must be an image or a PDF.',
    'card.badSize': 'The file is larger than 8 MB.',
    'card.failed': 'The upload failed. Try again.',
    'card.verified': 'Verified',
    'logbooks.title': 'Logbooks',
    'logbooks.empty': 'No logbook is open yet. Request a specialty from the Specialties page and its logbook opens once you are approved.',
    'logbooks.goSpecialties': 'Go to Specialties',
    'specialties.title': 'Specialties',
    'specialties.lede': 'Every specialty and where it stands: open, under review, or waiting for approval before its logbook opens.',
    'specialties.note': 'Approval opens the whole specialty logbook. You can request another specialty at any time.',
    'account.title': 'Account',
    'account.role': 'Role',
    'account.roleAdmin': 'Platform admin',
    'account.roleTrainee': 'Trainee',
    'account.study': 'Study',
    'account.signOutLede': 'Signing out ends the session on this device, and you will have to sign in again.',
    'account.signOut': 'Sign out',
    'account.signOutConfirm': 'Sign out of this device?',
    'admin.incomplete': 'University details incomplete',
    'admin.emptyQueue': 'No new requests right now.', 'admin.emptyTrainees': 'No approved trainees yet.',
    'admin.revoke': 'Revoke access',
    'admin.revokeConfirm': 'Revoke this trainee? Their data is kept and the logbook becomes read-only.',
    'admin.approved': 'Approved. The logbook opened for the trainee.', 'admin.rejected': 'Rejected.',
    'admin.revoked': 'Access revoked.', 'admin.decideError': 'The decision did not save. Try again.',
    'admin.revokeError': 'Could not revoke access right now.',
    'admin.rejectReasonPrompt': 'Reason for rejection (the trainee will see it):',
    'admin.rejectReasonRequired': 'Write a reason first so the trainee sees it.',
    'admin.afterSpecialty': '{specialty} · {when}',
    'time.now': 'just now', 'time.minutes': '{n} min ago', 'time.hours': '{n} h ago', 'time.days': '{n} d ago',
    'msg.requestSent': 'Your request went to the mentoro team. The logbook opens here once you are approved.',
    'msg.signupDone': 'Your request is in. Your specialty logbook opens here once you are approved.',
    'msg.confirmEmail': 'We sent a confirmation email. Open it, then sign in.',
    'msg.signupError': 'Something went wrong. Try again.',
    'msg.loginError': 'That email or password is not right.',
    'msg.requestError': 'Could not send the request right now.',
    'msg.connection': 'Server connection settings are missing.',
    'msg.popup': 'The browser blocked the window. Allow pop-ups and try again.',
    'msg.notWired': 'This logbook is not wired to a runtime yet.',
    'msg.saveFailed': 'Saving failed.', 'msg.saveConflict': 'The logbook changed in another tab. Close it and open it again.',
    'msg.loadFailed': 'Could not load the logbook.',
    'doc.UNIVERSITY_ID': 'University ID', 'doc.STUDENT_CARD': 'Student card', 'doc.TRANSCRIPT': 'Transcript',
    'doc.ENROLLMENT_PROOF': 'Enrollment proof', 'doc.NATIONAL_ID': 'National ID', 'doc.OTHER': 'Other document',
    'docStatus.PENDING': 'Under review', 'docStatus.APPROVED': 'Accepted', 'docStatus.REJECTED': 'Rejected',
    'doc.default': 'Document', 'docStatus.default': 'Under review',
    'field.faculty': 'Faculty', 'field.facultyPh': 'Faculty of Medicine',
    'field.phonePh': '01xxxxxxxxx', 'field.phoneInvalid': 'Enter a valid Egyptian mobile number, like 01012345678.',
    'msg.emailTaken': 'That email already has an account. Sign in instead.',
    'msg.network': 'Could not reach the server. Check your connection and try again.',
    'msg.notTrainee': 'This account is not set up as a trainee yet. Sign out and sign in again.',
    'msg.alreadyHasAccess': 'You already have access to this specialty.',
    'msg.specialtyUnavailable': 'This specialty is not available right now. Pick another or try later.',
    'msg.profileIncomplete': 'Complete your name, university, faculty and year of study.',
    'msg.profileNotSaved': 'Your account was created, but your university details were not saved. Send them to the mentoro team on WhatsApp.',
    'msg.phoneNotSaved': 'Your account was created, but your mobile number was not saved. Send it to the mentoro team on WhatsApp.',
    'msg.uploadFailed': 'The upload failed. Try a smaller image or another format.',
    'admin.noTemplate': 'This specialty has no published logbook yet, so it cannot be opened for the trainee. Publish its template version first.',
    'admin.alreadyDecided': 'This request was already handled. Refresh the page.',
    'admin.reRequest': 'Repeat request - refused before',
    'admin.phone': 'WhatsApp',
    'home.rowRejected': 'Your request was refused',
    'home.reRequest': 'Request again',
    'home.reRequestConfirm': 'Your earlier request for this specialty was refused. Send a new one?',
    'home.rejectedNote': 'Reason: {note}',
    'home.rejectedNoNote': 'No reason was given.',
    'home.meter': '{done} curriculum · {sessions}',
    'home.rowOpen': 'Open · {n}',
    'home.available': '{n}',
    'home.ledeRefused': 'Your request was refused. The reason is shown below, and you can send a new one.',
    'msg.specialtiesUnavailable': 'The specialty list did not load. Pull down to refresh the page.'
  }
};

const LANG_KEY = 'mentoro.portal.lang';
const state = {
  lang: 'ar',
  user: null,
  profile: null,
  isAdmin: false,
  route: 'signup',
  specialties: [],
  access: [],
  trainings: [],
  queue: [],
  documents: [],
  adminTab: 'queue',
  publishable: null,
  notice: null
};

function t(key, vars) {
  const table = STRINGS[state.lang] || STRINGS.ar;
  let text = table[key] ?? STRINGS.ar[key] ?? key;
  if (vars) text = text.replace(/\{(\w+)\}/g, (match, name) => (vars[name] ?? match));
  return text;
}

const esc = (value = '') => String(value).replace(/[&<>"']/g, (char) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
}[char]));
// Latin digits in both languages: Arabic-Indic five and zero are hard to tell apart at 11px.
const num = (value) => new Intl.NumberFormat('en-US').format(Number(value) || 0);
const relativeTime = (iso) => {
  if (!iso) return '';
  const diff = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return t('time.now');
  if (diff < 3600) return countPhrase('minutes', Math.round(diff / 60));
  if (diff < 86400) return countPhrase('hours', Math.round(diff / 3600));
  return countPhrase('days', Math.round(diff / 86400));
};
const initial = (name = '') => {
  const trimmed = String(name).trim();
  return trimmed.replace(/^ال/, '')[0] || trimmed[0] || 'م';
};

function applyLang() {
  document.documentElement.lang = state.lang;
  document.documentElement.dir = state.lang === 'ar' ? 'rtl' : 'ltr';
}
function setLang(lang) {
  state.lang = lang === 'en' ? 'en' : 'ar';
  try { localStorage.setItem(LANG_KEY, state.lang); } catch (error) { /* private mode */ }
  applyLang();
  render();
}
// The notice lives in a fixed slot above the tab bar, so a message is always where the
// thumb is - never 300px below the button that produced it. Every failure paints here.
let noticeToken = 0;
function notice(text, kind = 'info') {
  state.notice = text ? { text, kind } : null;
  paintNotice();
}
function paintNotice() {
  const slot = document.querySelector('#toast');
  if (!slot) return;
  slot.innerHTML = state.notice
    ? `<p class="notice notice--${state.notice.kind}" role="status">${esc(state.notice.text)}</p>`
    : '';
  const token = ++noticeToken;
  if (state.notice && state.notice.kind === 'ok') {
    setTimeout(() => {
      if (token !== noticeToken) return;
      state.notice = null;
      paintNotice();
    }, 6000);
  }
}
// Kept so the auth and home screens read the same as before; the toast slot renders it.
function noticeMarkup() { return ''; }

// Arabic and English counts are not "number + noun". 0, 1, 2, 3-10 and 11+ each take a
// different form, so every count the portal prints goes through here.
const COUNT_FORMS = {
  ar: {
    logbooks: ['لا توجد لوحات مفتوحة', 'لوحة واحدة مفتوحة', 'لوحتان مفتوحتان', '{n} لوحات مفتوحة', '{n} لوحة مفتوحة'],
    requests: ['لا طلبات قيد المراجعة', 'طلب واحد قيد المراجعة', 'طلبان قيد المراجعة', '{n} طلبات قيد المراجعة', '{n} طلبًا قيد المراجعة'],
    entries: ['لا تسجيلات', 'تسجيل واحد', 'تسجيلان', '{n} تسجيلات', '{n} تسجيلًا'],
    items: ['لا بنود', 'بند واحد', 'بندان', '{n} بنود', '{n} بندًا'],
    trainings: ['لا تدريبات', 'تدريب واحد', 'تدريبان', '{n} تدريبات', '{n} تدريبًا'],
    specialties: ['لا تخصصات', 'تخصص واحد', 'تخصصان', '{n} تخصصات', '{n} تخصصًا'],
    minutes: ['الآن', 'من دقيقة', 'من دقيقتين', 'من {n} دقائق', 'من {n} دقيقة'],
    hours: ['الآن', 'من ساعة', 'من ساعتين', 'من {n} ساعات', 'من {n} ساعة'],
    days: ['الآن', 'من يوم', 'من يومين', 'من {n} أيام', 'من {n} يوم']
  },
  en: {
    logbooks: ['no open logbooks', '1 open logbook', '2 open logbooks', '{n} open logbooks', '{n} open logbooks'],
    requests: ['no requests awaiting review', '1 request awaiting review', '2 requests awaiting review', '{n} requests awaiting review', '{n} requests awaiting review'],
    entries: ['0 entries', '1 entry', '2 entries', '{n} entries', '{n} entries'],
    items: ['0 curriculum items', '1 curriculum item', '2 curriculum items', '{n} curriculum items', '{n} curriculum items'],
    trainings: ['0 trainings', '1 training', '2 trainings', '{n} trainings', '{n} trainings'],
    specialties: ['0 specialties', '1 specialty', '2 specialties', '{n} specialties', '{n} specialties'],
    minutes: ['just now', '1 min ago', '2 min ago', '{n} min ago', '{n} min ago'],
    hours: ['just now', '1 h ago', '2 h ago', '{n} h ago', '{n} h ago'],
    days: ['just now', '1 d ago', '2 d ago', '{n} d ago', '{n} d ago']
  }
};
function countPhrase(kind, value) {
  const n = Number(value) || 0;
  const forms = (COUNT_FORMS[state.lang] || COUNT_FORMS.ar)[kind] || COUNT_FORMS.ar[kind];
  const index = n === 0 ? 0 : n === 1 ? 1 : n === 2 ? 2 : n <= 10 ? 3 : 4;
  return String(forms[index]).replace('{n}', num(n));
}

// One place that turns a provider failure into Arabic the user can act on. Raw strings
// such as "Invalid login credentials", "Failed to fetch" or an RPC's English refusal
// never reach the screen; the class of failure decides the sentence.
function friendlyError(error, fallbackKey) {
  const message = String((error && error.message) || '');
  const code = String((error && (error.code || error.status)) || '');
  if (/user_already_exists|already registered|already been registered/i.test(message) || code === '422') return t('msg.emailTaken');
  if (/invalid login credentials|invalid_grant|invalid email or password/i.test(message)) return t('msg.loginError');
  if (/failed to fetch|networkerror|load failed|network request failed|aborted/i.test(message)) return t('msg.network');
  if (/no published logbook/i.test(message)) return t('admin.noTemplate');
  if (/already been decided/i.test(message)) return t('admin.alreadyDecided');
  if (/already have access/i.test(message)) return t('msg.alreadyHasAccess');
  if (/only an active trainee|active trainee session required/i.test(message)) return t('msg.notTrainee');
  if (/not available|no longer available/i.test(message)) return t('msg.specialtyUnavailable');
  if (/complete your name/i.test(message)) return t('msg.profileIncomplete');
  return t(fallbackKey);
}

function shell(body, { tabbar = null } = {}) {
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <div class="topbar-in">
          <a class="brand" href="./portal.html" aria-label="mentoro"><img src="/mentoro_lockup.png" alt="mentoro"></a>
          <div class="topbar-right">
            <button class="lang-btn" type="button" id="lang-toggle" aria-label="${esc(t('nav.lang'))}">${esc(t('nav.lang'))}</button>
            ${state.user ? `<span class="avatar">${esc(initial(state.profile?.full_name || state.user.email))}</span>` : ''}
          </div>
        </div>
      </header>
      <main>${body}</main>
      ${tabbar || ''}
      <div class="toast-slot" id="toast" aria-live="polite"></div>
    </div>`;
  document.querySelector('#lang-toggle')?.addEventListener('click', () => {
    setLang(state.lang === 'ar' ? 'en' : 'ar');
  });
  paintNotice();
}

function render() {
  applyLang();
  if (state.route === 'signup') return renderSignup('signup');
  if (state.route === 'login') return renderSignup('login');
  // An admin has no trainee dashboard: their own trainee rows are not what they came for.
  if (state.isAdmin) return state.route === 'account' ? renderAccount() : renderAdmin();
  if (state.route === 'logbooks') return renderLogbooks();
  if (state.route === 'specialties') return renderSpecialties();
  if (state.route === 'account') return renderAccount();
  if (state.route === 'admin') return renderHome();
  return renderHome();
}

/* --------------------------------------------------------------- auth */

function renderSignup(mode = 'signup') {
  const nextRoute = mode === 'login' ? 'login' : 'signup';
  if (state.route !== nextRoute) state.notice = null;
  state.route = nextRoute;
  const isSignup = mode === 'signup';
  shell(`
    <div class="auth-head">
      <p class="eyebrow">${esc(t('auth.tagline'))}</p>
      <h1>${esc(isSignup ? t('auth.signupTitle') : t('auth.loginTitle'))}</h1>
      <p>${esc(isSignup ? t('auth.signupLede') : t('auth.loginLede'))}</p>
    </div>

    <div class="auth-body">
      <form class="form" id="auth-form">
        ${isSignup ? `
        <div class="field">
          <label for="full-name">${esc(t('field.name'))}</label>
          <input id="full-name" name="fullName" type="text" autocomplete="name" required placeholder="${esc(t('field.namePh'))}">
        </div>` : ''}
        <div class="field">
          <label for="email">${esc(t('field.email'))}</label>
          <input id="email" name="email" type="email" dir="ltr" autocomplete="email" required placeholder="name@gmail.com">
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="phone">${esc(t('field.phone'))}</label>
          <input id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="11" placeholder="${esc(t('field.phonePh'))}">
          <span class="hint">${esc(t('field.phoneHint'))}</span>
        </div>` : ''}
        <div class="field">
          <label for="password">${esc(t('field.password'))}</label>
          <input id="password" name="password" type="password" dir="ltr" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required minlength="8" placeholder="${esc(t('field.passwordPh'))}">
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="university">${esc(t('field.university'))}</label>
          <input id="university" name="university" type="text" required placeholder="${esc(t('field.universityPh'))}">
        </div>
        <div class="field">
          <label for="faculty">${esc(t('field.faculty'))}</label>
          <input id="faculty" name="faculty" type="text" required placeholder="${esc(t('field.facultyPh'))}">
        </div>
        <div class="field">
          <label for="year">${esc(t('field.year'))}</label>
          <select id="year" name="year">
            <option value="4">${esc(t('year.4'))}</option>
            <option value="5" selected>${esc(t('year.5'))}</option>
            <option value="6">${esc(t('year.6'))}</option>
            <option value="7">${esc(t('year.7'))}</option>
          </select>
        </div>
        <div class="field">
          <label for="specialty">${esc(t('field.specialty'))}</label>
          <select id="specialty" name="specialty" required>
            <option value="">${esc(t('field.specialtyPh'))}</option>
            ${state.specialties.map((item) => `<option value="${esc(item.id)}">${esc(specialtyName(item))}</option>`).join('')}
          </select>
          <span class="hint">${esc(t('field.specialtyHint'))}</span>
        </div>
        <label class="check">
          <input type="checkbox" required checked>
          <span>${esc(t('consent'))}</span>
        </label>` : ''}
        <button class="btn btn-primary btn-block" type="submit">${esc(isSignup ? t('auth.submitSignup') : t('auth.submitLogin'))}</button>
        <p class="form-note">${esc(isSignup ? t('auth.signupNote') : '')}</p>
      </form>
      ${noticeMarkup()}
    </div>

    <p class="auth-foot">${isSignup
      ? `${esc(t('auth.haveAccount'))} <button type="button" id="to-login">${esc(t('auth.signIn'))}</button>`
      : `${esc(t('auth.noAccount'))} <button type="button" id="to-signup">${esc(t('auth.createAccount'))}</button>`}</p>
  `);

  document.querySelector('#to-login')?.addEventListener('click', () => renderSignup('login'));
  document.querySelector('#to-signup')?.addEventListener('click', () => renderSignup('signup'));
  document.querySelector('#auth-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    isSignup ? handleSignup(event.target) : handleLogin(event.target);
  });
}

async function handleSignup(form) {
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const fullName = String(data.get('fullName') || '').trim();
  const email = String(data.get('email') || '').trim();
  const phone = String(data.get('phone') || '').trim();
  const password = String(data.get('password') || '');
  const university = String(data.get('university') || '').trim();
  const faculty = String(data.get('faculty') || '').trim();
  const year = Number(data.get('year') || 0) || null;
  const specialtyId = String(data.get('specialty') || '');
  button.disabled = true;
  notice(null);
  let profileSaved = true;
  try {
    if (demo) { notice(t('msg.signupDone'), 'ok'); renderSignup('signup'); return; }
    if (!supabase) throw new Error(t('msg.connection'));
    if (phone && !/^01[0-9]{9}$/.test(phone)) {
      notice(t('field.phoneInvalid'), 'error');
      return;
    }
    const { data: created, error } = await supabase.auth.signUp({
      email, password, options: { data: { full_name: fullName } }
    });
    if (error) throw error;
    if (!created.session) {
      notice(t('msg.confirmEmail'), 'ok');
      renderSignup('login');
      return;
    }
    const provisioned = await supabase.rpc('provision_current_trainee', { p_full_name: fullName });
    if (provisioned.error) throw provisioned.error;
    // The profile goes through the trainee RPC, which is the only supported write path:
    // the table is read-only to the browser, so the old direct upsert failed with a 403
    // and left university and year NULL without telling anybody.
    const saved = await supabase.rpc('update_current_trainee_profile', {
      p_full_name: fullName,
      p_university_name: university,
      p_faculty_name: faculty,
      p_year_of_study: year
    });
    if (saved.error) {
      profileSaved = false;
      notice(t('msg.profileNotSaved'), 'error');
    }
    if (phone) {
      // Optional: the number is only used by the review team to reach the trainee.
      const contact = await supabase.rpc('set_my_contact_phone', { p_phone: phone });
      if (contact.error) {
        profileSaved = false;
        notice(friendlyError(contact.error, 'msg.phoneNotSaved'), 'error');
      }
    }
    if (specialtyId) {
      const request = await supabase.rpc('request_specialty_access', { p_specialty_id: specialtyId, p_note: null });
      if (request.error) notice(friendlyError(request.error, 'msg.requestError'), 'error');
    }
    if (profileSaved && !state.notice) notice(t('msg.signupDone'), 'ok');
    await boot();
  } catch (error) {
    notice(friendlyError(error, 'msg.signupError'), 'error');
  } finally {
    button.disabled = false;
  }
}

async function handleLogin(form) {
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  button.disabled = true;
  notice(null);
  try {
    if (demo) { await boot(); return; }
    if (!supabase) throw new Error(t('msg.connection'));
    const { error } = await supabase.auth.signInWithPassword({
      email: String(data.get('email') || '').trim(),
      password: String(data.get('password') || '')
    });
    if (error) throw error;
    await boot();
  } catch (error) {
    notice(friendlyError(error, 'msg.loginError'), 'error');
  } finally {
    button.disabled = false;
  }
}

/* --------------------------------------------------------------- trainee */

const specialtyName = (item) => (state.lang === 'en'
  ? (item.name_en || item.name_ar || '')
  : (item.name_ar || item.name_en || ''));

// Icons are drawn, not glyphs: at 24px a text character reads as a smudge.
const ICON = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.6 12 3.5l8.5 7.1"/><path d="M5.8 9.6V20h12.4V9.6"/><path d="M10 20v-5.2h4V20"/></svg>',
  admin: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M8 8.5h8"/><path d="M8 12.5h8"/><path d="M8 16.5h5"/></svg>',
  logbooks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5H18a1.5 1.5 0 0 1 1.5 1.5v15H6.5A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 3.5Z"/><path d="M8.5 3.5v16"/><path d="M12 8h4.5"/><path d="M12 11.5h4.5"/></svg>',
  specialties: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
  account: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/></svg>'
};

function tabbar(active) {
  const items = state.isAdmin
    ? [
        { key: 'admin', label: t('nav.admin'), icon: ICON.admin },
        { key: 'account', label: t('nav.account'), icon: ICON.account }
      ]
    : [
        { key: 'home', label: t('nav.home'), icon: ICON.home },
        { key: 'logbooks', label: t('nav.logbooks'), icon: ICON.logbooks },
        { key: 'specialties', label: t('nav.specialties'), icon: ICON.specialties },
        { key: 'account', label: t('nav.account'), icon: ICON.account }
      ];
  return `<nav class="tabbar">
    ${items.map((item) => `<a class="${active === item.key ? 'is-active' : ''}" href="#${item.key}" data-go="${item.key}"><span class="ic">${item.icon}</span>${esc(item.label)}</a>`).join('')}
  </nav>`;
}

// The access table keeps every decision row, so a specialty asked for twice has two of
// them. Every screen prints the newest row per specialty, which is also what makes a
// stale rejection line disappear once the same specialty is pending or approved again.
function latestAccess() {
  const map = new Map();
  const stamp = (row) => new Date(row.decided_at || row.requested_at || 0).getTime();
  state.access.forEach((row) => {
    const previous = map.get(row.specialty_id);
    if (!previous || stamp(row) >= stamp(previous)) map.set(row.specialty_id, row);
  });
  return map;
}

const accessFor = (specialtyId) => latestAccess().get(specialtyId) || null;
const trainingFor = (specialtyId) => state.trainings.find((item) => item.specialty_id === specialtyId && ['CONFIRMED', 'ACTIVE'].includes(item.status)) || null;
function instanceOf(training) {
  const relation = training?.logbook_instances;
  return Array.isArray(relation) ? relation[0] : relation;
}
function htmlPathOf(training) {
  const versionRelation = instanceOf(training)?.logbook_template_versions;
  const version = Array.isArray(versionRelation) ? versionRelation[0] : versionRelation;
  return version?.template_definition?.html_path || '';
}

function meterBlock(summary, total) {
  const done = summary.roadmap_done || 0;
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : null;
  return `<div class="progress">
        <div class="track"><i style="width:${percent === null ? 0 : percent}%"></i></div>
        <div class="meter-meta">
          <span>${esc(total
            ? t('home.meterTotal', { done: num(done), total: num(total), sessions: countPhrase('entries', summary.sessions || 0) })
            : t('home.meter', { done: countPhrase('items', done), sessions: countPhrase('entries', summary.sessions || 0) }))}</span>
          ${percent === null ? '' : `<b>${num(percent)}%</b>`}
        </div>
      </div>`;
}

async function loadSummaries(trainings) {
  const summaries = {};
  if (demo) return summaries;
  await Promise.all(trainings.map(async (training) => {
    const instance = instanceOf(training);
    if (!instance) return;
    const { data } = await supabase.rpc('get_my_logbook_summary', { p_instance_id: instance.id });
    if (data) summaries[instance.id] = data;
  }));
  return summaries;
}

function bindOpenButtons() {
  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => openLogbook(button.dataset.open));
  });
}

function bindRequestButtons() {
  document.querySelectorAll('[data-request]').forEach((button) => {
    button.addEventListener('click', () => requestAccess(button.dataset.request, button, { repeat: button.dataset.repeat === '1' }));
  });
}

const openTrainingsOf = () => state.trainings.filter((item) => ['CONFIRMED', 'ACTIVE'].includes(item.status));

async function renderHome() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'home';
  const openTrainings = openTrainingsOf();
  const latest = [...latestAccess().values()];
  const pending = latest.filter((item) => item.status === 'REQUESTED');
  const rejected = latest.filter((item) => item.status === 'REJECTED' && !trainingFor(item.specialty_id));
  const lead = openTrainings[0] || null;
  const summaries = await loadSummaries(lead ? [lead] : []);
  const totals = lead && !demo ? await loadRoadmapTotals([lead]) : {};
  const leadSummary = lead ? summaries[instanceOf(lead)?.id] || { roadmap_done: 0, sessions: 0 } : null;
  const leadTotal = lead ? totals[instanceOf(lead)?.id] || 0 : 0;
  const firstName = (state.profile?.full_name || '').split(' ')[0] || (state.lang === 'ar' ? 'دكتور' : 'doctor');
  const approved = openTrainings.length > 0;
  const cardAccepted = state.documents.some((doc) => doc.status === 'APPROVED');

  shell(`
    <p class="eyebrow">${esc(t('home.eyebrow'))}</p>
    <h1 class="page">${esc(t('home.hello', { name: firstName }))}</h1>
    <p class="lede">${openTrainings.length
      ? `${esc(countPhrase('logbooks', openTrainings.length))}${pending.length ? '، و' + esc(countPhrase('requests', pending.length)) : ''}.`
      : esc(pending.length ? t('home.ledeAwaiting') : rejected.length ? t('home.ledeRefused') : t('home.ledeEmpty'))}</p>
    ${rejected.length ? `<div class="notice notice--error" style="margin-top:14px">${rejected.map((item) => `${esc(specialtyName(item.specialties || {}))}: ${esc(t('home.rowRejected'))}${item.decision_note ? ' — ' + esc(t('home.rejectedNote', { note: item.decision_note })) : ' — ' + esc(t('home.rejectedNoNote'))}`).join('<br>')}</div>` : ''}

    ${lead ? `
    <section class="card card--lead" style="margin-top:18px">
      <div class="row">
        <span class="chip chip--ok"><i class="dot"></i>${esc(t('chip.approved'))}</span>
        <span class="sub">${esc(relativeTime(leadSummary.updated_at || lead.starts_at))}</span>
      </div>
      <h2 style="margin-top:12px">${esc(t('home.leadTitle', { specialty: specialtyName(lead.specialties || {}) }))}</h2>
      <p class="sub">${esc(lead.kind === 'DIRECT' ? t('home.leadDirect') : t('home.leadMentored'))}</p>
      ${meterBlock(leadSummary, leadTotal)}
      <div class="actions">
        <button class="btn btn-primary btn-block" type="button" data-open="${esc(instanceOf(lead)?.id || '')}">${esc(t('home.open'))}</button>
      </div>
    </section>` : ''}

    ${approved
      ? (cardAccepted ? `<section class="card" style="margin-top:18px"><div class="row"><h2>${esc(t('card.title'))}</h2><span class="chip chip--ok"><i class="dot"></i>${esc(t('card.verified'))}</span></div></section>` : '')
      : `<section class="card" style="margin-top:18px">
      <h2>${esc(t('card.title'))}</h2>
      <p class="sub">${esc(t('card.lede'))}</p>
      ${state.documents.length
        ? `<ul class="doc-list">${state.documents.map((doc) => `<li><span>${esc(t(`doc.${doc.document_type}`) || t('doc.default'))}</span><span class="chip chip--${doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'red' : 'soft'}">${esc(t(`docStatus.${doc.status}`) || t('docStatus.default'))}</span></li>`).join('')}</ul>`
        : ''}
      <div class="actions">
        <label class="btn btn-ghost btn-sm" for="card-file">${esc(t('card.choose'))}</label>
        <input id="card-file" type="file" accept="image/jpeg,image/png,application/pdf" hidden />
      </div>
      <p class="hint">${esc(t('card.hint'))}</p>
    </section>`}

    <p class="caption">${esc(profileLine(state.profile))}</p>
  `, { tabbar: tabbar('home') });

  bindCommon();
  bindOpenButtons();
  const cardFile = document.querySelector('#card-file');
  if (cardFile) cardFile.addEventListener('change', () => uploadCard(cardFile.files && cardFile.files[0]));
}

// The logbook tab is its own screen: every open logbook with its place in the curriculum.
async function renderLogbooks() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'logbooks';
  const openTrainings = openTrainingsOf();
  const summaries = await loadSummaries(openTrainings);
  const totals = demo ? {} : await loadRoadmapTotals(openTrainings);
  const rows = openTrainings.map((training) => {
    const instance = instanceOf(training);
    const summary = summaries[instance?.id] || { roadmap_done: 0, sessions: 0 };
    const total = totals[instance?.id] || 0;
    return `<section class="card" style="margin-top:14px">
      <div class="row">
        <h2>${esc(t('home.leadTitle', { specialty: specialtyName(training.specialties || {}) }))}</h2>
        <span class="chip chip--ok"><i class="dot"></i>${esc(t('chip.approved'))}</span>
      </div>
      <p class="sub">${esc(training.kind === 'DIRECT' ? t('home.leadDirect') : t('home.leadMentored'))}</p>
      ${meterBlock(summary, total)}
      <div class="actions">
        <button class="btn btn-primary btn-block" type="button" data-open="${esc(instance?.id || '')}">${esc(t('home.open'))}</button>
      </div>
    </section>`;
  });
  shell(`
    <p class="eyebrow">${esc(t('nav.logbooks'))}</p>
    <h1 class="page">${esc(t('logbooks.title'))}</h1>
    <p class="lede">${esc(countPhrase('logbooks', openTrainings.length))}.</p>
    ${rows.join('') || `<section class="card" style="margin-top:14px">
      <p class="sub">${esc(t('logbooks.empty'))}</p>
      <div class="actions"><a class="btn btn-ghost btn-block" href="#specialties" data-go="specialties">${esc(t('logbooks.goSpecialties'))}</a></div>
    </section>`}
  `, { tabbar: tabbar('logbooks') });
  bindCommon();
  bindOpenButtons();
}

// The specialties tab is the catalogue: what is open, what is pending, what can be asked for.
async function renderSpecialties() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'specialties';
  const latest = latestAccess();
  shell(`
    <p class="eyebrow">${esc(t('nav.specialties'))}</p>
    <h1 class="page">${esc(t('specialties.title'))}</h1>
    <p class="lede">${esc(t('specialties.lede'))}</p>
    <div class="list" style="margin-top:14px">
      ${state.specialties.map((specialty) => {
        const training = trainingFor(specialty.id);
        const access = latest.get(specialty.id) || null;
        const name = specialtyName(specialty);
        if (training) {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowOpen', { n: countPhrase('trainings', state.trainings.filter((row) => row.specialty_id === specialty.id).length) }))}</span></div>
            <span class="chip chip--ok">${esc(t('chip.open'))}</span>
          </div>`;
        }
        if (access?.status === 'REJECTED') {
          return `<div class="list-row">
            <div class="mark mark--locked">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowRejected'))}${access.decision_note ? ' · ' + esc(access.decision_note) : ''}</span></div>
            <button class="btn btn-ghost btn-sm" type="button" data-request="${esc(specialty.id)}" data-repeat="1">${esc(t('home.reRequest'))}</button>
          </div>`;
        }
        if (access?.status === 'REQUESTED') {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowPending'))}</span></div>
            <span class="chip chip--wait">${esc(t('chip.review'))}</span>
          </div>`;
        }
        return `<div class="list-row">
          <div class="mark mark--locked">${esc(initial(name))}</div>
          <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowLocked'))}</span></div>
          <button class="btn btn-ghost btn-sm" type="button" data-request="${esc(specialty.id)}">${esc(t('home.request'))}</button>
        </div>`;
      }).join('')}
    </div>
    <p class="caption">${esc(t('specialties.note'))}</p>
  `, { tabbar: tabbar('specialties') });
  bindCommon();
  bindRequestButtons();
}

// Signing out is a decision, so it lives on its own screen with the account behind it.
async function renderAccount() {
  state.route = 'account';
  const name = state.profile?.full_name || state.user?.email || '';
  const email = state.user?.email || state.profile?.email || '';
  const role = state.isAdmin ? t('account.roleAdmin') : t('account.roleTrainee');
  const study = state.isAdmin ? '' : profileLine(state.profile);
  shell(`
    <p class="eyebrow">${esc(t('nav.account'))}</p>
    <h1 class="page">${esc(t('account.title'))}</h1>
    <section class="card" style="margin-top:14px">
      <div style="display:flex;align-items:center;gap:12px">
        <span class="avatar avatar--soft">${esc(initial(name))}</span>
        <div style="display:grid;gap:3px;min-width:0">
          <b style="font-size:16px">${esc(name)}</b>
          <span class="sub" dir="ltr" style="word-break:break-all">${esc(email)}</span>
        </div>
      </div>
      <div style="display:grid;gap:10px;margin-top:16px">
        <div style="display:flex;justify-content:space-between;gap:12px"><span class="sub">${esc(t('account.role'))}</span><b>${esc(role)}</b></div>
        ${study ? `<div style="display:flex;justify-content:space-between;gap:12px"><span class="sub">${esc(t('account.study'))}</span><b style="text-align:end">${esc(study)}</b></div>` : ''}
      </div>
    </section>
    <section class="card" style="margin-top:14px">
      <p class="sub">${esc(t('account.signOutLede'))}</p>
      <div class="actions">
        <button class="btn btn-ghost btn-block" type="button" id="sign-out">${esc(t('account.signOut'))}</button>
      </div>
    </section>
  `, { tabbar: tabbar('account') });
  bindCommon();
}

// Tell the reviewer a request is waiting. Best effort: the request itself already
// succeeded, and the server route re-checks the row with the trainee's own token.
async function notifyReviewer(accessId) {
  if (!accessId) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch('/api/notifications/admin-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ accessId })
    });
  } catch {
    /* the request stands even when the ping does not land */
  }
}

const CARD_MAX_BYTES = 8 * 1024 * 1024;
const CARD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

// Upload the university card into the private bucket, in the trainee's own folder,
// then register it. The row lands PENDING; only an admin decides.
async function uploadCard(file) {
  if (!file) return;
  const extension = CARD_TYPES[file.type];
  if (!extension) { notice(t('card.badType'), 'error'); return renderHome(); }
  if (file.size > CARD_MAX_BYTES) { notice(t('card.badSize'), 'error'); return renderHome(); }
  if (demo) { notice(t('card.uploading'), 'info'); return renderHome(); }
  notice(t('card.uploading'), 'info');
  try {
    const path = `${state.user.id}/${Date.now()}-university-id.${extension}`;
    const upload = await supabase.storage.from('trainee-verification').upload(path, file, { contentType: file.type, upsert: false });
    if (upload.error) throw upload.error;
    const registered = await supabase.rpc('register_my_verification_document', { p_object_path: path, p_document_type: 'UNIVERSITY_ID' });
    if (registered.error) throw registered.error;
    notice(t('card.uploaded'), 'ok');
    await loadTraineeData();
    await renderHome();
  } catch (error) {
    notice(friendlyError(error, 'card.failed'), 'error');
    await renderHome();
  }
}

async function requestAccess(specialtyId, button, { repeat = false } = {}) {
  // A refused request must never quietly slide back into the admin queue: the trainee is
  // told why it was refused, and a second attempt is an explicit, confirmed action that
  // arrives at the reviewer marked as a repeat.
  if (repeat && !window.confirm(t('home.reRequestConfirm'))) return;
  button.disabled = true;
  try {
    if (demo) { notice(t('msg.requestSent'), 'ok'); return renderHome(); }
    const { data: accessId, error } = await supabase.rpc('request_specialty_access', {
      p_specialty_id: specialtyId,
      p_note: repeat ? 'REPEAT_REQUEST' : null
    });
    if (error) throw error;
    notifyReviewer(accessId);
    notice(t('msg.requestSent'), 'ok');
    await loadTraineeData();
    await renderHome();
  } catch (error) {
    notice(friendlyError(error, 'msg.requestError'), 'error');
    await renderHome();
  } finally {
    button.disabled = false;
  }
}

/* --------------------------------------------------------------- logbook */

const openWindows = new Map();
const syncState = new Map();

function openLogbook(instanceId) {
  if (!instanceId) return;
  const training = state.trainings.find((item) => instanceOf(item)?.id === instanceId);
  const path = htmlPathOf(training);
  if (!path) { notice(t('msg.notWired'), 'error'); return renderHome(); }
  const existing = openWindows.get(instanceId);
  if (existing && !existing.closed) { existing.focus(); return; }
  const child = window.open(`${path}?instance=${instanceId}`, '_blank');
  if (!child) { notice(t('msg.popup'), 'error'); return renderHome(); }
  openWindows.set(instanceId, child);
  syncState.set(instanceId, { revision: null, loaded: false, saving: false, state: null, timer: null });
}

function postToChild(instanceId, payload) {
  const child = openWindows.get(instanceId);
  if (child && !child.closed) child.postMessage({ ...payload, instanceId }, window.location.origin);
}

async function loadStateIntoChild(instanceId) {
  const sync = syncState.get(instanceId);
  if (!sync) return;
  try {
    const { data, error } = await supabase.rpc('get_my_logbook_html_state', { p_instance_id: instanceId });
    if (error) throw error;
    sync.revision = Number(data?.revision ?? 0);
    sync.loaded = true;
    postToChild(instanceId, {
      type: 'MENTORO_LOGBOOK_LOAD_STATE',
      state: data?.state && typeof data.state === 'object' ? data.state : null,
      revision: sync.revision,
      hasCloudState: sync.revision > 0,
      readOnly: false
    });
    const { data: reviews } = await supabase.rpc('get_my_logbook_html_item_reviews', { p_instance_id: instanceId });
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_LOAD_REVIEWS', reviews: Array.isArray(reviews) ? reviews : [], error: null });
  } catch (error) {
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_LOAD_ERROR', error: error?.message || t('msg.loadFailed') });
  }
}

async function flushState(instanceId) {
  const sync = syncState.get(instanceId);
  if (!sync || sync.saving || !sync.loaded || !sync.state || !Number.isInteger(sync.revision)) return;
  sync.saving = true;
  const toSave = sync.state;
  try {
    const { data, error } = await supabase.rpc('save_my_logbook_html_state', {
      p_instance_id: instanceId, p_state: toSave, p_expected_revision: sync.revision
    });
    if (error) throw error;
    sync.revision = Number(data);
    postToChild(instanceId, { type: 'MENTORO_LOGBOOK_SAVE_RESULT', ok: true, revision: sync.revision });
    if (sync.state !== toSave) { clearTimeout(sync.timer); sync.timer = setTimeout(() => flushState(instanceId), 250); }
  } catch (error) {
    postToChild(instanceId, {
      type: 'MENTORO_LOGBOOK_SAVE_RESULT', ok: false,
      error: String(error?.message || '').includes('LOGBOOK_STATE_CONFLICT') ? t('msg.saveConflict') : (error?.message || t('msg.saveFailed'))
    });
  } finally {
    sync.saving = false;
  }
}

window.addEventListener('message', async (event) => {
  if (event.origin !== window.location.origin || !event.data || typeof event.data !== 'object') return;
  const { type, instanceId } = event.data;
  if (!/^[0-9a-f-]{36}$/i.test(instanceId || '')) return;
  const child = openWindows.get(instanceId);
  if (!child || child.closed || event.source !== child) return;
  if (type === 'MENTORO_LOGBOOK_READY') { await loadStateIntoChild(instanceId); return; }
  if (type === 'MENTORO_LOGBOOK_STATE_CHANGED' && event.data.state && typeof event.data.state === 'object') {
    const sync = syncState.get(instanceId);
    if (!sync || !sync.loaded) return;
    sync.state = event.data.state;
    clearTimeout(sync.timer);
    sync.timer = setTimeout(() => flushState(instanceId), event.data.flushNow === true ? 0 : 700);
  }
});

/* ----------------------------------------------------------------- admin */

async function renderAdmin() {
  state.route = 'admin';
  const queue = state.queue.filter((item) => item.status === 'REQUESTED');
  const approved = state.queue.filter((item) => item.status === 'APPROVED');
  const list = state.adminTab === 'queue' ? queue : approved;

  shell(`
    <p class="eyebrow">${esc(t('admin.eyebrow'))}</p>
    <h1 class="page">${esc(t('admin.title'))}</h1>
    <p class="lede">${esc(t('admin.lede'))}</p>

    <div class="tabs">
      <button class="tab ${state.adminTab === 'queue' ? 'is-active' : ''}" type="button" data-tab="queue">${esc(t('admin.tabRequests', { n: num(queue.length) }))}</button>
      <button class="tab ${state.adminTab === 'approved' ? 'is-active' : ''}" type="button" data-tab="approved">${esc(t('admin.tabTrainees', { n: num(approved.length) }))}</button>
    </div>

    ${list.length ? list.map((item) => (state.adminTab === 'queue' ? requestCard(item) : traineeCard(item))).join('')
      : `<div class="empty">${esc(state.adminTab === 'queue' ? t('admin.emptyQueue') : t('admin.emptyTrainees'))}</div>`}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });

  bindCommon();
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', async () => {
      state.adminTab = button.dataset.tab;
      await renderAdmin();
    });
  });
  document.querySelectorAll('[data-decide]').forEach((button) => {
    button.addEventListener('click', () => decide(button.dataset.decide, button.dataset.decision, button));
  });
  document.querySelectorAll('[data-revoke]').forEach((button) => {
    button.addEventListener('click', () => revoke(button.dataset.revoke, button));
  });
  document.querySelectorAll('[data-id-card]').forEach((button) => {
    button.addEventListener('click', () => {
      const panel = document.querySelector(`#id-card-${button.dataset.idCard}`);
      if (!panel) return;
      const open = panel.hasAttribute('hidden');
      panel.toggleAttribute('hidden', !open);
      button.setAttribute('aria-expanded', String(open));
      button.textContent = open ? t('admin.closeCard') : t('admin.reviewCard');
    });
  });
  document.querySelectorAll('[data-view-doc]').forEach((button) => {
    button.addEventListener('click', () => openVerificationImage(button.dataset.viewDoc, button));
  });
  if (demo && params.get('open')) document.querySelector('[data-id-card]')?.click();
}

// Ask Storage for a 60-second signed URL and open it in a new tab. The URL is never
// put in the DOM, kept in state, or written to a log: only the object path lives here.
async function openVerificationImage(objectPath, button) {
  if (!objectPath) return;
  button.disabled = true;
  try {
    if (demo) { notice(t('admin.imageHint'), 'info'); return; }
    const { data, error } = await supabase.storage.from('trainee-verification').createSignedUrl(objectPath, 60);
    if (error) throw error;
    const opened = window.open(data.signedUrl, '_blank', 'noopener,noreferrer');
    if (!opened) notice(t('msg.popup'), 'error');
  } catch (error) {
    notice(friendlyError(error, 'admin.imageError'), 'error');
  } finally {
    button.disabled = false;
  }
}

// University, faculty and year travel together now that the sign-up asks for the faculty.
function profileLine(profile) {
  if (!profile) return '';
  const parts = [profile.university_name, profile.faculty_name].filter(Boolean);
  if (profile.year_of_study) parts.push(t('admin.yearLine', { n: num(profile.year_of_study) }));
  return parts.join(' · ');
}

function requestCard(item) {
  const specialty = item.specialties || {};
  const profile = item.profiles || {};
  const trainee = item.trainee_profiles || {};
  const name = profile.full_name || profile.email || '';
  const meta = profileLine(trainee);
  const canApprove = !state.publishable || state.publishable.has(item.specialty_id);
  const repeatRequest = item.request_note === 'REPEAT_REQUEST';
  return `<article class="card">
    <div class="req-top">
      <span class="avatar avatar--soft">${esc(initial(name))}</span>
      <div class="who">
        <b>${esc(name)}</b>
        <span>${esc(meta || t('admin.incomplete'))}</span>
      </div>
      <span class="chip chip--soft">${esc(relativeTime(item.requested_at))}</span>
    </div>
    <div class="req-meta">
      <span class="chip chip--wait">${esc(specialtyName(specialty))}</span>
      ${profile.email ? `<span class="chip chip--soft" dir="ltr">${esc(profile.email)}</span>` : ''}
      ${repeatRequest ? `<span class="chip chip--red">${esc(t('admin.reRequest'))}</span>` : ''}
    </div>
    <div class="req-actions">
      ${canApprove
        ? `<button class="btn btn-primary btn-sm" type="button" data-decide="${esc(item.id)}" data-decision="APPROVE">${esc(t('admin.approve'))}</button>`
        : `<button class="btn btn-primary btn-sm" type="button" disabled aria-disabled="true">${esc(t('admin.approve'))}</button>`}
      <button class="btn btn-ghost btn-sm" type="button" data-decide="${esc(item.id)}" data-decision="REJECT">${esc(t('admin.reject'))}</button>
    </div>
    ${canApprove ? '' : `<p class="hint hint--warn">${esc(t('admin.noTemplate'))}</p>`}
    <button class="link-quiet" type="button" data-id-card="${esc(item.id)}" aria-expanded="false">${esc(t('admin.reviewCard'))}</button>
    <div class="id-card" id="id-card-${esc(item.id)}" hidden>
      <dl>
        <div><dt>${esc(t('admin.university'))}</dt><dd>${esc(trainee.university_name || t('admin.notProvided'))}</dd></div>
        <div><dt>${esc(t('admin.faculty'))}</dt><dd>${esc(trainee.faculty_name || t('admin.notProvided'))}</dd></div>
        <div><dt>${esc(t('admin.year'))}</dt><dd>${esc(trainee.year_of_study ? num(trainee.year_of_study) : t('admin.notProvided'))}</dd></div>
        <div><dt>${esc(t('admin.email'))}</dt><dd dir="ltr">${esc(profile.email || '—')}</dd></div>
        ${trainee.contact_phone ? `<div><dt>${esc(t('admin.phone'))}</dt><dd dir="ltr">${esc(trainee.contact_phone)}</dd></div>` : ''}
      </dl>
      ${(item.documents || []).length
        ? `<ul class="doc-list">${item.documents.map((doc) => `<li><span>${esc(t(`doc.${doc.document_type}`) || t('doc.default'))}</span><span class="doc-actions"><span class="chip chip--${doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'red' : 'soft'}">${esc(t(`docStatus.${doc.status}`) || t('docStatus.default'))}</span>${doc.object_path ? `<button class="link-quiet" type="button" data-view-doc="${esc(doc.object_path)}">${esc(t('admin.viewImage'))}</button>` : ''}</span></li>`).join('')}</ul><p class="hint">${esc(t('admin.imageHint'))}</p>`
        : `<p class="sub">${esc(t('admin.noDocs'))}</p>`}
    </div>
  </article>`;
}

function traineeCard(item) {
  const specialty = item.specialties || {};
  const profile = item.profiles || {};
  const name = profile.full_name || profile.email || '';
  return `<div class="list-row">
    <div class="mark">${esc(initial(name))}</div>
    <div class="body"><b>${esc(name)}</b><span>${esc(t('admin.afterSpecialty', { specialty: specialtyName(specialty), when: relativeTime(item.decided_at) }))}</span></div>
    <button class="link-quiet" type="button" data-revoke="${esc(item.id)}">${esc(t('admin.revoke'))}</button>
  </div>`;
}

async function decide(accessId, decision, button) {
  let note = null;
  if (decision === 'REJECT') {
    const answer = window.prompt(t('admin.rejectReasonPrompt'));
    if (answer === null) return;
    note = answer.trim();
    if (!note) { notice(t('admin.rejectReasonRequired'), 'error'); return; }
  }
  button.disabled = true;
  try {
    if (demo) { notice(decision === 'APPROVE' ? t('admin.approved') : t('admin.rejected'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_decide_specialty_access', {
      p_access_id: accessId, p_decision: decision, p_note: note, p_request_id: crypto.randomUUID()
    });
    if (error) throw error;
    notice(decision === 'APPROVE' ? t('admin.approved') : t('admin.rejected'), 'ok');
    await loadAdminData();
    await renderAdmin();
  } catch (error) {
    notice(friendlyError(error, 'admin.decideError'), 'error');
    await renderAdmin();
  } finally {
    button.disabled = false;
  }
}

async function revoke(accessId, button) {
  if (!window.confirm(t('admin.revokeConfirm'))) return;
  button.disabled = true;
  try {
    if (demo) { notice(t('admin.revoked'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_revoke_specialty_access', { p_access_id: accessId, p_reason: null });
    if (error) throw error;
    notice(t('admin.revoked'), 'ok');
    await loadAdminData();
    await renderAdmin();
  } catch (error) {
    notice(friendlyError(error, 'admin.revokeError'), 'error');
    await renderAdmin();
  } finally {
    button.disabled = false;
  }
}

/* ------------------------------------------------------------------ boot */

async function goToSection(section) {
  notice(null);
  if (section === 'account') { state.route = 'account'; return renderAccount(); }
  if (state.isAdmin) {
    state.route = 'admin';
    return renderAdmin();
  }
  if (section === 'admin') return goToSection('home');
  if (section === 'logbooks') { await loadTraineeData(); state.route = 'logbooks'; return renderLogbooks(); }
  if (section === 'specialties') { await loadTraineeData(); state.route = 'specialties'; return renderSpecialties(); }
  if (state.route !== 'home') await loadTraineeData();
  window.scrollTo({ top: 0 });
  state.route = 'home';
  return renderHome();
}

function bindCommon() {
  document.querySelector('#sign-out')?.addEventListener('click', async () => {
    if (!window.confirm(t('account.signOutConfirm'))) return;
    notice(null);
    if (demo) { state.route = 'signup'; return renderSignup(); }
    const { error } = await supabase.auth.signOut();
    if (error) { notice(friendlyError(error, 'msg.network'), 'error'); return; }
    state.user = null;
    state.route = 'signup';
    renderSignup();
  });
  document.querySelectorAll('[data-go]').forEach((link) => {
    link.addEventListener('click', async (event) => {
      event.preventDefault();
      await goToSection(link.dataset.go);
    });
  });
}

async function loadSpecialties() {
  if (demo) {
    state.specialties = [
      { id: 'demo-gs', name_ar: 'الجراحة العامة', name_en: 'General Surgery' },
      { id: 'demo-cardio', name_ar: 'القلب والأوعية', name_en: 'Cardiology' },
      { id: 'demo-obgyn', name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' },
      { id: 'demo-radiology', name_ar: 'الأشعة التشخيصية', name_en: 'Diagnostic Radiology' }
    ];
    return;
  }
  const { data, error } = await supabase.from('specialties').select('id,slug,name_ar,name_en').eq('is_active', true).order('name_en');
  if (error) {
    // Without this the sign-up form rendered an empty required select that could never
    // be submitted, and the trainee had no way to tell what was wrong.
    state.specialties = [];
    notice(friendlyError(error, 'msg.specialtiesUnavailable'), 'error');
    return;
  }
  state.specialties = data || [];
}

async function loadTraineeData() {
  if (demo) {
    state.access = [{ id: 'a1', specialty_id: 'demo-obgyn', status: 'REQUESTED', requested_at: new Date().toISOString() }];
    state.trainings = [{
      id: 't1', status: 'ACTIVE', kind: 'DIRECT', specialty_id: 'demo-gs', starts_at: new Date().toISOString(),
      specialties: { name_ar: 'الجراحة العامة', name_en: 'General Surgery' },
      logbook_instances: { id: '11111111-1111-4111-8111-111111111111', logbook_template_versions: { template_definition: { renderer: 'HTML', html_path: '/logbooks/general-surgery/index.html' } } }
    }];
    return;
  }
  const [accessResult, trainingResult, traineeResult, documentResult] = await Promise.all([
    supabase.from('trainee_specialty_access').select('id,status,specialty_id,requested_at,decided_at,decision_note,enrollment_id,specialties(name_ar,name_en)').order('requested_at', { ascending: false }),
    supabase.from('training_enrollments').select('id,status,kind,specialty_id,starts_at,specialties(name_ar,name_en),logbook_instances(id,status,logbook_template_versions(template_definition))').eq('trainee_profile_id', state.user.id).order('created_at', { ascending: false }),
    supabase.from('trainee_profiles').select('university_name,faculty_name,year_of_study').eq('profile_id', state.user.id).maybeSingle(),
    supabase.from('verification_documents').select('id,document_type,status,object_path,created_at').eq('trainee_profile_id', state.user.id).order('created_at', { ascending: false })
  ]);
  const failed = [accessResult, trainingResult, traineeResult, documentResult].find((result) => result.error);
  if (failed) notice(friendlyError(failed.error, 'msg.network'), 'error');
  state.access = accessResult.data || [];
  state.trainings = trainingResult.data || [];
  state.documents = documentResult.data || [];
  if (traineeResult.data) state.profile = { ...state.profile, ...traineeResult.data };
}

// The roadmap total lives in each specialty's content.json next to its logbook. Without
// it the portal had to divide by a hard-coded 68, which understated every specialty that
// has a different number of items. When the file cannot be read the meter shows counts
// only instead of a made-up percentage.
async function loadRoadmapTotals(trainings) {
  const totals = {};
  await Promise.all(trainings.map(async (training) => {
    const instance = instanceOf(training);
    const path = htmlPathOf(training);
    if (!instance || !path) return;
    try {
      const response = await fetch(path.replace(/[^/]+$/, 'content.json'), { cache: 'force-cache' });
      if (!response.ok) return;
      const content = await response.json();
      if (!Array.isArray(content?.roadmap)) return;
      const trackable = content.roadmap.filter((row) => Array.isArray(row) && row[1] && row[1] !== '—');
      if (trackable.length) totals[instance.id] = trackable.length;
    } catch (error) {
      /* no total: the meter falls back to counts */
    }
  }));
  return totals;
}

// Which specialties can actually be approved right now: a published, assignable HTML
// template must exist, otherwise the approve RPC refuses. Null means "unknown" and the
// queue keeps its buttons rather than guessing.
async function loadPublishableSpecialties() {
  const { data, error } = await supabase
    .from('logbook_template_versions')
    .select('is_assignable,status,template_definition,logbook_templates(specialty_id,is_active)')
    .eq('status', 'PUBLISHED');
  if (error) return null;
  const publishable = new Set();
  (data || []).forEach((row) => {
    const template = Array.isArray(row.logbook_templates) ? row.logbook_templates[0] : row.logbook_templates;
    const definition = row.template_definition || {};
    if (!template || template.is_active === false) return;
    if (row.is_assignable !== true) return;
    if ((definition.renderer || '') !== 'HTML') return;
    publishable.add(template.specialty_id);
  });
  return publishable;
}

async function loadAdminData() {
  if (demo) {
    state.queue = [
      { id: 'q1', status: 'REQUESTED', requested_at: new Date(Date.now() - 4 * 3600e3).toISOString(), specialty_id: 'demo-obgyn', specialties: { name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' }, profiles: { full_name: 'محمد عبد الرحمن', email: 'm@example.com' }, trainee_profiles: { university_name: 'طب المنصورة', faculty_name: 'كلية الطب', year_of_study: 5 }, documents: [{ document_type: 'UNIVERSITY_ID', status: 'APPROVED', object_path: 'demo-trainee/university-id.png' }] },
      { id: 'q2', status: 'REQUESTED', requested_at: new Date(Date.now() - 9 * 3600e3).toISOString(), specialty_id: 'demo-cardio', specialties: { name_ar: 'جراحة الأطفال', name_en: 'Pediatric Surgery' }, profiles: { full_name: 'سارة إبراهيم', email: 's@example.com' }, trainee_profiles: { university_name: 'طب طنطا', faculty_name: 'كلية الطب', year_of_study: 7 }, documents: [] }
    ];
    return;
  }
  const { data } = await supabase
    .from('trainee_specialty_access')
    .select('id,status,requested_at,decided_at,request_note,specialty_id,trainee_profile_id,specialties(name_ar,name_en),profiles!trainee_specialty_access_trainee_profile_id_fkey(full_name,email)')
    .in('status', ['REQUESTED', 'APPROVED'])
    .order('requested_at', { ascending: true });
  const rows = data || [];
  const ids = [...new Set(rows.map((row) => row.trainee_profile_id).filter(Boolean))];
  let traineeMap = {};
  if (ids.length) {
    const { data: trainees } = await supabase.from('trainee_profiles').select('profile_id,university_name,faculty_name,year_of_study,contact_phone').in('profile_id', ids);
    traineeMap = Object.fromEntries((trainees || []).map((row) => [row.profile_id, row]));
  }
  const { data: documents } = ids.length
    ? await supabase.from('verification_documents').select('trainee_profile_id,document_type,status,object_path,created_at').in('trainee_profile_id', ids).order('created_at', { ascending: false })
    : { data: [] };
  state.publishable = await loadPublishableSpecialties();
  state.queue = rows.map((row) => ({
    ...row,
    trainee_profiles: traineeMap[row.trainee_profile_id] || null,
    documents: (documents || []).filter((doc) => doc.trainee_profile_id === row.trainee_profile_id)
  }));
}

async function boot() {
  await loadSpecialties();
  if (demo) {
    if (params.get('as') === 'signup') { state.route = 'signup'; return renderSignup(); }
    state.user = { id: 'demo', email: 'demo@mentoro' };
    state.profile = { full_name: 'مصطفى الوزان', university_name: 'طب المنصورة', year_of_study: 5 };
    state.isAdmin = params.get('as') === 'admin';
    if (state.isAdmin) { await loadAdminData(); state.route = 'admin'; return renderAdmin(); }
    await loadTraineeData();
    state.route = 'home';
    return renderHome();
  }
  if (!supabase) {
    shell(`<div class="empty">${esc(t('msg.connection'))}</div>`);
    return;
  }
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session) { state.route = 'signup'; return renderSignup(); }

  state.user = session.session.user;
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('id,email,full_name,account_status').eq('id', state.user.id).maybeSingle(),
    supabase.from('profile_roles').select('role').eq('user_id', state.user.id).is('revoked_at', null)
  ]);
  state.profile = profile || { full_name: state.user.email };
  state.isAdmin = (roles || []).some((row) => ['ADMIN', 'SUPER_ADMIN'].includes(row.role));

  if (state.isAdmin) { await loadAdminData(); state.route = 'admin'; return renderAdmin(); }
  await loadTraineeData();
  state.route = 'home';
  return renderHome();
}

try { state.lang = localStorage.getItem(LANG_KEY) === 'en' ? 'en' : 'ar'; } catch (error) { state.lang = 'ar'; }
// ?lang=en renders the English surface for review without touching the stored choice.
const langParam = params.get('lang');
if (langParam === 'en' || langParam === 'ar') state.lang = langParam;
applyLang();
// boot() used to run unguarded: any failure there left a blank #app with nothing said.
boot().catch((error) => {
  const message = friendlyError(error, 'msg.network');
  notice(message, 'error');
  shell(`<div class="empty">${esc(message)}</div>`);
});
