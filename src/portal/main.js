import './portal.css';
import { createClient } from '@supabase/supabase-js';
import { checkEmailAddress } from './email-check.js';

const app = document.querySelector('#app');
const params = new URLSearchParams(window.location.search);
// supabase-js reads the auth hash while it initialises and then clears it, so boot() never
// sees it again. Read it here first: a recovery link and a failed link both arrive in it.
const linkHash = new URLSearchParams(String(window.location.hash || '').replace(/^#/, ''));
const linkIsRecovery = linkHash.get('type') === 'recovery' || params.get('recovery') === '1';
const linkFailed = Boolean(linkHash.get('error') || linkHash.get('error_code') || params.get('error_code'));
const demo = import.meta.env.DEV && params.has('demo');

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;
// The event is the second signal that a reset link was used, if the hash was already gone.
let recoverySession = false;
if (supabase) supabase.auth.onAuthStateChange((event) => { if (event === 'PASSWORD_RECOVERY') recoverySession = true; });

/* ------------------------------------------------------------------ copy */

const STRINGS = {
  ar: {
    'nav.home': 'الرئيسية', 'nav.logbooks': 'اللوجبوك', 'nav.specialties': 'التخصصات',
    'nav.admin': 'الإدارة', 'nav.account': 'حسابي', 'nav.lang': 'English',
    'nav.portfolio': 'ملفي التدريبي',
    'portfolio.title': 'ملفي التدريبي',
    'portfolio.lede': 'كل تخصص تدربت فيه في صفحة واحدة: الجلسات والحالات والإجراءات، وتقدم خريطة المنهج، وآخر نشاط محفوظ.',
    'portfolio.print': 'طباعة أو حفظ PDF',
    'portfolio.totalSpecialties': 'تخصصات', 'portfolio.totalSessions': 'جلسات',
    'portfolio.totalCases': 'حالات', 'portfolio.totalProcedures': 'إجراءات',
    'portfolio.totalEmergency': 'طوارئ',
    'portfolio.emptyTitle': 'لا يوجد تدريب بعد',
    'portfolio.emptyHint': 'بعد الموافقة على تخصص يظهر سجلك هنا: الجلسات والحالات والإجراءات وتقدم المنهج.',
    'portfolio.emptyCard': 'لا توجد مدخلات محفوظة في هذا التخصص بعد.',
    'portfolio.lastActivity': 'آخر نشاط: {when}',
    'portfolio.noActivity': 'لم يُحفظ أي نشاط بعد',
    'portfolio.statusActive': 'جارٍ', 'portfolio.statusCompleted': 'مكتمل',
    'portfolio.statusCancelled': 'ملغى', 'portfolio.statusOther': 'قيد المراجعة',
    'portfolio.roadmap': 'خريطة المنهج: {done} من {total}',
    'portfolio.ownerNote': 'هذه الصفحة لك وحدك. لا يوجد رابط للمشاركة ولا نسخة تُرسل تلقائيًا. للطباعة أو الحفظ كـ PDF استخدم زر الطباعة.',
    'meta.title': 'mentoro — بوابة المتدرب',
    'auth.tagline': 'إرشاد سريري في مصر',
    'auth.signupTitle': 'ابدأ تدريبك',
    'auth.signupLede': 'سجّل بياناتك، ويصل طلبك إلى فريق mentoro للمراجعة، وبعد الموافقة يُفتح لك لوجبوك تخصصك.',
    'auth.loginTitle': 'أهلًا بعودتك',
    'auth.loginLede': 'سجّل دخولك لمتابعة عملك من حيث توقفت.',
    'field.name': 'الاسم بالكامل', 'field.namePh': 'الاسم كما هو في الكلية',
    'field.email': 'البريد الإلكتروني', 'field.phone': 'رقم الموبايل (واتساب)',
    'field.emailInvalid': 'البريد الإلكتروني ده شكله مش مظبوط. راجعه قبل ما تكمل، التأكيد بيتبعت على العنوان اللي بتكتبه.',
    'field.emailTypo': 'هل تقصد {email}؟ اضغط هنا لو هي الصح.',
    'field.emailDisposable': 'ده بريد مؤقت بيقفل بعد شوية، ومش هنقدر نوصلك عليه تاني. اكتب بريدك الحقيقي.',
    'account.emailTitle': 'بريد الحساب', 'account.emailLede': 'لو كتبت بريد غلط، صححه من هنا. بنبعت رسالة تأكيد على العنوان الجديد، والبريد بيتغير لما تفتحها.',
    'account.emailCurrent': 'البريد الحالي', 'account.emailNew': 'البريد الجديد', 'account.emailSave': 'ابعت رسالة التأكيد',
    'account.emailSame': 'ده نفس البريد المسجل بالفعل.', 'account.emailSent': 'بعتنا رسالة تأكيد على {email}. افتحها عشان البريد يتغير.',
    'account.emailFailed': 'الرسالة ما اتبعتتش. جرّب تاني بعد شوية.',
    'field.phoneHint': 'نستخدمه في التنبيهات فقط.', 'field.password': 'كلمة السر',
    'field.passwordPh': '8 حروف على الأقل', 'field.passwordHint': '8 حروف على الأقل', 'field.university': 'الجامعة',
    'field.universityPh': 'طب المنصورة', 'field.year': 'السنة الدراسية',
    'field.specialty': 'التخصص الذي تريد البدء به', 'field.specialtyPh': 'اختر التخصص',
    'field.specialtyHint': 'يمكنك طلب تخصص آخر لاحقًا من دون حساب جديد.',
    'year.1': 'سنة أولى', 'year.2': 'سنة ثانية', 'year.3': 'سنة ثالثة', 'year.4': 'سنة رابعة', 'year.5': 'سنة خامسة',
    'year.6': 'امتياز سنة أولى', 'year.7': 'امتياز سنة ثانية', 'year.8': 'خريج',
    'field.gradYear': 'سنة التخرج', 'field.gradYearPh': '2025', 'msg.gradYearNeeded': 'اكتب سنة التخرج بأربعة أرقام، مثل 2025.',
    'consent': 'أوافق على عدم كتابة أي بيانات مرضى في اللوجبوك: بلا أسماء أو أرقام ملفات أو صور تكشف هوية المريض.',
    'auth.submitSignup': 'أرسل الطلب', 'auth.submitLogin': 'دخول',
    'auth.google': 'المتابعة بحساب Google', 'auth.or': 'أو',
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
    'home.meter': '{done} في خطة المنهج · {sessions}',
    'home.meterTotal': '{done} من {total} بندًا في خطة المنهج · {sessions}',
    'home.open': 'افتح اللوجبوك', 'home.openNewTab': 'يفتح في تبويب جديد', 'home.specialties': 'التخصصات',
    'home.available': '{n} متاحة', 'home.rowOpen': 'مفتوحة · {n} تدريب',
    'home.rowPending': 'طلبك لدى فريق mentoro', 'home.rowLocked': 'يحتاج موافقة للفتح',
    'home.request': 'اطلب الوصول', 'home.caption': '{university} · سنة {year}',
    'chip.approved': 'معتمد', 'chip.open': 'مفتوح', 'chip.review': 'قيد المراجعة',
    'admin.eyebrow': 'لوحة الإدارة', 'admin.title': 'الطلبات', 'admin.cardsTitle': 'الحسابات الجديدة',
    'admin.lede': 'كل متدرب هنا في صف واحد. افتح ملفه لترى كل تخصصاته وتقرر في كل واحد على حدة.',
    'admin.traineesTitle': 'المتدربون', 'admin.traineesLede': 'كل متدرب معتمد في صف واحد. افتح ملفه لترى تخصصاته وسجله، وتراجع قراره.',
    'admin.backToList': 'رجوع إلى الطلبات والمتدربين',
    'admin.profileLede': 'كل تخصص على حدة، بحالته وأدواته.',
    'admin.specialtiesHeading': 'التخصصات', 'admin.cardHeading': 'بطاقة الجامعة',
    'admin.noSpecialties': 'لا تخصصات مسجّلة على هذا الحساب.',
    'admin.accountVerified': 'الحساب موثّق', 'admin.accountPending': 'الحساب قيد التوثيق', 'admin.accountRejected': 'التوثيق مرفوض',
    'admin.stateRequested': 'قيد المراجعة', 'admin.stateApproved': 'معتمد', 'admin.stateOpen': 'اللوجبوك مفتوح',
    'admin.stateRejected': 'مرفوض', 'admin.stateRevoked': 'ملغى',
    'admin.requestedWhen': 'طُلب {when}', 'admin.decidedWhen': 'القرار {when}', 'admin.reasonLine': 'السبب: {note}',
    'admin.openProfile': 'افتح الملف',
    'admin.mentorPlaces': 'أماكن العيادات', 'admin.mentorPlacesHint': 'كل مدينة فيها عيادة للطبيب. اختر المحافظة وحدها لو بياخد متدربين في أي مكان فيها.',
    'admin.mentorPlacesFailed': 'اتحفظت بيانات الطبيب، لكن الأماكن ما اتحفظتش. جرّب تاني.',
    'admin.coverageLine': '{n} طلب في محافظات مفيش فيها دكتور معتمد.', 'admin.coverageAllCovered': 'كل الطلبات المفتوحة في محافظات فيها دكتور.',
    'admin.mentorsTitle': 'الأطباء', 'admin.mentorsLede': 'كل طبيب هنا يظهر على صفحة الأطباء العامة ما دامت حالته ظاهرة.',
    'admin.mentorsLink': 'الأطباء', 'admin.mentorsBack': 'رجوع إلى الطلبات والمتدربين',
    'admin.mentorsEmpty': 'لا أطباء مسجلون بعد', 'admin.mentorsEmptyHint': 'أضف طبيبًا، وتظهر بياناته على الصفحة العامة بعد ضبطها.',
    'admin.mentorAdd': 'إضافة طبيب', 'admin.mentorEdit': 'تعديل بيانات الطبيب', 'admin.mentorSave': 'حفظ', 'admin.mentorCancel': 'إلغاء',
    'admin.mentorPublicToggle': 'ظاهر على صفحة الأطباء', 'admin.mentorPublicChip': 'ظاهر', 'admin.mentorHiddenChip': 'مخفي',
    'admin.mentorName': 'الاسم (بالإنجليزية)', 'admin.mentorNameAr': 'الاسم (بالعربية)',
    'admin.mentorTitleField': 'الدرجة أو الوظيفة', 'admin.mentorInstitution': 'جهة العمل (بالإنجليزية)', 'admin.mentorInstitutionAr': 'جهة العمل (بالعربية)',
    'admin.mentorSpecialty': 'التخصص', 'admin.mentorNoSpecialty': 'بدون تخصص',
    'admin.mentorBio': 'نبذة قصيرة', 'admin.mentorAvailability': 'سطر التوفر', 'admin.mentorAvailabilityHint': 'سطر واحد قصير، مثل: السبت والثلاثاء، ٥–٨ م.',
    'admin.mentorPhoto': 'الصورة', 'admin.mentorPhotoHint': 'JPG أو PNG أو WebP · 4 ميجابايت كحد أقصى.',
    'admin.mentorNameRequired': 'اكتب الاسم أولًا.', 'admin.mentorSaved': 'حُفظت بيانات الطبيب.', 'admin.mentorSaveFailed': 'لم تُحفظ البيانات. حاول مرة أخرى.',
    'admin.mentorPhotoFailed': 'حُفظت البيانات، لكن الصورة لم تُرفع. افتح التعديل وجرّب مرة أخرى.',
    'admin.mentorPhotoType': 'الصورة يجب أن تكون JPG أو PNG أو WebP.', 'admin.mentorPhotoSize': 'الصورة أكبر من 4 ميجابايت.',
    'admin.tabRequests': 'الطلبات · {n}', 'admin.tabTrainees': 'المتدربون · {n}',
    'admin.tabApplicants': 'المتقدمين · {n}', 'admin.applicantsTitle': 'المتقدمين',
    'admin.tabVerified': 'الموثقون · {n}', 'admin.verifiedTitle': 'الموثقون',
    'admin.verifiedLede': 'كل حساب اعتمدته، حتى لو ما قدّمش على أي تخصص. اضغط على أي حساب تفتح ملفه.',
    'admin.verifiedSearch': 'دوّر بالاسم أو الإيميل أو الجامعة',
    'admin.verifiedCounts': '{a} حساب موثق · {b} منهم ما قدّموش على أي تخصص',
    'admin.verifiedApplied': 'متقدّم على {n} تخصص',
    'admin.verifiedNoApplication': 'ما قدّمش على أي تخصص',
    'admin.verifiedGap': 'ناقص بيانات',
    'admin.applicantsLede': 'كل من قدّم على التخصصات، بالترتيب. الأسبق تقديمًا يأتي أولًا، ويمكنك تحريك أي متقدم أو نقله إلى رقم محدد.',
    'admin.appPosition': 'الترتيب', 'admin.appSaveRank': 'حفظ الترتيب', 'admin.appRankSaved': 'تم حفظ الترتيب.',
    'admin.appPlace': 'مكانه في القائمة: {n}', 'admin.appPlaceLabel': 'مكانه في القائمة',
    'admin.appOrderLabel': 'رقم الطلب في السجل',
    'admin.appOrderHint': 'الرقم ده ترتيب الطلب في سجل التخصص، وبيزيد لما طلبات قديمة تتقفل. مش مكانه في القائمة.',
    'admin.appAccept': 'قبول', 'admin.appDecline': 'رفض',
    'admin.appAcceptConfirm': 'قبول {name}؟ سيُسند إليه مقعد عند أول مدرب متاح، وإن كانت كل المقاعد ممتلئة ينتقل إلى قائمة الانتظار.',
    'admin.appDeclineConfirm': 'رفض {name}؟ سيُشطب من القائمة، ولو كان مقبولا يتحرر مقعده لمن بعده.',
    'admin.appAcceptDone': 'تم قبول المتقدم.', 'admin.appDeclineDone': 'تم رفض المتقدم.',
    'admin.appFailed': 'تعذّر تنفيذ الإجراء. لم يتغيّر شيء، ويمكنك المحاولة مرة أخرى.',
    'admin.appOpenProfile': 'فتح الملف', 'admin.appBack': 'رجوع للمتقدمين',
    'admin.appOpenProfileNewTab': 'يفتح في تبويب جديد',
    'admin.appAllFull': 'كل الأطباء المعتمدين في التخصص ده مقاعدهم مليانة، فالقبول هيدخله قائمة الانتظار المرقّمة.',
    'admin.appNotFound': 'الطلب اللي في الرابط مش موجود. رجعناك لقائمة المتقدمين.',
    'admin.appAccountTitle': 'بيانات الحساب', 'admin.appApplicationTitle': 'الطلب',
    'admin.appDocsTitle': 'البطاقة والمستندات',
    'admin.appEmail': 'البريد الإلكتروني', 'admin.appSpecialty': 'التخصص', 'admin.appPhone': 'رقم الموبايل',
    'admin.appAccountCreatedLabel': 'الحساب أُنشئ', 'admin.appAccountStatus': 'حالة الحساب',
    'admin.appUniversity': 'الجامعة', 'admin.appYear': 'السنة الدراسية', 'admin.appGradYear': 'سنة التخرج',
    'admin.appSubmittedLabel': 'وقت التقديم', 'admin.appStatusLabel': 'حالة الطلب',
    'admin.appMentorLabel': 'المدرب', 'admin.appWaitingLabel': 'رقم الانتظار', 'admin.appOfferLabel': 'العرض ينتهي',
    'admin.appNoCard': 'لا توجد بطاقة جامعية مرفوعة لهذا الحساب.',
    'admin.appViewCard': 'عرض الصورة',
    'admin.appDocUniversityId': 'البطاقة الجامعية', 'admin.appDocEnrollment': 'إثبات قيد', 'admin.appDocOther': 'مستند آخر',
    'admin.appDocsCount': '{n} مستند',
    'admin.appVerifyHint': 'قبول البطاقة الجامعية من هنا هو اللي بيحوّل حالة الحساب إلى موثّق، ورفضها بيرجّعها مرفوض.',
    'admin.appDocsHint': 'الصورة تُفتح بطلب موقّع لمدة دقيقة، ولا رابط دائم لها.',
    'admin.appDemoImage': 'صورة تجريبية في وضع العرض فقط.',
    'acct.PENDING_VERIFICATION': 'بانتظار التحقق', 'acct.VERIFIED': 'موثّق',
    'acct.REJECTED': 'مرفوض', 'acct.SUSPENDED': 'موقوف',
    'admin.appGroupCount': '{n} متقدم', 'admin.appGroupWaiting': '{n} في الانتظار',
    'admin.appGroupPending': '{n} بانتظار قرار',
    'admin.appGroupHint': 'كل تخصص في قسم لوحده. اضغط على التخصص تشوف المتقدمين وترتيبهم.',
    'admin.appHasAccount': 'حساب مسجّل', 'admin.appNoAccount': 'بدون حساب',
    'admin.appSubmitted': 'قُدّم {when}', 'admin.appMentor': 'المدرب: {mentor}',
    'admin.appWaiting': 'قائمة الانتظار رقم {n}', 'admin.appOfferUntil': 'العرض ينتهي {when}',
    'admin.appUnderReview': 'قيد المراجعة', 'admin.appWaitingStatus': 'قائمة الانتظار',
    'admin.appOffered': 'تم إرسال عرض', 'admin.appAccepted': 'مقبول', 'admin.appDeclined': 'مرفوض', 'admin.appExpired': 'انتهى العرض',
    'admin.appEmptyTitle': 'لا متقدمين بعد', 'admin.appEmptyHint': 'أول ما يصل طلب من حساب متدرب جديد يظهر هنا بترتيبه.',
    'admin.capacityTitle': 'السعة', 'admin.capacityLede': 'كم متدربًا يستقبل كل مدرب في كل تخصص. عند الامتلاء يذهب المتقدمون إلى قائمة الانتظار المرقّمة.',
    'admin.capacitySeats': 'المقاعد', 'admin.capacityTaken': '{taken} من {seats} مشغولة', 'admin.capacitySave': 'حفظ',
    'admin.capacityNone': 'لا سعة محددة بعد. أضف مدربًا وتخصصًا وعدد المقاعد ليبدأ القبول.',
    'admin.capacityMissing': 'التخصص ده لسه مفيش فيه مقاعد متاحة. حدّد مقاعد مدرب معتمد الأول.',
    'admin.mentorNotApproved': 'المدرب ده لسه مش معتمد للتدريب.',
    'admin.capacityNoMentors': 'مفيش مدرب معتمد تقدر تحدد له مقاعد.',
    'admin.capacityAdd': 'إضافة سعة', 'admin.capacityMentor': 'المدرب', 'admin.capacitySpecialty': 'التخصص',
    'admin.capacitySaved': 'تم حفظ السعة.', 'admin.capacityFailed': 'تعذّر حفظ السعة. لم يتغيّر شيء.',
    'admin.tabSpecialties': 'التخصصات · {n}', 'admin.specialtyTitle': 'التخصصات', 'admin.specialtyLede': 'كل تخصص وحالته. الفتح ينشر نسخة اللوجبوك ويجعلها قابلة للتخصيص، فيظهر زر الطلب للمتدربين.',
    'admin.specialtyOpen': 'افتح للمتدربين', 'admin.specialtyOpenConfirm': 'فتح {specialty} للمتدربين؟ سيصبح لوجبوكه متاحًا للطلب.',
    'admin.specialtyOpened': 'تم فتح {specialty} للمتدربين.', 'admin.specialtyOpenFailed': 'لم يُفتح التخصص، حاول مرة أخرى.',
    'admin.specialtyStateOpen': 'مفتوح للمتدربين', 'admin.specialtyStateDraft': 'مسودة، لم يُفتح بعد', 'admin.specialtyStateNone': 'بلا لوجبوك',
    'admin.specialtyNoVersion': 'هذا التخصص لا يملك نسخة HTML، فلا يمكن فتحه من هنا.',
    'admin.approve': 'الموافقة وفتح اللوجبوك', 'admin.reject': 'رفض',
    'admin.viewImage': 'اعرض الصورة', 'admin.imageError': 'تعذّر فتح الصورة الآن.',
    'admin.imageHint': 'الرابط صالح 60 ثانية فقط ولا يُخزَّن.',
    'admin.university': 'الجامعة', 'admin.faculty': 'الكلية', 'admin.year': 'السنة',
    'admin.email': 'البريد', 'admin.notProvided': 'غير مذكورة',
    'admin.noDocs': 'لا توجد مستندات جامعة مرفوعة على الحساب.',
    'admin.docApprove': 'اعتماد المستند', 'admin.docReject': 'رفض المستند',
    'admin.docApproved': 'تم اعتماد المستند، وأصبح الحساب موثقًا.', 'admin.docRejected': 'تم رفض المستند.',
    'admin.docFailed': 'لم يُحفظ قرار المستند، حاول مرة أخرى.',
    'admin.docRejectPrompt': 'سبب رفض المستند (سيظهر للمتدرب):', 'admin.docRejectReason': 'اكتب سبب الرفض أولًا.',
    'admin.docNotAwaiting': 'هذا الحساب لم يعد في انتظار التوثيق.', 'admin.docNotPending': 'هذا المستند لم يعد قيد المراجعة.',
    'gate.waitChip': 'الحساب قيد المراجعة', 'gate.refusedChip': 'الحساب مرفوض',
    'gate.waitTitle': 'حسابك عند فريق mentoro للمراجعة',
    'gate.waitBody': 'بنشوف الجامعة وصورة الكارنيه، وأول ما نتأكد بنفتح لك التقديم على أي تخصص. لحد ساعتها كمّل بياناتك وارفع صورة الكارنيه من تحت.',
    'gate.waitBodyCard': 'بطاقتك وصلت يوم {date}، وفريق المراجعة بيدقق الجامعة والكارنيه. أول ما نتأكد بنفتح لك التقديم على أي تخصص، وتقدر تستبدل الصورة من تحت لو فيها حاجة غلط.',
    'gate.waitBodyCardRefused': 'بطاقتك محتاجة صورة أوضح. ارفع صورة تانية للكارنيه من تحت، وهنراجعها من جديد.',
    'gate.refusedTitle': 'ما قدرناش نأكد حسابك',
    'gate.refusedBody': 'المراجعة رفضت الحساب. ارفع صورة أوضح للكارنيه وهنراجعه تاني، والتقديم بيفتح بعد الموافقة.',
    'gate.missing': 'ناقص في بياناتك: {fields}.',
    'gate.field.full_name': 'الاسم', 'gate.field.university_name': 'الجامعة', 'gate.field.year_of_study': 'السنة الدراسية',
    'gate.complete': 'كمّل بياناتك',
    'gate.applyLocked': 'التقديم بعد تأكيد الحساب',
    'gate.completeFirst': 'كمّل بياناتك الأول، وبعدها تقدر تقدّم.',
    'card.previewAsk': 'دي الصورة اللي هنراجعها. تمام كده؟', 'card.previewOk': 'أيوه، ارفعها', 'card.previewAnother': 'اختار صورة تانية',
    'card.previewAlt': 'معاينة صورة الكارنيه',
    'card.delete': 'امسح', 'card.deleteConfirm': 'تمسح الملف ده؟ مش هتقدر ترجعه.', 'card.deleted': 'تم مسح الملف.', 'card.deleteFailed': 'تعذّر مسح الملف. جرّب تاني.',
    'card.lockedHint': 'الكارنيه المعتمد مش بيتمسح، لأنه هو اللي وثّق الحساب.',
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
    'logbooks.back': 'كل اللوجبوكات',
    'hub.progress': 'التقدم في خطة المنهج',
    'hub.sections': 'أقسام اللوجبوك',
    'hub.recent': 'آخر ما سجّلت',
    'hub.noRecent': 'لم تسجّل شيئًا بعد. أول جلسة أو حالة تكتبها تظهر هنا.',
    'hub.roadmap': 'الخطة السريرية',
    'hub.sessions': 'الجلسات السريرية',
    'hub.cases': 'الحالات السريرية',
    'hub.procedures': 'الإجراءات والمناقشات',
    'hub.emergency': 'الطوارئ',
    'hub.reflection': 'التأمل',
    'hub.open': 'افتح اللوجبوك',
    'hub.record': 'شهادة السجل',
    'record.issuing': 'جارٍ إصدار الشهادة…',
    'record.none': 'لا توجد قيود بعد. سجّل أول جلسة أو حالة قبل إصدار الشهادة.',
    'record.error': 'تعذّر إصدار الشهادة الآن. حاول مرة أخرى.',
    'record.demo': 'الإصدار يقرأ سجلك المحفوظ. هذه معاينة بلا قاعدة بيانات.',
    'hub.lastActivity': 'آخر تحديث {when}',
    'hub.ofTotal': '{done} من {total}',
    'hub.typeSession': 'جلسة سريرية',
    'hub.typeCase': 'حالة سريرية',
    'hub.typeProcedure': 'إجراء',
    'hub.typeDiscussion': 'مناقشة تعليمية',
    'hub.typeEmergency': 'تعرض طارئ',
    'hub.logged': 'مكتوب',
    'hub.notYet': 'لم يُكتب بعد',
    'empty.logbooksTitle': 'لا لوجبوك مفتوح بعد',
    'empty.logbooksHint': 'اطلب تخصصًا، ويُفتح لوجبوكه بعد موافقة فريق mentoro.',
    'empty.planTitle': 'خطة المنهج غير محمّلة',
    'empty.planHint': 'لم يُعثر على ملف المنهج لهذا اللوجبوك، فلا يمكن حساب التقدم. افتح اللوجبوك وسجّل بنودك، وسيظهر العدد عند تحميل الخطة.',
    'empty.queueTitle': 'لا طلبات جديدة الآن',
    'empty.queueHint': 'كل طلب جديد يصل هنا فورًا. المتدربون المعتمدون في التبويب الثاني.',
    'empty.queueAction': 'المتدربون المعتمدون',
    'empty.traineesTitle': 'لا متدربين معتمدين بعد',
    'empty.traineesHint': 'بعد أول موافقة يظهر المتدرب هنا، ويمكنك إلغاء وصوله في أي وقت.',
    'empty.traineesAction': 'الطلبات',
    'empty.specialtiesTitle': 'لا تخصصات متاحة الآن',
    'empty.specialtiesHint': 'لم تُضف تخصصات إلى المنصة بعد. راجع فريق mentoro.',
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
    'account.details': 'بياناتي', 'account.edit': 'تعديل البيانات', 'account.save': 'حفظ', 'account.cancel': 'إلغاء',
    'account.saved': 'تم حفظ بياناتك.', 'account.saveFailed': 'لم تُحفظ البيانات، حاول مرة أخرى.',
    'account.fillAll': 'اكتب الاسم والجامعة والسنة أولًا.', 'account.notProvided': 'غير مذكورة',
    'account.phoneHint': 'رقم مصري للواتساب، 11 رقمًا يبدأ بـ 01. يمكن تغييره ولا يمكن حذفه.',
    'account.specialties': 'التخصصات', 'account.specialtiesEmpty': 'لم تطلب أي تخصص بعد. اطلبه من تبويب التخصصات.',
    'account.specialtiesNote': 'فتح التخصص أو سحبه قرار فريق المنصة. أنت تطلبه من تبويب التخصصات، والقرار يظهر هنا.',
    'account.specialtyOpened': 'مفتوح لك، من تبويب اللوجبوك', 'account.specialtyRefused': 'مرفوض',
    'account.documents': 'مستند الجامعة', 'account.docMissing': 'لم ترفع بطاقة جامعتك بعد. ترفعها من الرئيسية.',
    'account.docLocked': 'بعد الإرسال لا يمكن تغييره؛ المراجعة لفريق mentoro.',
    'account.adminNote': 'أدوات الإدارة في لوحة الإدارة. هذه الشاشة لحسابك وتسجيل الخروج.',
    'field.faculty': 'الكلية', 'field.facultyPh': 'كلية الطب',
    'docStatus.PENDING': 'قيد المراجعة', 'docStatus.APPROVED': 'معتمد', 'docStatus.REJECTED': 'مرفوض',
    'admin.incomplete': 'بيانات الجامعة غير مكتملة', 'admin.waitedToday': 'اترفعت النهارده', 'admin.waitedDays': 'مستنية من {n} يوم',
    'admin.emptyQueue': 'لا توجد طلبات جديدة الآن.', 'admin.emptyTrainees': 'لا يوجد متدربون معتمدون بعد.',
    'admin.revoke': 'إلغاء الوصول',
    'admin.revokeConfirm': 'إلغاء وصول المتدرب؟ تبقى بياناته محفوظة ويصبح اللوجبوك للقراءة فقط.',
    'admin.approved': 'تمت الموافقة، وفُتح اللوجبوك للمتدرب.', 'admin.rejected': 'تم الرفض.',
    'admin.revoked': 'تم إلغاء الوصول.', 'admin.decideError': 'لم يُحفظ القرار، حاول مرة أخرى.',
    'admin.revokeError': 'تعذّر إلغاء الوصول الآن.',
    'admin.rejectReasonPrompt': 'سبب الرفض (سيظهر للمتدرب):',
    'admin.rejectReasonRequired': 'اكتب سبب الرفض أولًا حتى يراه المتدرب.',
    'admin.afterSpecialty': '{specialty} · {when}',
    'common.busy': 'جارٍ…',
    'time.now': 'الآن', 'time.minutes': 'من {n} دقيقة', 'time.hours': 'من {n} ساعة', 'time.days': 'من {n} يوم',
    'msg.requestSent': 'أُرسل طلبك إلى فريق mentoro. بعد قبولك يُفتح اللوجبوك هنا.',
    'msg.signupDone': 'وصل طلبك. بعد قبولك يُفتح هنا لوجبوك تخصصك.',
    'msg.confirmEmail': 'أرسلنا إليك بريد تأكيد. افتحه ثم سجّل دخولك.',
    'confirm.title': 'تأكيد بريدك الإلكتروني',
    'confirm.lede': 'أرسلنا رابط التأكيد إلى هذا البريد. افتح الرسالة واضغط الرابط، وبعدها سجّل دخولك. لو لم تجدها راجع مجلد الرسائل غير المرغوبة (Spam).',
    'confirm.wrong': 'هل البريد مكتوب بشكل خاطئ؟ ارجع وسجّل ببريد صحيح.',
    'confirm.resend': 'أعد إرسال الرابط',
    'confirm.resent': 'أرسلنا الرابط مرة أخرى.',
    'confirm.back': 'تسجيل الدخول',
    'confirm.resendNeedsEmail': 'اكتب بريدك أولًا ثم اضغط إعادة الإرسال.',
    'msg.signupError': 'حدثت مشكلة، حاول مرة أخرى.',
    'msg.loginError': 'البريد الإلكتروني أو كلمة المرور غير صحيح.',
    'msg.requestError': 'تعذّر إرسال الطلب الآن.',
    'admin.loadFailed': 'تعذّر تحميل الطلبات الآن. لم يُفقد أي طلب — أعد المحاولة.',
    'home.progressUnavailable': 'تعذّر تحميل تقدّمك الآن، والأرقام المعروضة ليست محدّثة.',
    'msg.emailNotConfirmed': 'لم يُفعّل بريدك بعد. افتح رابط التأكيد الذي أرسلناه إلى بريدك ثم سجّل الدخول.',
    'field.showPassword': 'إظهار',
    'field.hidePassword': 'إخفاء',
    'auth.forgot': 'نسيت كلمة السر؟',
    'auth.forgotNeedsEmail': 'اكتب بريدك أولًا ثم اضغط نسيت كلمة السر.',
    'auth.forgotSent': 'أرسلنا رابط إعادة التعيين إلى بريدك.',
    'auth.newPasswordTitle': 'كلمة سر جديدة',
    'auth.newPasswordLede': 'اختر كلمة سر جديدة لحسابك.',
    'auth.newPasswordSaved': 'تم تغيير كلمة السر.',
    'auth.linkExpired': 'الرابط انتهت صلاحيته أو اتستخدم قبل كده. اكتب بريدك واضغط نسيت كلمة السر لنبعتلك رابط جديد.',
    'wait.chip': 'قيد المراجعة',
    'wait.position': 'أنت في قائمة الانتظار رقم {n} لهذا التخصص.',
    'wait.title': 'طلبك وصل، وهو الآن عند فريق mentoro',
    'wait.body': 'تخصص {specialty} · أُرسل {when}.',
    'wait.bodyNoSpecialty': 'أُرسل طلبك {when}.',
    'wait.item1': 'نراجع بطاقة الجامعة وبياناتك، ثم نفتح لك اللوجبوك.',
    'wait.item2': 'سنراسلك على واتساب على الرقم الذي أدخلته عند التسجيل.',
    'week.title': 'أول أسبوع: من أين تبدأ',
    'week.lede': 'لا تبدأ بالمنهج كله. ابدأ بتسجيل واحد هذا الأسبوع.',
    'week.one': 'سجّل أول حالة شاهدتها، ولو كانت متابعة بسيطة.',
    'week.two': 'التسجيل الواحد يأخذ دقيقتين: الحالة، وما فعلته، وما تعلّمته.',
    'week.three': 'من يقرأه: فريق mentoro وملفك عند التقديم، ولا أحد غيرهم.',
    'home.rowComing': 'هذا التخصص لم يُفتح بعد.',
    'chip.coming': 'قريبًا',
    'admin.waNudge': 'رسالة واتساب',
    'admin.waSend': 'أرسل النتيجة على واتساب',
    'admin.waHint': 'الرسالة جاهزة بالعربي — افتحها وأرسلها من رقمك.',
    'admin.waNoPhone': 'لا يوجد رقم واتساب لهذا المتدرب.',
    'admin.traineeFallback': 'دكتور',
    'admin.waNudgeText': 'مرحبًا {name}، معك فريق mentoro. طلبك لتخصص {specialty} وصل ونحن نراجعه الآن. لو محتاج تعدّل أي بيانات، رد على الرسالة دي.',
    'admin.waApprove': 'أهلًا {name}، تم قبول طلبك في تخصص {specialty} على mentoro. افتح اللوجبوك من هنا: {portal} — ابدأ بتسجيل واحد هذا الأسبوع، والتسجيل بياخد دقيقتين.',
    'admin.waReject': 'مرحبًا {name}، راجعنا طلبك لتخصص {specialty} على mentoro.{note}',
    'msg.sessionExpired': 'انتهت الجلسة. سجّل الدخول من جديد.',
    'admin.retry': 'إعادة المحاولة',
    'msg.connection': 'إعدادات الاتصال بالخادم غير موجودة.',
    'msg.popup': 'منع المتصفح فتح النافذة. اسمح بالنوافذ المنبثقة وحاول مرة أخرى.',
    'msg.logbookRevoked': 'تم إيقاف وصولك لهذا اللوجبوك. تواصل مع الأدمن.',
    'msg.logbookNotAllowed': 'تعذر فتح اللوجبوك. حدّث الصفحة وحاول مرة أخرى.',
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
    'msg.rateLimitWait': 'أرسلنا لك رابطًا الآن. استنى {n} ثانية قبل ما تطلب رابطًا جديدًا، وافتح آخر رسالة وصلتك.',
    'msg.rateLimit': 'طلبات كتير في وقت قصير. استنى شوية وحاول تاني.',
    'msg.notTrainee': 'الحساب غير مهيأ كحساب متدرب بعد. سجّل الخروج ثم الدخول مرة أخرى.',
    'msg.alreadyHasAccess': 'لديك وصول إلى هذا التخصص بالفعل.',
    'msg.alreadyInQueue': 'عندك طلب للتخصص ده في القائمة بالفعل، مش محتاج تبعت تاني. تقدر تتابع حالته من صفحة التخصصات.',
    'msg.specialtyUnavailable': 'هذا التخصص غير متاح الآن. اختر تخصصًا آخر أو حاول لاحقًا.',
    'msg.profileIncomplete': 'أكمل اسمك وجامعتك وسنتك الدراسية.',
    'msg.profileNotSaved': 'أُنشئ حسابك، لكن بيانات الجامعة لم تُحفظ. أرسلها لفريق mentoro على واتساب.',
    'msg.phoneNotSaved': 'تم إنشاء حسابك، لكن رقم الموبايل لم يُحفظ. أرسله لفريق mentoro على واتساب.',
    'msg.uploadFailed': 'تعذّر رفع الملف. جرّب صورة أصغر أو صيغة أخرى.',
    'pick.title': 'اختر التخصص لإرسال طلبك', 'pick.lede': 'وصلت بطاقتك. اختر التخصص الذي تريد البدء به حتى يصل طلبك إلى فريق المراجعة.',
    'pick.choose': 'اختر التخصص', 'pick.send': 'أرسل الطلب', 'pick.none': 'اختر التخصص أولًا.',
    'admin.cardsCounts': '{a} حسابًا بانتظار البطاقة، و{b} بطاقة تنتظر قرارك، و{c} حسابًا بياناته ناقصة.',
    'admin.cardsCountsShort': '{b} بطاقة تنتظر قرارك · {a} بانتظار البطاقة · {c} ناقص',
    'admin.laneAll': 'الكل', 'admin.laneNoCard': 'بانتظار البطاقة', 'admin.laneCard': 'بطاقة تنتظر قرارك', 'admin.laneIncomplete': 'بيانات ناقصة',
    'admin.laneEmpty': 'مفيش حساب هنا دلوقتي.',
    'admin.cardSearch': 'ابحث بالاسم أو البريد أو الرقم', 'admin.cardSearchNone': 'مفيش حساب مطابق للبحث.',
    'admin.remindCard': 'تذكير بالبطاقة', 'admin.noPhone': 'مفيش رقم متسجل',
    'admin.cardThumb': 'بطاقة جامعية', 'admin.cardNotUploaded': 'لم تُرفع البطاقة',
    'admin.cardFileTitle': 'ملف الحساب', 'admin.cardFileBack': 'رجوع للوحة',
    'admin.cardFileGone': 'الحساب ده مش مستني قرار دلوقتي، وممكن تلاقيه في المعتمدين.',
    'admin.cardFileNoDoc': 'مفيش بطاقة مرفوعة للحساب ده.',
    'admin.fileSubmitted': 'تاريخ التسجيل', 'admin.fileCard': 'بطاقة الجامعة',
    'admin.fileNoSpecialty': 'لسه مختارش تخصص',
    'place.eyebrow': 'طلب {name}', 'place.title': 'مكان التدريب',
    'place.lede': 'اختار المحافظة كلها أو مدن معينة جواها، وأكتر من واحدة لو ينفع.',
    'place.governorate': 'المحافظة', 'place.chooseGov': 'اختار محافظة',
    'place.wholeGov': 'كل {gov}', 'place.pickGovFirst': 'اختار محافظة الأول علشان تشوف مدنها.',
    'place.noneYet': 'لسه ما اخترتش مكان.', 'place.submit': 'أرسل الطلب', 'place.cancel': 'رجوع',
    'place.required': 'مطلوب: لازم تختار محافظة واحدة على الأقل قبل ما تبعت الطلب.',
    'place.needOne': 'اختار محافظة واحدة على الأقل قبل ما تبعت الطلب.',
    'place.onFile': 'مكان التدريب', 'place.none': 'غير محدد',
    'admin.fileMissing': 'ناقص قبل الاعتماد',
    'admin.fileAttempts': 'كل المحاولات',
    'admin.fileAttemptsNone': 'مفيش محاولات مسجّلة.',
    'admin.fileAttemptSubmitted': 'اتقدّم {when}',
    'admin.fileAttemptDecided': 'اتقرّر {when}',
    'admin.fileMissingHint': 'ده مش مانع للاعتماد. لو اعتمدته من غير البطاقة، السجل هيسجّل إنك اعتمدته من غير مستند.',
    'admin.approveNoDoc': 'اعتماد من غير بطاقة',
    'admin.approveNoDocHint': 'الحساب هيتوثّق على مسؤوليتك، والملف هيفضل مبيّن اللي كان ناقص.',
    'admin.approveNoDocConfirm': 'تعتمد الحساب ده من غير بطاقة؟',
    'admin.approveNoDocDone': 'اتعمد الحساب من غير بطاقة.',
    'admin.approveNoDocFailed': 'مقدرناش نعتمد الحساب.',
    'admin.missingUniversity': 'الجامعة ناقصة', 'admin.missingYear': 'السنة ناقصة',
    'admin.laneIncompleteHint': 'أي حساب ينقصه حقل مطلوب يظهر هنا.',
    'admin.waCardNudge': 'أهلًا، معاك فريق mentoro. حسابك على المنصة مستني المراجعة، وناقصه بس صورة بطاقة الجامعة أو إيصال القيد. ارفعها من صفحة حسابك، وأول ما نراجعها يتفتح لك لوجبوك تخصصك.',
    'admin.tabCards': 'الحسابات الجديدة · {n}', 'admin.cardsLede': 'كل حساب جديد يظهر هنا من لحظة تسجيله: اسمه وبريده وجامعته وسنته وبطاقته. اعتماد البطاقة يوثّق الحساب ويفتح له التقديم على التخصصات، ورفضها يرجّعه مرفوضًا مع إمكانية رفع بطاقة أوضح.',
    'admin.cardStatus': 'البطاقة', 'admin.cardOk': 'معتمدة', 'admin.cardPending': 'قيد المراجعة', 'admin.cardNone': 'لم تُرفع', 'admin.cardRejected': 'مرفوضة',
    'admin.cardGo': 'راجع البطاقة', 'admin.approveNeedsCard': 'اعتمد بطاقة المتدرب أولًا من تبويب الحسابات الجديدة، ثم وافق على التخصص.',
    'admin.cardMissing': 'لم يرفع بطاقة الجامعة بعد، ولا يمكن اعتماد الحساب قبلها.',
    'admin.noRequestYet': 'لم يطلب تخصصًا بعد', 'empty.verifiedTitle': 'مفيش حسابات موثقة لسه', 'empty.verifiedHint': 'أي حساب تعتمده يظهر هنا، حتى لو ما قدّمش على تخصص.', 'empty.cardsTitle': 'لا حسابات جديدة تنتظر المراجعة', 'empty.cardsHint': 'أي حساب جديد يظهر هنا من لحظة تسجيله، سواء رفع بطاقته أم لا.',
    'admin.noTemplate': 'لوجبوك هذا التخصص لم يُنشر بعد. انشر نسخة المنهج أولًا.',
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
    'msg.specialtiesUnavailable': 'تعذّر تحميل قائمة التخصصات. اسحب لأسفل لتحديث الصفحة.',
    'admin.adminsLink': 'المشرفون',
    'admin.reportsLink': 'التقارير',
    'admin.adminsEyebrow': 'لوحة الإدارة',
    'admin.adminsTitle': 'المشرفون',
    'admin.adminsLede': 'كل من يستطيع فتح لوحة الإدارة، وما يُسمح له بفعله بالضبط.',
    'admin.adminsOwnerNote': 'إدارة المشرفين لك وحدك: لا يستطيع مشرف آخر إضافة مشرف أو تغيير صلاحياته أو إزالته.',
    'admin.adminsAddHeading': 'إضافة مشرف',
    'admin.adminsEmail': 'بريد الحساب',
    'admin.adminsEmailHint': 'الحساب لازم يكون مسجلًا على المنصة ومؤكدًا للبريد. الأفضل أن يسجل بنفسه أولًا.',
    'admin.adminsAddAction': 'أضِفه كمشرف',
    'admin.adminsAdded': 'أُضيف {name} مشرفًا.',
    'admin.adminsListHeading': 'المشرفون',
    'admin.adminsOwner': 'المالك',
    'admin.adminsAdmin': 'مشرف',
    'admin.adminsAllPermissions': 'كل الصلاحيات',
    'admin.adminsNoPermissions': 'بدون صلاحيات',
    'admin.adminsSave': 'حفظ الصلاحيات',
    'admin.adminsSaved': 'حُفظت صلاحيات {name}.',
    'admin.adminsUnchanged': 'لا تغيير في الصلاحيات.',
    'admin.adminsRemove': 'إزالة الوصول',
    'admin.adminsRemoveHeading': 'إزالة {name} من الإدارة',
    'admin.adminsRemoveBody': 'يفقد الوصول إلى لوحة الإدارة فورًا. حساب المتدرب أو الطبيب الخاص به لا يتغير.',
    'admin.adminsRemoveReason': 'السبب (يظهر في السجل)',
    'admin.adminsRemoveTyped': 'اكتب بريده للتأكيد: {email}',
    'admin.adminsRemoveAction': 'أزِل الوصول',
    'admin.adminsCancel': 'إلغاء',
    'admin.adminsRemoved': 'أُزيل وصول {name}.',
    'admin.adminsActivityHeading': 'آخر التغييرات',
    'admin.adminsActivityEmpty': 'لا تغييرات مسجلة بعد.',
    'admin.adminsActivityGranted': '{actor} أضاف {target} مشرفًا',
    'admin.adminsActivityChanged': '{actor} غيّر صلاحيات {target}',
    'admin.adminsActivityRevoked': '{actor} أزال وصول {target}',
    'admin.adminsFailed': 'لم يُحفظ التغيير. حاول مرة أخرى.',
    'admin.adminsNoPermission': 'صلاحيتك الحالية لا تسمح بهذا الإجراء.',
    'admin.adminsNoAccount': 'لا يوجد حساب بهذا البريد. اطلب منه التسجيل وتأكيد البريد أولًا.',
    'admin.adminsUnconfirmed': 'هذا الحساب لم يؤكد بريده بعد.',
    'admin.adminsNoProfile': 'هذا الحساب لا يملك ملفًا بعد.',
    'admin.adminsAlready': 'هذا الحساب مشرف بالفعل.',
    'admin.adminsNotAdmin': 'هذا الحساب ليس مشرفًا نشطًا.',
    'admin.adminsBadEmail': 'اكتب بريدًا صحيحًا.',
    'admin.adminsYou': 'أنت',
    'admin.adminsReadOnly': 'عرض فقط',
    'admin.adminsNoArea': 'لا تملك صلاحية لأي شاشة في لوحة الإدارة بعد. اطلب من المالك منحك ما تحتاجه.',
    'admin.adminsEmpty': 'لا يوجد مشرفون غيرك.',
    'admin.adminsNobody': '—',
    'admin.reportsTitle': 'التقارير',
    'admin.reportsLede': 'أرقام المنصة الآن. القراءة فقط، ولا تغيّر شيئًا.',
    'admin.reportsEmpty': 'لا أرقام بعد.',
    'admin.reportsCards': 'بطاقات تنتظر المراجعة',
    'admin.reportsRequests': 'طلبات تنتظر القرار',
    'admin.reportsTrainees': 'حسابات موثقة',
    'admin.reportsEnrollments': 'تسجيلات نشطة',
    'admin.reportsDoctors': 'أطباء ظاهرون على الصفحة',
    'admin.reportsSpecialties': 'تخصصات مفتوحة',
    'admin.reportsEntries': 'تسجيلات في آخر ٧ أيام',
    'admin.reportsWhen': 'محسوبة {when}',
    'perm.APPROVE_REQUESTS': 'اعتماد طلبات المتدربين',
    'perm.APPROVE_REQUESTS.hint': 'مراجعة بطاقة الجامعة، وقبول أو رفض طلبات التخصصات، وإلغاء الوصول.',
    'perm.MANAGE_DOCTORS': 'إدارة الأطباء',
    'perm.MANAGE_DOCTORS.hint': 'إضافة طبيب أو تعديل بياناته وصوره وظهوره على صفحة الأطباء.',
    'perm.MANAGE_ENROLLMENTS': 'إدارة التسجيلات',
    'perm.MANAGE_ENROLLMENTS.hint': 'فتح التخصصات للمتدربين، وإسناد اللوجبوك، والتدريبات والمواعيد.',
    'perm.VIEW_REPORTS': 'عرض التقارير',
    'perm.VIEW_REPORTS.hint': 'قراءة الأرقام والسجلات بدون أي قرار أو تعديل.',
  },
  en: {
    'nav.home': 'Home', 'nav.logbooks': 'Logbooks', 'nav.specialties': 'Specialties',
    'nav.admin': 'Admin', 'nav.account': 'Account', 'nav.lang': 'العربية',
    'nav.portfolio': 'Portfolio',
    'portfolio.title': 'My portfolio',
    'portfolio.lede': 'Every specialty you have trained in, on one page: sessions, cases and procedures, curriculum progress, and the last saved activity.',
    'portfolio.print': 'Print or save as PDF',
    'portfolio.totalSpecialties': 'Specialties', 'portfolio.totalSessions': 'Sessions',
    'portfolio.totalCases': 'Cases', 'portfolio.totalProcedures': 'Procedures',
    'portfolio.totalEmergency': 'Emergency',
    'portfolio.emptyTitle': 'No training yet',
    'portfolio.emptyHint': 'Once a specialty is approved, your record appears here: sessions, cases, procedures and curriculum progress.',
    'portfolio.emptyCard': 'Nothing saved in this specialty yet.',
    'portfolio.lastActivity': 'Last activity: {when}',
    'portfolio.noActivity': 'No activity saved yet',
    'portfolio.statusActive': 'In progress', 'portfolio.statusCompleted': 'Completed',
    'portfolio.statusCancelled': 'Cancelled', 'portfolio.statusOther': 'Under review',
    'portfolio.roadmap': 'Curriculum: {done} of {total}',
    'portfolio.ownerNote': 'This page is yours alone. There is no shareable link and no copy is sent anywhere. Use the print button to print or save it as a PDF.',
    'meta.title': 'mentoro — Trainee portal',
    'auth.tagline': 'Clinical mentorship in Egypt',
    'auth.signupTitle': 'Start your training',
    'auth.signupLede': 'Register your details. The mentoro team reviews your request, and your specialty logbook opens once you are approved.',
    'auth.loginTitle': 'Welcome back',
    'auth.loginLede': 'Sign in to pick up where you left off.',
    'field.name': 'Full name', 'field.namePh': 'As it appears at your faculty',
    'field.email': 'Email', 'field.phone': 'Mobile (WhatsApp)',
    'field.emailInvalid': 'That email address does not look right. Check it before you continue; the confirmation goes to the address you type.',
    'field.emailTypo': 'Did you mean {email}? Tap it if that is the right one.',
    'field.emailDisposable': 'That is a throwaway mailbox that stops working after a while, so we could never reach you there. Use your real address.',
    'account.emailTitle': 'Account email', 'account.emailLede': 'If you typed the wrong address, fix it here. We send a confirmation to the new address, and the email changes when you open it.',
    'account.emailCurrent': 'Current email', 'account.emailNew': 'New email', 'account.emailSave': 'Send the confirmation',
    'account.emailSame': 'That is already the address on the account.', 'account.emailSent': 'We sent a confirmation to {email}. Open it and the address changes.',
    'account.emailFailed': 'The message did not send. Try again in a little while.',
    'field.phoneHint': 'Used for notifications only.', 'field.password': 'Password',
    'field.passwordPh': 'At least 8 characters', 'field.passwordHint': 'At least 8 characters', 'field.university': 'University',
    'field.universityPh': 'Mansoura Medicine', 'field.year': 'Year of study',
    'field.specialty': 'Specialty to start with', 'field.specialtyPh': 'Choose a specialty',
    'field.specialtyHint': 'You can request another specialty later without a new account.',
    'year.1': 'First year', 'year.2': 'Second year', 'year.3': 'Third year', 'year.4': 'Fourth year', 'year.5': 'Fifth year',
    'year.6': 'Internship, year one', 'year.7': 'Internship, year two', 'year.8': 'Graduate',
    'field.gradYear': 'Graduation year', 'field.gradYearPh': '2025', 'msg.gradYearNeeded': 'Enter the graduation year with four digits, like 2025.',
    'consent': 'I agree that no patient data goes into the logbook: no names, file numbers, or identifying photos.',
    'auth.submitSignup': 'Send request', 'auth.submitLogin': 'Sign in',
    'auth.google': 'Continue with Google', 'auth.or': 'or',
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
    'home.meter': '{done} · {sessions}',
    'home.meterTotal': '{done} of {total} curriculum items · {sessions}',
    'home.open': 'Open the logbook', 'home.openNewTab': 'Opens in a new tab', 'home.specialties': 'Specialties',
    'home.available': '{n} available', 'home.rowOpen': 'Open · {n} training',
    'home.rowPending': 'Your request is with the mentoro team', 'home.rowLocked': 'Needs approval to open',
    'home.request': 'Request access', 'home.caption': '{university} · year {year}',
    'chip.approved': 'Approved', 'chip.open': 'Open', 'chip.review': 'Under review',
    'admin.eyebrow': 'Admin', 'admin.title': 'Requests', 'admin.cardsTitle': 'New accounts',
    'admin.lede': 'One row per trainee. Open a profile to see every specialty they asked for and decide on each one.',
    'admin.traineesTitle': 'Trainees', 'admin.traineesLede': 'One row per approved trainee. Open a profile to see their specialties, their record, and the decision.',
    'admin.backToList': 'Back to requests and trainees',
    'admin.profileLede': 'Every specialty on its own, with its state and its controls.',
    'admin.specialtiesHeading': 'Specialties', 'admin.cardHeading': 'University card',
    'admin.noSpecialties': 'No specialties on this account yet.',
    'admin.accountVerified': 'Account verified', 'admin.accountPending': 'Account under verification', 'admin.accountRejected': 'Verification refused',
    'admin.stateRequested': 'Under review', 'admin.stateApproved': 'Approved', 'admin.stateOpen': 'Logbook open',
    'admin.stateRejected': 'Refused', 'admin.stateRevoked': 'Revoked',
    'admin.requestedWhen': 'Requested {when}', 'admin.decidedWhen': 'Decided {when}', 'admin.reasonLine': 'Reason: {note}',
    'admin.openProfile': 'Open profile',
    'admin.mentorPlaces': 'Clinic places', 'admin.mentorPlacesHint': 'Every city where the doctor has a clinic. Pick the governorate alone if they take trainees anywhere in it.',
    'admin.mentorPlacesFailed': 'The doctor was saved, but the places were not. Try again.',
    'admin.coverageLine': '{n} requests sit in governorates with no approved doctor.', 'admin.coverageAllCovered': 'Every open request is in a governorate that has a doctor.',
    'admin.mentorsTitle': 'Doctors', 'admin.mentorsLede': 'Every doctor here appears on the public doctors page while their profile is visible.',
    'admin.mentorsLink': 'Doctors', 'admin.mentorsBack': 'Back to requests and trainees',
    'admin.mentorsEmpty': 'No doctors yet', 'admin.mentorsEmptyHint': 'Add a doctor and their details appear on the public page.',
    'admin.mentorAdd': 'Add a doctor', 'admin.mentorEdit': 'Edit doctor', 'admin.mentorSave': 'Save', 'admin.mentorCancel': 'Cancel',
    'admin.mentorPublicToggle': 'Visible on the doctors page', 'admin.mentorPublicChip': 'Visible', 'admin.mentorHiddenChip': 'Hidden',
    'admin.mentorName': 'Name (English)', 'admin.mentorNameAr': 'Name (Arabic)',
    'admin.mentorTitleField': 'Title or role', 'admin.mentorInstitution': 'Institution (English)', 'admin.mentorInstitutionAr': 'Institution (Arabic)',
    'admin.mentorSpecialty': 'Specialty', 'admin.mentorNoSpecialty': 'No specialty',
    'admin.mentorBio': 'Short bio', 'admin.mentorAvailability': 'Availability line', 'admin.mentorAvailabilityHint': 'One short line, e.g. Sat and Tue, 5-8 pm.',
    'admin.mentorPhoto': 'Photo', 'admin.mentorPhotoHint': 'JPG, PNG or WebP, up to 4 MB.',
    'admin.mentorNameRequired': 'Enter the name first.', 'admin.mentorSaved': 'Doctor saved.', 'admin.mentorSaveFailed': 'Not saved. Try again.',
    'admin.mentorPhotoFailed': 'Saved, but the photo did not upload. Open Edit and try again.',
    'admin.mentorPhotoType': 'The photo must be a JPG, PNG or WebP.', 'admin.mentorPhotoSize': 'The photo is larger than 4 MB.',
    'admin.tabRequests': 'Requests · {n}', 'admin.tabTrainees': 'Trainees · {n}',
    'admin.tabApplicants': 'Applicants · {n}', 'admin.applicantsTitle': 'Applicants',
    'admin.tabVerified': 'Verified · {n}', 'admin.verifiedTitle': 'Verified accounts',
    'admin.verifiedLede': 'Everyone you have accepted, even if they never applied to a specialty. Open any row for their account file.',
    'admin.verifiedSearch': 'Search by name, email or university',
    'admin.verifiedCounts': '{a} verified · {b} of them have not applied to anything',
    'admin.verifiedApplied': 'Applied to {n} specialties',
    'admin.verifiedNoApplication': 'No applications',
    'admin.verifiedGap': 'Missing details',
    'admin.applicantsLede': 'Everyone who applied, in order. The earliest application comes first, and you can move anyone or put them at an exact position.',
    'admin.appPosition': 'Position', 'admin.appSaveRank': 'Save position', 'admin.appRankSaved': 'Position saved.',
    'admin.appPlace': 'Place in line: {n}', 'admin.appPlaceLabel': 'Place in line',
    'admin.appOrderLabel': 'Application number',
    'admin.appOrderHint': 'The order this application took in the specialty log. It grows as older applications close, and it is not their place in line.',
    'admin.appAccept': 'Accept', 'admin.appDecline': 'Decline',
    'admin.appAcceptConfirm': 'Accept {name}? They take the first mentor seat that is free, and join the waiting list if every seat in that specialty is taken.',
    'admin.appDeclineConfirm': 'Decline {name}? They leave the list, and an accepted seat frees up for whoever is next.',
    'admin.appAcceptDone': 'Applicant accepted.', 'admin.appDeclineDone': 'Applicant declined.',
    'admin.appFailed': 'That action did not go through. Nothing changed, so it is safe to try again.',
    'admin.appOpenProfile': 'Open profile', 'admin.appBack': 'Back to applicants',
    'admin.appOpenProfileNewTab': 'Opens in a new tab',
    'admin.appAllFull': 'Every approved doctor in this specialty is full, so accepting puts this applicant in the numbered waiting list.',
    'admin.appNotFound': 'That application from the link is not in the queue. Back to the applicants list.',
    'admin.appAccountTitle': 'Account', 'admin.appApplicationTitle': 'Application',
    'admin.appDocsTitle': 'Card and documents',
    'admin.appEmail': 'Email', 'admin.appSpecialty': 'Specialty', 'admin.appPhone': 'Mobile',
    'admin.appAccountCreatedLabel': 'Account created', 'admin.appAccountStatus': 'Account status',
    'admin.appUniversity': 'University', 'admin.appYear': 'Year of study', 'admin.appGradYear': 'Graduation year',
    'admin.appSubmittedLabel': 'Submitted', 'admin.appStatusLabel': 'Application status',
    'admin.appMentorLabel': 'Mentor', 'admin.appWaitingLabel': 'Waiting number', 'admin.appOfferLabel': 'Offer ends',
    'admin.appNoCard': 'No university card uploaded for this account.',
    'admin.appViewCard': 'View image',
    'admin.appDocUniversityId': 'University card', 'admin.appDocEnrollment': 'Enrollment letter', 'admin.appDocOther': 'Other document',
    'admin.appDocsCount': '{n} documents',
    'admin.appVerifyHint': 'Approving the university card here is what marks the account verified; rejecting it marks it rejected.',
    'admin.appDocsHint': 'The image opens through a one-minute signed request; there is no permanent link.',
    'admin.appDemoImage': 'Placeholder image in demo mode only.',
    'acct.PENDING_VERIFICATION': 'Awaiting verification', 'acct.VERIFIED': 'Verified',
    'acct.REJECTED': 'Rejected', 'acct.SUSPENDED': 'Suspended',
    'admin.appGroupCount': '{n} applicants', 'admin.appGroupWaiting': '{n} waiting',
    'admin.appGroupPending': '{n} awaiting a decision',
    'admin.appGroupHint': 'Each specialty is its own section. Tap a specialty to see its applicants and their order.',
    'admin.appHasAccount': 'Account on file', 'admin.appNoAccount': 'No account',
    'admin.appSubmitted': 'Applied {when}', 'admin.appMentor': 'Mentor: {mentor}',
    'admin.appWaiting': 'Waiting list #{n}', 'admin.appOfferUntil': 'Offer expires {when}',
    'admin.appUnderReview': 'Under review', 'admin.appWaitingStatus': 'Waiting',
    'admin.appOffered': 'Offer sent', 'admin.appAccepted': 'Accepted', 'admin.appDeclined': 'Declined', 'admin.appExpired': 'Offer expired',
    'admin.appEmptyTitle': 'No applicants yet', 'admin.appEmptyHint': 'The first application from a new trainee account shows up here in its place in the queue.',
    'admin.capacityTitle': 'Capacity', 'admin.capacityLede': 'How many trainees each mentor takes per specialty. When a mentor is full, applicants move to the numbered waiting list.',
    'admin.capacitySeats': 'Seats', 'admin.capacityTaken': '{taken} of {seats} taken', 'admin.capacitySave': 'Save',
    'admin.capacityNone': 'No capacity set yet. Add a mentor, a specialty and a number of seats to start accepting.',
    'admin.capacityMissing': 'No seats are set for this specialty yet. Set seats for an approved mentor first.',
    'admin.mentorNotApproved': 'That mentor is not approved to train yet.',
    'admin.capacityNoMentors': 'No approved mentor is available to hold seats.',
    'admin.capacityAdd': 'Add capacity', 'admin.capacityMentor': 'Mentor', 'admin.capacitySpecialty': 'Specialty',
    'admin.capacitySaved': 'Capacity saved.', 'admin.capacityFailed': 'Capacity was not saved. Nothing changed.',
    'admin.tabSpecialties': 'Specialties · {n}', 'admin.specialtyTitle': 'Specialties', 'admin.specialtyLede': 'Every specialty and where it stands. Opening one publishes its logbook version and makes it assignable, so trainees can request it.',
    'admin.specialtyOpen': 'Open to trainees', 'admin.specialtyOpenConfirm': 'Open {specialty} to trainees? Its logbook becomes requestable.',
    'admin.specialtyOpened': '{specialty} is open to trainees.', 'admin.specialtyOpenFailed': 'The specialty was not opened. Try again.',
    'admin.specialtyStateOpen': 'Open to trainees', 'admin.specialtyStateDraft': 'Draft, not open yet', 'admin.specialtyStateNone': 'No logbook',
    'admin.specialtyNoVersion': 'This specialty has no HTML version, so it cannot be opened from here.',
    'admin.approve': 'Approve and open the logbook', 'admin.reject': 'Reject',
    'admin.viewImage': 'View image', 'admin.imageError': 'Could not open the image right now.',
    'admin.imageHint': 'The link is valid for 60 seconds and is never stored.',
    'admin.university': 'University', 'admin.faculty': 'Faculty', 'admin.year': 'Year',
    'admin.email': 'Email', 'admin.notProvided': 'Not provided',
    'admin.noDocs': 'No university documents uploaded on this account.',
    'admin.docApprove': 'Approve doc', 'admin.docReject': 'Refuse doc',
    'admin.docApproved': 'Document approved. The account is now verified.', 'admin.docRejected': 'Document refused.',
    'admin.docFailed': 'The document decision was not saved. Try again.',
    'admin.docRejectPrompt': 'Reason for refusing the document (the trainee sees it):', 'admin.docRejectReason': 'Write the reason first.',
    'admin.docNotAwaiting': 'This account is no longer awaiting verification.', 'admin.docNotPending': 'This document is no longer under review.',
    'gate.waitChip': 'Account under review', 'gate.refusedChip': 'Account refused',
    'gate.waitTitle': 'Your account is with the mentoro team',
    'gate.waitBody': 'We check your university and your university card. Applying to any specialty opens once we confirm your account. In the meantime, complete your details and upload your card below.',
    'gate.waitBodyCard': 'Your card reached us on {date}. The team is checking your university and your card; applying opens once it is confirmed, and you can replace the image below if it is the wrong one.',
    'gate.waitBodyCardRefused': 'Your card needs a clearer photo. Upload another one below and we will look at it again.',
    'gate.refusedTitle': 'We could not confirm your account',
    'gate.refusedBody': 'The review refused this account. Upload a clearer photo of your card and we will look again; applying opens after approval.',
    'gate.missing': 'Still missing: {fields}.',
    'gate.field.full_name': 'name', 'gate.field.university_name': 'university', 'gate.field.year_of_study': 'year of study',
    'gate.complete': 'Complete your details',
    'gate.applyLocked': 'Applying opens after approval',
    'gate.completeFirst': 'Complete your details first, then you can apply.',
    'card.previewAsk': 'This is the photo we will review. Is it right?', 'card.previewOk': 'Yes, upload it', 'card.previewAnother': 'Choose another',
    'card.previewAlt': 'Preview of the university card',
    'card.delete': 'Remove', 'card.deleteConfirm': 'Remove this file? You cannot undo it.', 'card.deleted': 'File removed.', 'card.deleteFailed': 'The file was not removed. Try again.',
    'card.lockedHint': 'An approved card stays, because it is what verified the account.',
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
    'logbooks.back': 'All logbooks',
    'hub.progress': 'Progress through the curriculum',
    'hub.sections': 'Logbook sections',
    'hub.recent': 'What you logged last',
    'hub.noRecent': 'Nothing logged yet. Your first session or case shows up here.',
    'hub.roadmap': 'Clinical roadmap',
    'hub.sessions': 'Clinical sessions',
    'hub.cases': 'Clinical cases',
    'hub.procedures': 'Procedures and discussions',
    'hub.emergency': 'Emergency',
    'hub.reflection': 'Reflection',
    'hub.open': 'Open the logbook',
    'hub.record': 'Training record',
    'record.issuing': 'Issuing the record…',
    'record.none': 'Nothing logged yet. Log a session or a case before issuing the record.',
    'record.error': 'The record could not be issued. Try again.',
    'record.demo': 'Issuing reads your stored logbook. This preview has no database behind it.',
    'hub.lastActivity': 'Last update {when}',
    'hub.ofTotal': '{done} of {total}',
    'hub.typeSession': 'Clinical session',
    'hub.typeCase': 'Clinical case',
    'hub.typeProcedure': 'Procedure',
    'hub.typeDiscussion': 'Teaching discussion',
    'hub.typeEmergency': 'Emergency exposure',
    'hub.logged': 'Written',
    'hub.notYet': 'Not written yet',
    'empty.logbooksTitle': 'No logbook open yet',
    'empty.logbooksHint': 'Request a specialty and its logbook opens once the mentoro team approves you.',
    'empty.planTitle': 'The curriculum plan is not loaded',
    'empty.planHint': 'No curriculum file was found for this logbook, so progress cannot be counted. Open the logbook and keep logging; the count appears once the plan loads.',
    'empty.queueTitle': 'No new requests right now',
    'empty.queueHint': 'Every new request lands here. Approved trainees are in the second tab.',
    'empty.queueAction': 'Approved trainees',
    'empty.traineesTitle': 'No approved trainees yet',
    'empty.traineesHint': 'Once you approve someone they appear here, and you can revoke access at any time.',
    'empty.traineesAction': 'Requests',
    'empty.specialtiesTitle': 'No specialties available',
    'empty.specialtiesHint': 'No specialties have been added to the platform yet. Check with the mentoro team.',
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
    'account.details': 'My details', 'account.edit': 'Edit details', 'account.save': 'Save', 'account.cancel': 'Cancel',
    'account.saved': 'Your details are saved.', 'account.saveFailed': 'The details were not saved. Try again.',
    'account.fillAll': 'Fill in your name, university and year first.', 'account.notProvided': 'Not provided',
    'account.phoneHint': 'Egyptian WhatsApp number, 11 digits starting 01. It can be changed but not removed.',
    'account.specialties': 'Specialties', 'account.specialtiesEmpty': 'You have not requested a specialty yet. Request one from the Specialties tab.',
    'account.specialtiesNote': 'Opening or withdrawing a specialty is the platform team decision. You request it in the Specialties tab and the decision shows here.',
    'account.specialtyOpened': 'Open for you, in the Logbooks tab', 'account.specialtyRefused': 'Refused',
    'account.documents': 'University document', 'account.docMissing': 'You have not uploaded your university card yet. You upload it from the home screen.',
    'account.docLocked': 'Once sent it cannot be changed; review belongs to the mentoro team.',
    'account.adminNote': 'Admin tools live in the admin dashboard. This screen is your account and sign out.',
    'field.faculty': 'Faculty', 'field.facultyPh': 'Faculty of Medicine',
    'docStatus.PENDING': 'Under review', 'docStatus.APPROVED': 'Approved', 'docStatus.REJECTED': 'Refused',
    'admin.incomplete': 'University details incomplete', 'admin.waitedToday': 'Uploaded today', 'admin.waitedDays': 'Waiting {n} days',
    'admin.emptyQueue': 'No new requests right now.', 'admin.emptyTrainees': 'No approved trainees yet.',
    'admin.revoke': 'Revoke access',
    'admin.revokeConfirm': 'Revoke this trainee? Their data is kept and the logbook becomes read-only.',
    'admin.approved': 'Approved. The logbook opened for the trainee.', 'admin.rejected': 'Rejected.',
    'admin.revoked': 'Access revoked.', 'admin.decideError': 'The decision did not save. Try again.',
    'admin.revokeError': 'Could not revoke access right now.',
    'admin.rejectReasonPrompt': 'Reason for rejection (the trainee will see it):',
    'admin.rejectReasonRequired': 'Write a reason first so the trainee sees it.',
    'admin.afterSpecialty': '{specialty} · {when}',
    'common.busy': 'Working…',
    'time.now': 'just now', 'time.minutes': '{n} min ago', 'time.hours': '{n} h ago', 'time.days': '{n} d ago',
    'msg.requestSent': 'Your request went to the mentoro team. The logbook opens here once you are approved.',
    'msg.signupDone': 'Your request is in. Your specialty logbook opens here once you are approved.',
    'msg.confirmEmail': 'We sent a confirmation email. Open it, then sign in.',
    'confirm.title': 'Confirm your email',
    'confirm.lede': 'We sent a confirmation link to this address. Open the message, tap the link, then sign in. If you cannot find it, check your spam folder.',
    'confirm.wrong': 'Typed the address wrong? Go back and sign up with the right one.',
    'confirm.resend': 'Resend the link',
    'confirm.resent': 'We sent the link again.',
    'confirm.back': 'Sign in',
    'confirm.resendNeedsEmail': 'Enter your email first, then tap resend.',
    'msg.signupError': 'Something went wrong. Try again.',
    'msg.loginError': 'That email or password is not right.',
    'msg.requestError': 'Could not send the request right now.',
    'admin.loadFailed': 'Could not load the queue. Nothing is lost — retry.',
    'home.progressUnavailable': 'Could not load your progress. The numbers shown are not current.',
    'msg.emailNotConfirmed': 'Your email is not confirmed yet. Open the confirmation link we sent, then sign in.',
    'field.showPassword': 'Show',
    'field.hidePassword': 'Hide',
    'auth.forgot': 'Forgot your password?',
    'auth.forgotNeedsEmail': 'Enter your email first, then tap forgot password.',
    'auth.forgotSent': 'We sent a reset link to your email.',
    'auth.newPasswordTitle': 'New password',
    'auth.newPasswordLede': 'Choose a new password for your account.',
    'auth.newPasswordSaved': 'Your password was changed.',
    'auth.linkExpired': 'This link has expired or was already used. Enter your email and tap forgot password for a new one.',
    'wait.chip': 'Awaiting review',
    'wait.position': 'You are number {n} in line for this specialty.',
    'wait.title': 'Your request is in, and it is with the mentoro team',
    'wait.body': '{specialty} · sent {when}.',
    'wait.bodyNoSpecialty': 'Your request was sent {when}.',
    'wait.item1': 'We check your university card and details, then open your logbook.',
    'wait.item2': 'We will message you on WhatsApp at the number you signed up with.',
    'week.title': 'First week: where to start',
    'week.lede': 'Do not start with the whole curriculum. Start with one entry this week.',
    'week.one': 'Log the first case you saw, even a simple follow-up.',
    'week.two': 'One entry takes two minutes: the case, what you did, what you learned.',
    'week.three': 'Who reads it: the mentoro team and your application file. Nobody else.',
    'home.rowComing': 'This specialty is not open yet.',
    'chip.coming': 'Soon',
    'admin.waNudge': 'WhatsApp message',
    'admin.waSend': 'Send the outcome on WhatsApp',
    'admin.waHint': 'The message is written for you — open it and send it from your own number.',
    'admin.waNoPhone': 'No WhatsApp number on file for this trainee.',
    'admin.traineeFallback': 'doctor',
    'admin.waNudgeText': 'Hello {name}, this is the mentoro team. Your request for {specialty} is in and we are reviewing it now. Reply here if any of your details need changing.',
    'admin.waApprove': 'Hello {name}, your request for {specialty} on mentoro is approved. Open your logbook here: {portal} — start with one entry this week; one entry takes about two minutes.',
    'admin.waReject': 'Hello {name}, we reviewed your request for {specialty} on mentoro.{note}',
    'msg.sessionExpired': 'Your session expired. Please sign in again.',
    'admin.retry': 'Retry',
    'msg.connection': 'Server connection settings are missing.',
    'msg.popup': 'The browser blocked the window. Allow pop-ups and try again.',
    'msg.logbookRevoked': 'Your access to this logbook was stopped. Contact the admin.',
    'msg.logbookNotAllowed': 'The logbook could not be opened. Refresh the page and try again.',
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
    'msg.rateLimitWait': 'We just sent you a link. Wait {n} seconds before asking for another, and open the newest email.',
    'msg.rateLimit': 'Too many requests in a short time. Wait a little and try again.',
    'msg.notTrainee': 'This account is not set up as a trainee yet. Sign out and sign in again.',
    'msg.alreadyHasAccess': 'You already have access to this specialty.',
    'msg.alreadyInQueue': 'You already have an application for this specialty in the queue. You can follow its status on the specialties page.',
    'msg.specialtyUnavailable': 'This specialty is not available right now. Pick another or try later.',
    'msg.profileIncomplete': 'Complete your name, university and year of study.',
    'msg.profileNotSaved': 'Your account was created, but your university details were not saved. Send them to the mentoro team on WhatsApp.',
    'msg.phoneNotSaved': 'Your account was created, but your mobile number was not saved. Send it to the mentoro team on WhatsApp.',
    'msg.uploadFailed': 'The upload failed. Try a smaller image or another format.',
    'pick.title': 'Pick a specialty to send your request', 'pick.lede': 'Your card is in. Choose the specialty you want to start with so your request reaches the review team.',
    'pick.choose': 'Choose a specialty', 'pick.send': 'Send request', 'pick.none': 'Choose a specialty first.',
    'admin.cardsCounts': '{a} accounts waiting on a card, {b} cards waiting on your decision, {c} accounts with a required field empty.',
    'admin.cardsCountsShort': '{b} waiting on you · {a} waiting on a card · {c} incomplete',
    'admin.laneAll': 'All', 'admin.laneNoCard': 'Waiting on a card', 'admin.laneCard': 'Card waiting on you', 'admin.laneIncomplete': 'Incomplete',
    'admin.laneEmpty': 'No account here right now.',
    'admin.cardSearch': 'Search by name, email or phone', 'admin.cardSearchNone': 'No account matches that search.',
    'admin.remindCard': 'Remind about the card', 'admin.noPhone': 'No phone on file',
    'admin.cardThumb': 'University card', 'admin.cardNotUploaded': 'Card not uploaded',
    'admin.cardFileTitle': 'Account file', 'admin.cardFileBack': 'Back to the board',
    'admin.cardFileGone': 'This account is not waiting on a decision, and may be in the approved list.',
    'admin.cardFileNoDoc': 'No card was uploaded for this account.',
    'admin.fileSubmitted': 'Signed up', 'admin.fileCard': 'University card',
    'admin.fileNoSpecialty': 'No specialty chosen yet',
    'place.eyebrow': 'Request for {name}', 'place.title': 'Where would you train',
    'place.lede': 'Pick the whole governorate or the cities inside it, and more than one if that works.',
    'place.governorate': 'Governorate', 'place.chooseGov': 'Choose a governorate',
    'place.wholeGov': 'Anywhere in {gov}', 'place.pickGovFirst': 'Choose a governorate to see its cities.',
    'place.noneYet': 'Nothing picked yet.', 'place.submit': 'Send the request', 'place.cancel': 'Back',
    'place.required': 'Required: pick at least one governorate before sending the request.',
    'place.needOne': 'Pick at least one governorate before sending the request.',
    'place.onFile': 'Preferred place', 'place.none': 'Not specified',
    'admin.fileMissing': 'Missing before approval',
    'admin.fileAttempts': 'Every attempt',
    'admin.fileAttemptsNone': 'No attempts on record.',
    'admin.fileAttemptSubmitted': 'Applied {when}',
    'admin.fileAttemptDecided': 'Decided {when}',
    'admin.fileMissingHint': 'None of this blocks an approval. If you approve without the card, the record says no document backed it.',
    'admin.approveNoDoc': 'Approve without a card',
    'admin.approveNoDocHint': 'The account is verified on your word, and the file keeps showing what was missing.',
    'admin.approveNoDocConfirm': 'Approve this account without a card?',
    'admin.approveNoDocDone': 'Account approved without a card.',
    'admin.approveNoDocFailed': 'Could not approve the account.',
    'admin.missingUniversity': 'University missing', 'admin.missingYear': 'Year missing',
    'admin.laneIncompleteHint': 'Any account missing a required field shows here.',
    'admin.waCardNudge': 'Hello, this is the mentoro team. Your account is waiting for review and the only thing missing is a photo of your university card or enrolment receipt. Upload it from your account page and your specialty logbook opens as soon as we review it.',
    'admin.tabCards': 'New accounts · {n}', 'admin.cardsLede': 'Every new account shows here from the moment it signs up: name, email, university, year and card. Approving the card verifies the account and opens applying for specialties; rejecting it refuses the account and lets it upload a clearer card.',
    'admin.cardStatus': 'Card', 'admin.cardOk': 'Approved', 'admin.cardPending': 'Under review', 'admin.cardNone': 'Not uploaded', 'admin.cardRejected': 'Rejected',
    'admin.cardGo': 'Review card', 'admin.approveNeedsCard': 'Approve the trainee card first from the New accounts tab, then approve the specialty.',
    'admin.cardMissing': 'No university card uploaded yet. The account cannot be approved before the card.',
    'admin.noRequestYet': 'No specialty requested yet', 'empty.verifiedTitle': 'No verified accounts yet', 'empty.verifiedHint': 'Every account you approve shows here, even if it never applied to a specialty.', 'empty.cardsTitle': 'No new accounts waiting for review', 'empty.cardsHint': 'Every new account shows here from the moment it signs up, whether it uploaded a card or not.',
    'admin.noTemplate': 'This specialty logbook is not published yet. Publish a curriculum version first.',
    'admin.alreadyDecided': 'This request was already handled. Refresh the page.',
    'admin.reRequest': 'Repeat request - refused before',
    'admin.phone': 'WhatsApp',
    'home.rowRejected': 'Your request was refused',
    'home.reRequest': 'Request again',
    'home.reRequestConfirm': 'Your earlier request for this specialty was refused. Send a new one?',
    'home.rejectedNote': 'Reason: {note}',
    'home.rejectedNoNote': 'No reason was given.',
    'home.meter': '{done} · {sessions}',
    'home.rowOpen': 'Open · {n}',
    'home.available': '{n}',
    'home.ledeRefused': 'Your request was refused. The reason is shown below, and you can send a new one.',
    'msg.specialtiesUnavailable': 'The specialty list did not load. Pull down to refresh the page.',
    'admin.adminsLink': 'Administrators',
    'admin.reportsLink': 'Reports',
    'admin.adminsEyebrow': 'Admin',
    'admin.adminsTitle': 'Administrators',
    'admin.adminsLede': 'Everyone who can open the admin area, and exactly what each of them may do.',
    'admin.adminsOwnerNote': 'Managing administrators is yours alone: no other administrator can add one, change what one may do, or remove one.',
    'admin.adminsAddHeading': 'Add an administrator',
    'admin.adminsEmail': 'Account email',
    'admin.adminsEmailHint': 'The account has to exist on the platform with a confirmed email. Best if they sign up themselves first.',
    'admin.adminsAddAction': 'Add as administrator',
    'admin.adminsAdded': '{name} is now an administrator.',
    'admin.adminsListHeading': 'Administrators',
    'admin.adminsOwner': 'Owner',
    'admin.adminsAdmin': 'Administrator',
    'admin.adminsAllPermissions': 'Every permission',
    'admin.adminsNoPermissions': 'No permissions',
    'admin.adminsSave': 'Save permissions',
    'admin.adminsSaved': 'Saved {name}\'s permissions.',
    'admin.adminsUnchanged': 'Nothing changed.',
    'admin.adminsRemove': 'Remove access',
    'admin.adminsRemoveHeading': 'Remove {name} from administration',
    'admin.adminsRemoveBody': 'They lose access to the admin area immediately. Their trainee or doctor account is not touched.',
    'admin.adminsRemoveReason': 'Reason (shown in the log)',
    'admin.adminsRemoveTyped': 'Type their email to confirm: {email}',
    'admin.adminsRemoveAction': 'Remove access',
    'admin.adminsCancel': 'Cancel',
    'admin.adminsRemoved': 'Removed {name}.',
    'admin.adminsActivityHeading': 'Recent changes',
    'admin.adminsActivityEmpty': 'No changes recorded yet.',
    'admin.adminsActivityGranted': '{actor} added {target}',
    'admin.adminsActivityChanged': '{actor} changed {target}\'s permissions',
    'admin.adminsActivityRevoked': '{actor} removed {target}',
    'admin.adminsFailed': 'That change was not saved. Try again.',
    'admin.adminsNoPermission': 'Your administrator role does not allow that.',
    'admin.adminsNoAccount': 'No account uses that email. Ask them to sign up and confirm their email first.',
    'admin.adminsUnconfirmed': 'That account has not confirmed its email yet.',
    'admin.adminsNoProfile': 'That account has no profile yet.',
    'admin.adminsAlready': 'That account is already an administrator.',
    'admin.adminsNotAdmin': 'That account is not an active administrator.',
    'admin.adminsBadEmail': 'Enter a valid email address.',
    'admin.adminsYou': 'you',
    'admin.adminsReadOnly': 'Read only',
    'admin.adminsNoArea': 'You have no permission for any admin screen yet. Ask the owner for what you need.',
    'admin.adminsEmpty': 'No administrators besides you.',
    'admin.adminsNobody': '—',
    'admin.reportsTitle': 'Reports',
    'admin.reportsLede': 'The platform\'s numbers as they stand. Reading only, nothing changes.',
    'admin.reportsEmpty': 'No numbers yet.',
    'admin.reportsCards': 'Cards awaiting review',
    'admin.reportsRequests': 'Requests awaiting a decision',
    'admin.reportsTrainees': 'Verified accounts',
    'admin.reportsEnrollments': 'Active enrollments',
    'admin.reportsDoctors': 'Doctors shown on the page',
    'admin.reportsSpecialties': 'Specialties open',
    'admin.reportsEntries': 'Entries in the last 7 days',
    'admin.reportsWhen': 'Counted {when}',
    'perm.APPROVE_REQUESTS': 'Approve student requests',
    'perm.APPROVE_REQUESTS.hint': 'Review the university card, approve or refuse specialty requests, revoke access.',
    'perm.MANAGE_DOCTORS': 'Manage doctors',
    'perm.MANAGE_DOCTORS.hint': 'Add a doctor, edit their details and photos, set whether they show on the doctors page.',
    'perm.MANAGE_ENROLLMENTS': 'Manage enrollments',
    'perm.MANAGE_ENROLLMENTS.hint': 'Open specialties to trainees, assign logbooks, manage trainings and slots.',
    'perm.VIEW_REPORTS': 'View reports',
    'perm.VIEW_REPORTS.hint': 'Read the numbers and the records, with no decision and no change.',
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
  catalogue: [],
  access: [],
  myApplications: [],
  trainings: [],
  queue: [],
  documents: [],
  // Blob URLs for the card thumbnails already fetched this page life, keyed by trainee.
  cardThumbs: {},
  // The account file open on the new-accounts tab, by trainee profile id.
  cardOpen: null,
  fileHistory: null,
  fileHistoryFor: null,
  // Where the board was scrolled when a file was opened, so Back lands on the same row.
  cardBoardScroll: 0,
  adminTab: 'queue',
  // Everyone he has accepted, applied or not. Read on demand from admin_list_verified_accounts.
  verified: null,
  verifiedSearch: '',
  // Where an applicant wants to train: the reference list, and the picks of the request being
  // filled in right now.
  places: null,
  requestFor: null,
  placeGov: '',
  placePicks: [],
  adminPermissions: null,
  admins: null,
  adminActivity: [],
  adminAddEmail: '',
  adminRemove: null,
  reportSummary: null,
  adminMentors: null,
  applications: null,
  openApplicants: new Set(),
  applicantOpen: null,
  capacity: null,
  mentorDraft: null,
  hubInstance: null,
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
// Arabic copy carries Arabic-Indic digits and English copy Western ones, so a sentence never
// mixes 3 with ١٠. Dates go through the same rule.
const num = (value) => new Intl.NumberFormat(state.lang === 'ar' ? 'ar-EG' : 'en-US').format(Number(value) || 0);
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
  // The tab and the bookmark follow the language the page is actually in. index.html carries the
  // Arabic title, which is what a first paint shows before the stored language is applied.
  document.title = t('meta.title');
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
    days: ['الآن', 'من يوم', 'من يومين', 'من {n} أيام', 'من {n} يوم'],
    docs: ['لا مستندات', 'مستند واحد', 'مستندان', '{n} مستندات', '{n} مستندًا']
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
    days: ['just now', '1 d ago', '2 d ago', '{n} d ago', '{n} d ago'],
    docs: ['no documents', '1 document', '2 documents', '{n} documents', '{n} documents']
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
  // A reset requested again too soon, or past the hourly email cap, is not a server outage.
  if (code === 'over_email_send_rate_limit' || code === '429' || /only request this after|rate limit/i.test(message)) {
    const wait = Number((message.match(/after (\d+) seconds?/i) || [])[1] || 0);
    return wait ? t('msg.rateLimitWait').replace('{n}', String(wait)) : t('msg.rateLimit');
  }
  if (/user_already_exists|already registered|already been registered/i.test(message) || code === '422') return t('msg.emailTaken');
  if (/email not confirmed|email_not_confirmed/i.test(message)) return t('msg.emailNotConfirmed');
  if (code === '401' || /jwt expired|invalid jwt|token has expired|refresh token/i.test(message)) return t('msg.sessionExpired');
  if (/invalid login credentials|invalid_grant|invalid email or password/i.test(message)) return t('msg.loginError');
  if (/failed to fetch|networkerror|load failed|network request failed|aborted/i.test(message)) return t('msg.network');
  if (/no seat capacity is set/i.test(message)) return t('admin.capacityMissing');
  if (/not approved to train/i.test(message)) return t('admin.mentorNotApproved');
  if (/no published logbook/i.test(message)) return t('admin.noTemplate');
  if (/already been decided/i.test(message)) return t('admin.alreadyDecided');
  if (/already have access/i.test(message)) return t('msg.alreadyHasAccess');
  // Applying twice: the queue already holds this one. Saying "request failed" leaves the
  // trainee tapping again, because nothing on their screen shows the application that exists.
  if (/live application for that specialty/i.test(message)) return t('msg.alreadyInQueue');
  if (/only an active trainee|active trainee session required/i.test(message)) return t('msg.notTrainee');
  if (/not available|no longer available/i.test(message)) return t('msg.specialtyUnavailable');
  if (/valid egyptian mobile number/i.test(message)) return t('field.phoneInvalid');
  // The database's own guard on the signup email (migration 20261207020000).
  if (/signup email address rejected/i.test(message)) return t('field.emailInvalid');
  if (/not awaiting identity verification/i.test(message)) return t('admin.docNotAwaiting');
  if (/not pending review/i.test(message)) return t('admin.docNotPending');
  // The apply door is shut until the account is approved and the profile is complete.
  if (/still being reviewed/i.test(message)) return t('gate.applyLocked');
  if (/complete your profile before applying/i.test(message)) return t('gate.completeFirst');
  if (/complete your name/i.test(message)) return t('account.fillAll');
  if (/complete your name/i.test(message)) return t('msg.profileIncomplete');
  return t(fallbackKey);
}

function shell(body, { tabbar = null, screen = null } = {}) {
  app.innerHTML = `
    <div class="shell${tabbar ? ' shell--nav' : ''}${screen ? ` screen-${screen}` : ''}">
      <header class="topbar">
        <div class="topbar-in">
          <a class="brand" href="./" aria-label="mentoro"><img src="/mentoro_lockup.png" alt="mentoro"></a>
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

/* ------------------------------------------------------------------ routing
   The address bar is the router. Every navigation writes a hash, so the browser's own back
   button walks back through the app instead of leaving it, a page survives a refresh where it
   stands, and a link can be pasted into another tab. Scroll position is remembered per route,
   which is what puts him back where he was when he returns to a list. */
const scrollMemory = new Map();
let lastAppliedHash = null;
// True while a hash change is being applied because the browser moved through history, which is
// the only time the queue should pull focus back to the row the administrator left.
let historyDriven = false;

function parseRoute() {
  const bare = String(location.hash || '').replace(/^#/, '');
  if (!bare) return { segs: [], params: new URLSearchParams() };
  // The first applicant link shipped as #applicant=<id>; it keeps working.
  if (bare.startsWith('applicant=')) {
    return { segs: ['admin', 'applicants', decodeURIComponent(bare.slice('applicant='.length))], params: new URLSearchParams() };
  }
  const [path, query] = bare.replace(/^\//, '').split('?');
  return { segs: path.split('/').filter(Boolean), params: new URLSearchParams(query || '') };
}

function routeHash(segs, params) {
  const query = params && Object.keys(params).length ? `?${new URLSearchParams(params)}` : '';
  return `#/${segs.filter(Boolean).join('/')}${query}`;
}

const hashKey = () => location.hash || '#/';

function writeHash(hash, { replace = false } = {}) {
  if (location.hash === hash) return;
  scrollMemory.set(hashKey(), window.scrollY);
  lastAppliedHash = hash;
  if (replace && history.replaceState) history.replaceState(null, '', hash);
  else location.hash = hash;
}

function restoreScroll(hash) {
  const y = scrollMemory.get(hash);
  if (!y) return;
  requestAnimationFrame(() => window.scrollTo({ top: y }));
}

// Coming back to the queue with the browser's own Back: the row they left takes focus, so a
// keyboard user carries on from there instead of from the top of the list.
function focusRestoredRow() {
  const id = state.queueFocusId;
  if (!id) return;
  // The queue can render more than once while a route settles, so the remembered row is kept
  // and focused again if a later render replaced it.
  const attempt = (n) => {
    const row = document.querySelector(`[data-app-row="${id}"]`);
    if (row) {
      row.focus({ preventScroll: true });
      if (document.activeElement === row) return;
    }
    if (n < 8) setTimeout(() => attempt(n + 1), 120);
  };
  requestAnimationFrame(() => attempt(0));
}

// Reading a hash back into a screen. The same functions the app already uses render it, so a
// pasted link and a tapped tab land in exactly the same place.
async function applyRoute() {
  const hash = hashKey();
  const { segs, params } = parseRoute();
  const [head, sub, id] = segs;
  if (state.isAdmin) {
    if (head === 'admin' && sub === 'mentors') { state.route = 'mentors'; return renderMentors(); }
    if (head === 'admin' && sub === 'admins') { state.route = 'admins'; return renderAdmins(); }
    if (head === 'admin' && sub === 'reports') { state.route = 'reports'; return renderReports(); }
    // An empty hash means the admin area as it stands, not whatever profile was open before:
    // pressing back out of a profile has to land on the queue, never on the profile again.
    if (head === 'admin' || !segs.length) {
      const tab = sub === 'applicants' ? 'applicants' : sub === 'cards' ? 'cards' : params.get('tab');
      if (tab) state.adminTab = tab;
      state.applicantOpen = sub === 'applicants' && id ? id : null;
      // One account file has its own address, so a link to it opens the same screen, and the
      // browser's Back returns to the lane the reviewer came from.
      state.cardOpen = sub === 'cards' && id ? id : null;
      state.route = 'admin';
      await renderAdmin();
      restoreScroll(hash);
      if (historyDriven) focusRestoredRow();
      return;
    }
  }
  const section = ['home', 'logbooks', 'portfolio', 'specialties', 'account'].includes(head) ? head : 'home';
  if (section === 'logbooks') { await loadTraineeData(); state.hubInstance = null; }
  if (section === 'specialties' || section === 'portfolio') await loadTraineeData();
  state.route = section;
  if (section === 'account') await renderAccount();
  else if (section === 'logbooks') await renderLogbooks();
  else if (section === 'specialties') await renderSpecialties();
  else if (section === 'portfolio') await renderPortfolio();
  else await renderHome();
  restoreScroll(hash);
}

window.addEventListener('hashchange', () => {
  if (location.hash === lastAppliedHash) { lastAppliedHash = null; return; }
  historyDriven = true;
  applyRoute()
    .catch((error) => { notice(friendlyError(error, 'msg.network'), 'error'); })
    .finally(() => { historyDriven = false; });
});

function render() {
  applyLang();
  if (state.route === 'signup') return renderSignup('signup');
  if (state.route === 'login') return renderSignup('login');
  // An admin has no trainee dashboard: their own trainee rows are not what they came for.
  if (state.isAdmin) return state.route === 'account' ? renderAccount()
    : state.route === 'mentors' ? renderMentors()
      : state.route === 'admins' ? renderAdmins()
        : state.route === 'reports' ? renderReports()
          : renderAdmin();
  if (state.route === 'portfolio') return renderPortfolio();
  if (state.route === 'logbooks') return renderLogbooks();
  if (state.route === 'specialties') return renderSpecialties();
  if (state.route === 'account') return renderAccount();
  if (state.route === 'admin') return renderHome();
  return renderHome();
}

/* --------------------------------------------------------------- auth */

// One press must be enough. The auth card is rebuilt on every render, and on a freshly rendered
// card the first press on Sign in is swallowed: the form under the pointer is replaced and no
// submit event ever fires, so the fields clear and nothing is sent. A binding made once on the
// document survives every re-render, and asking for the submit explicitly makes the press land on
// the form that is actually on screen.
let authFormBound = false;
function bindAuthFormOnce() {
  if (authFormBound) return;
  authFormBound = true;
  document.addEventListener('submit', (event) => {
    const form = event.target;
    if (!form || form.id !== 'auth-form') return;
    event.preventDefault();
    if (form.dataset.mode === 'signup') handleSignup(form);
    else handleLogin(form);
  }, true);
  document.addEventListener('click', (event) => {
    const target = event.target;
    const button = target instanceof Element ? target.closest('#auth-form button[type="submit"]') : null;
    if (!button || !button.form || typeof button.form.requestSubmit !== 'function') return;
    event.preventDefault();
    button.form.requestSubmit(button);
  }, true);
}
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
      <form class="form" id="auth-form" data-mode="${isSignup ? 'signup' : 'login'}">
        ${isSignup ? `
        <div class="field">
          <label for="full-name">${esc(t('field.name'))}</label>
          <input id="full-name" name="fullName" type="text" autocomplete="name" required placeholder="${esc(t('field.namePh'))}">
        </div>` : ''}
        <div class="field">
          <label for="email">${esc(t('field.email'))}</label>
          <input id="email" name="email" type="email" dir="ltr" autocomplete="email" required placeholder="name@gmail.com"${isSignup ? ' aria-describedby="email-error"' : ''}>
          ${isSignup ? `<p class="field-error" id="email-error" role="alert" hidden></p>` : ''}
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="phone">${esc(t('field.phone'))}</label>
          <input id="phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="11" placeholder="${esc(t('field.phonePh'))}">
          <span class="hint">${esc(t('field.phoneHint'))}</span>
        </div>` : ''}
        <div class="field">
          <label for="password">${esc(t('field.password'))}</label>
          <span class="pw-wrap">
            <input id="password" name="password" type="password" dir="ltr" autocomplete="${isSignup ? 'new-password' : 'current-password'}" required minlength="8" placeholder="••••••••">
            <button class="pw-toggle" type="button" id="pw-toggle" aria-pressed="false">${esc(t('field.showPassword'))}</button>
          </span>
          ${isSignup ? `<span class="hint">${esc(t('field.passwordHint'))}</span>` : `<button class="link-quiet" type="button" id="forgot-password">${esc(t('auth.forgot'))}</button>`}
        </div>
        ${isSignup ? `
        <div class="field">
          <label for="university">${esc(t('field.university'))}</label>
          <input id="university" name="university" type="text" required placeholder="${esc(t('field.universityPh'))}">
        </div>
        <div class="field">
          <label for="year">${esc(t('field.year'))}</label>
          <select id="year" name="year">
            ${[1, 2, 3, 4, 5, 6, 7, 8].map((code) => `<option value="${code}"${code === 5 ? ' selected' : ''}>${esc(t('year.' + code))}</option>`).join('')}
          </select>
        </div>
        <div class="field" id="grad-field" hidden>
          <label for="grad-year">${esc(t('field.gradYear'))}</label>
          <input id="grad-year" name="gradYear" type="text" inputmode="numeric" dir="ltr" maxlength="4" autocomplete="off" placeholder="${esc(t('field.gradYearPh'))}">
        </div>
        <div class="field">
          <label for="specialty">${esc(t('field.specialty'))}</label>
          <select id="specialty" name="specialty" required>
            <option value="">${esc(t('field.specialtyPh'))}</option>
            ${state.specialties.map((item) => `<option value="${esc(item.id)}"${params.get('specialty') === item.id ? ' selected' : ''}>${esc(specialtyName(item))}</option>`).join('')}
          </select>
          <span class="hint">${esc(t('field.specialtyHint'))}</span>
        </div>
        <label class="check">
          <input type="checkbox" name="consent" required>
          <span>${esc(t('consent'))}</span>
        </label>` : ''}
        <button class="btn btn-primary btn-block" type="submit">${esc(isSignup ? t('auth.submitSignup') : t('auth.submitLogin'))}</button>
        <div class="auth-or"><span>${esc(t('auth.or'))}</span></div>
        <button class="btn btn-google btn-block" type="button" id="google-signin">
          <svg class="g-mark" viewBox="0 0 18 18" aria-hidden="true" focusable="false"><path fill="#4285F4" d="M17.64 9.2c0-.64-.06-1.25-.16-1.84H9v3.48h4.84a4.14 4.14 0 0 1-1.8 2.72v2.26h2.92c1.7-1.57 2.68-3.88 2.68-6.62Z"/><path fill="#34A853" d="M9 18c2.43 0 4.47-.8 5.96-2.18l-2.92-2.26c-.8.54-1.84.86-3.04.86-2.34 0-4.32-1.58-5.03-3.7H.96v2.33A9 9 0 0 0 9 18Z"/><path fill="#FBBC05" d="M3.97 10.72a5.4 5.4 0 0 1 0-3.44V4.95H.96a9 9 0 0 0 0 8.1l3.01-2.33Z"/><path fill="#EA4335" d="M9 3.58c1.32 0 2.5.45 3.44 1.35l2.58-2.59C13.46.89 11.43 0 9 0A9 9 0 0 0 .96 4.95l3.01 2.33C4.68 5.16 6.66 3.58 9 3.58Z"/></svg>
          <span>${esc(t('auth.google'))}</span>
        </button>
        <p class="form-note">${esc(isSignup ? t('auth.signupNote') : '')}</p>
      </form>
      ${noticeMarkup()}
    </div>

    <p class="auth-foot">${isSignup
      ? `${esc(t('auth.haveAccount'))} <button type="button" id="to-login">${esc(t('auth.signIn'))}</button>`
      : `${esc(t('auth.noAccount'))} <button type="button" id="to-signup">${esc(t('auth.createAccount'))}</button>`}</p>
  `);

  const pwToggle = document.querySelector('#pw-toggle');
  pwToggle?.addEventListener('click', () => {
    const input = document.querySelector('#password');
    if (!input) return;
    const showing = input.type === 'text';
    input.type = showing ? 'password' : 'text';
    pwToggle.setAttribute('aria-pressed', String(!showing));
    pwToggle.textContent = showing ? t('field.showPassword') : t('field.hidePassword');
  });
  document.querySelector('#forgot-password')?.addEventListener('click', () => handleForgotPassword());
  bindEmailCheck(isSignup);
  document.querySelector('#to-login')?.addEventListener('click', () => renderSignup('login'));
  bindGradToggle(document);
  document.querySelector('#to-signup')?.addEventListener('click', () => renderSignup('signup'));
  bindAuthFormOnce();
  document.querySelector('#google-signin')?.addEventListener('click', handleGoogleSignIn);
}

// A Google account is how a lot of these trainees already exist, and the old app let them in
// that way. The redirect comes back to the page the person started on, so a trainee who opened a
// deep link lands back on it instead of being dropped on the home screen.
async function handleGoogleSignIn() {
  const button = document.querySelector('#google-signin');
  notice(null);
  try {
    if (demo) { notice(t('msg.connection'), 'error'); return; }
    if (!supabase) throw new Error(t('msg.connection'));
    if (button) button.disabled = true;
    const back = `${location.origin}${location.pathname}${location.search}`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: 'google',
      options: { redirectTo: back, queryParams: { prompt: 'select_account' } }
    });
    if (error) throw error;
  } catch (error) {
    notice(friendlyError(error, 'msg.loginError'), 'error');
    if (button) button.disabled = false;
  }
}

// A student who forgets the password had no way back at all. Supabase sends the reset mail and
// the link returns to this page, where the recovery session lets them set a new one.
let forgotBusy = false;
async function handleForgotPassword() {
  if (forgotBusy) return; // a double tap sent two reset mails in the same second, and the newer one cancels the older link
  const email = String(document.querySelector('#email')?.value || '').trim();
  if (!email) { notice(t('auth.forgotNeedsEmail'), 'error'); return; }
  forgotBusy = true;
  try {
    if (!supabase) throw new Error(t('msg.connection'));
    const { error } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${location.origin}${location.pathname}`
    });
    if (error) throw error;
    notice(t('auth.forgotSent'), 'ok');
  } catch (error) {
    notice(friendlyError(error, 'msg.network'), 'error');
  } finally {
    setTimeout(() => { forgotBusy = false; }, 3000);
  }
}

// The reset link comes back with a recovery session, so the portal asks for the new password
// once instead of dropping the trainee on the home screen with a password they cannot change.
function renderRecovery() {
  state.route = 'recovery';
  shell(`
    <div class="auth-head">
      <h1>${esc(t('auth.newPasswordTitle'))}</h1>
      <p>${esc(t('auth.newPasswordLede'))}</p>
    </div>
    <div class="auth-body">
      <form class="form" id="recovery-form">
        <div class="field">
          <label for="new-password">${esc(t('field.password'))}</label>
          <input id="new-password" name="password" type="password" dir="ltr" autocomplete="new-password" required minlength="8" placeholder="••••••••">
        </div>
        <button class="btn btn-primary btn-block" type="submit">${esc(t('auth.newPasswordTitle'))}</button>
      </form>
      ${noticeMarkup()}
    </div>
  `);
  document.querySelector('#recovery-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = String(new FormData(event.target).get('password') || '');
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;
      notice(t('auth.newPasswordSaved'), 'ok');
      if (history.replaceState) history.replaceState(null, '', location.pathname);
      await boot();
    } catch (error) {
      notice(friendlyError(error, 'msg.network'), 'error');
    }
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
  const year = Number(data.get('year') || 0) || null;
  const gradYear = year === GRAD_CODE ? Number(String(data.get('gradYear') || '').trim()) || null : null;
  const specialtyId = String(data.get('specialty') || '');
  button.disabled = true;
  notice(null);
  let profileSaved = true;
  try {
    // Refuse a wrongly written address before anything else happens: the confirmation mail
    // goes to whatever is typed, and a typo leaves a trainee who can never sign in. The
    // database enforces the same rules, so this is the friendly half of one rule.
    const emailProblem = checkEmailAddress(email);
    if (emailProblem.status !== 'ok') {
      paintEmailProblem(emailProblem);
      document.querySelector('#email')?.focus();
      return;
    }
    if (demo) { notice(t('msg.signupDone'), 'ok'); renderSignup('signup'); return; }
    if (!supabase) throw new Error(t('msg.connection'));
    if (phone && !/^01[0-9]{9}$/.test(phone)) {
      notice(t('field.phoneInvalid'), 'error');
      return;
    }
    if (year === GRAD_CODE && !validGradYear(gradYear)) {
      notice(t('msg.gradYearNeeded'), 'error');
      return;
    }
    // With email confirmation on (prod), signUp returns no session and this function returns
    // before provisioning. The payload rides on the auth user's metadata so the first
    // signed-in boot can finish the job instead of losing the trainee's details.
    const pendingSignup = {
      university_name: university || '',
      year_of_study: year || null,
      graduation_year: gradYear,
      contact_phone: phone || null,
      specialty_id: specialtyId || null
    };
    const { data: created, error } = await supabase.auth.signUp({
      email, password, options: { data: { full_name: fullName, pending_signup: pendingSignup }, emailRedirectTo: `${location.origin}${location.pathname}` }
    });
    if (error) throw error;
    if (!created.session) {
      renderCheckEmail(email);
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
      p_year_of_study: year,
      p_graduation_year: gradYear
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
    // Applying is the step after the account is approved, never the step after signing up: the
    // specialty chosen here is saved as a preference and offered back, pre-selected, once the
    // review team confirms the account.
    if (specialtyId) {
      const preferred = await supabase.auth.updateUser({ data: { preferred_specialty_id: specialtyId } });
      if (preferred.error) notice(friendlyError(preferred.error, 'msg.requestError'), 'error');
    }
    if (profileSaved && !state.notice) notice(t('msg.signupDone'), 'ok');
    await boot();
  } catch (error) {
    notice(friendlyError(error, 'msg.signupError'), 'error');
  } finally {
    button.disabled = false;
  }
}

// A wrong address is the usual reason a trainee never gets the confirmation mail, so the
// signup form checks it on blur and again on submit. The message sits under the field, not
// in the toast: it belongs to that input, and the offered correction is one tap away.
function bindEmailCheck(isSignup) {
  const input = document.querySelector('#email');
  if (!isSignup || !input) return;
  input.addEventListener('input', () => clearEmailProblem());
  input.addEventListener('blur', () => {
    const value = input.value.trim();
    if (!value) { clearEmailProblem(); return; }
    const problem = checkEmailAddress(value);
    if (problem.status === 'ok' || problem.status === 'empty') clearEmailProblem();
    else paintEmailProblem(problem);
  });
}

function clearEmailProblem() {
  const input = document.querySelector('#email');
  if (input) input.removeAttribute('aria-invalid');
  const slot = document.querySelector('#email-error');
  if (!slot) return;
  slot.hidden = true;
  slot.innerHTML = '';
  delete slot.dataset.problem;
}

function paintEmailProblem(problem) {
  const input = document.querySelector('#email');
  if (input) input.setAttribute('aria-invalid', 'true');
  const slot = document.querySelector('#email-error');
  if (!slot) return;
  // Blur fires before the click on the offered correction. Re-rendering the same message
  // there would replace the button the click was aimed at, so an unchanged problem is left
  // exactly as it is and the tap lands.
  const key = `${problem.status}:${problem.suggestion || problem.reason || ''}`;
  if (!slot.hidden && slot.dataset.problem === key) return;
  slot.dataset.problem = key;
  slot.hidden = false;
  // A misspelt provider gets the address offered as a button; nothing is changed until the
  // person taps it, so an address that really is unusual is never rewritten for them.
  slot.innerHTML = problem.status === 'typo'
    ? `<button type="button" class="link-quiet" id="email-suggestion">${esc(t('field.emailTypo', { email: problem.suggestion }))}</button>`
    : esc(problem.status === 'disposable' ? t('field.emailDisposable') : t('field.emailInvalid'));
  document.querySelector('#email-suggestion')?.addEventListener('click', () => {
    if (!input) return;
    input.value = problem.suggestion;
    clearEmailProblem();
    input.focus();
  });
}

// Signup no longer signs the trainee in: the account stays unconfirmed until the link in the
// mail is opened. This screen says so, shows the address that was typed (a typo is the usual
// reason the mail never comes), and lets them resend or go back.
let resendBusy = false;
function renderCheckEmail(email) {
  state.route = 'check-email';
  shell(`
    <div class="auth-head">
      <h1>${esc(t('confirm.title'))}</h1>
      <p>${esc(t('confirm.lede'))}</p>
    </div>
    <div class="auth-body">
      <p dir="ltr" style="font-weight:700;text-align:center;word-break:break-all;margin:8px 0 18px">${esc(email)}</p>
      <button class="btn btn-primary btn-block" type="button" id="resend-confirm">${esc(t('confirm.resend'))}</button>
      <button class="link-quiet" type="button" id="confirm-back-signup" style="margin-top:14px">${esc(t('confirm.wrong'))}</button>
      <button class="link-quiet" type="button" id="confirm-back-login">${esc(t('confirm.back'))}</button>
    </div>
  `);
  document.querySelector('#confirm-back-signup')?.addEventListener('click', () => renderSignup('signup'));
  document.querySelector('#confirm-back-login')?.addEventListener('click', () => renderSignup('login'));
  document.querySelector('#resend-confirm')?.addEventListener('click', async () => {
    if (resendBusy || !supabase) return;
    resendBusy = true;
    try {
      const { error } = await supabase.auth.resend({ type: 'signup', email, options: { emailRedirectTo: `${location.origin}${location.pathname}` } });
      if (error) throw error;
      notice(t('confirm.resent'), 'ok');
    } catch (error) {
      notice(friendlyError(error, 'msg.network'), 'error');
    } finally {
      setTimeout(() => { resendBusy = false; }, 5000);
    }
  });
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
  // WhatsApp's own mark, drawn rather than fetched: the reminder leaves the product for the
  // admin's own phone, so it has to read as WhatsApp at a glance and not as another decision.
  whatsapp: '<svg viewBox="0 0 24 24" aria-hidden="true" class="wa-glyph"><path d="M12.04 3.2a8.7 8.7 0 0 0-7.4 13.3L3.5 20.8l4.4-1.1a8.7 8.7 0 1 0 4.14-16.5Zm0 1.9a6.8 6.8 0 0 1 0 13.6 6.7 6.7 0 0 1-3.4-.9l-.3-.2-2.5.6.6-2.4-.2-.3a6.8 6.8 0 0 1 5.8-10.4Zm-2.7 3.1c-.2 0-.5.1-.7.4-.3.3-.8.8-.8 1.8s.8 2 .9 2.2c.1.2 1.5 2.4 3.7 3.3 1.8.7 2.2.6 2.6.5.4 0 1.3-.5 1.4-1 .2-.6.2-1 .1-1.1 0-.1-.2-.2-.4-.3l-1.5-.7c-.2-.1-.4-.1-.5.1l-.6.8c-.1.2-.3.2-.4.1a6.6 6.6 0 0 1-2-1.2 7.4 7.4 0 0 1-1.3-1.7c-.1-.2 0-.3.1-.4l.4-.5c.1-.1.1-.3 0-.4l-.6-1.5c-.2-.4-.3-.4-.5-.4h-.4Z"/></svg>',
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 10.6 12 3.5l8.5 7.1"/><path d="M5.8 9.6V20h12.4V9.6"/><path d="M10 20v-5.2h4V20"/></svg>',
  admin: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="3.5" width="16" height="17" rx="2.5"/><path d="M8 8.5h8"/><path d="M8 12.5h8"/><path d="M8 16.5h5"/></svg>',
  logbooks: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.5 3.5H18a1.5 1.5 0 0 1 1.5 1.5v15H6.5A2.5 2.5 0 0 1 4 17.5v-11A2.5 2.5 0 0 1 6.5 3.5Z"/><path d="M8.5 3.5v16"/><path d="M12 8h4.5"/><path d="M12 11.5h4.5"/></svg>',
  specialties: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="4" width="6.5" height="6.5" rx="1.6"/><rect x="4" y="13.5" width="6.5" height="6.5" rx="1.6"/><rect x="13.5" y="13.5" width="6.5" height="6.5" rx="1.6"/></svg>',
  portfolio: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6.5h15v13h-15z"/><path d="M8 3.8h8v2.7H8z"/><path d="M8.5 11h7"/><path d="M8.5 14.5h4.5"/></svg>',
  account: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 20a7.2 7.2 0 0 1 14.4 0"/></svg>',
  inbox: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 13.5 6.2 5.2A2 2 0 0 1 8.1 3.8h7.8a2 2 0 0 1 1.9 1.4L20 13.5"/><path d="M4 13.5h4l1.2 2.4h5.6L16 13.5h4v4.3a2.2 2.2 0 0 1-2.2 2.2H6.2A2.2 2.2 0 0 1 4 17.8Z"/></svg>'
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
        { key: 'portfolio', label: t('nav.portfolio'), icon: ICON.portfolio },
        { key: 'specialties', label: t('nav.specialties'), icon: ICON.specialties },
        { key: 'account', label: t('nav.account'), icon: ICON.account }
      ];
  return `<nav class="tabbar">
    <a class="nav-brand" href="./" aria-label="mentoro"><img src="/mentoro_lockup.png" alt="mentoro"></a>
    ${items.map((item) => `<a class="${active === item.key ? 'is-active' : ''}" href="#${item.key}" data-go="${item.key}"${active === item.key ? ' aria-current="page"' : ''}><span class="ic">${item.icon}</span>${esc(item.label)}</a>`).join('')}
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
  // A live queue row is a pending request even though no access row was written for it.
  (state.myApplications || []).forEach((row) => {
    if (!['UNDER_REVIEW', 'WAITING', 'OFFERED'].includes(row.status)) return;
    if (!row.specialty_id) return;
    // The application the reviewer is holding is the truth, not the rejection that came before
    // it. Only a live access row outranks it, so a rejected specialty cannot keep offering
    // "request" for a specialty the trainee is already queued for.
    const previous = map.get(row.specialty_id);
    if (previous && ['REQUESTED', 'APPROVED'].includes(previous.status)) return;
    map.set(row.specialty_id, {
      id: row.id,
      specialty_id: row.specialty_id,
      status: 'REQUESTED',
      requested_at: row.submitted_at,
      decided_at: null,
      intake_status: row.status,
      intake_position: row.position,
      specialties: { name_ar: row.specialty_ar, name_en: row.specialty_en }
    });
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

// One empty state for every screen that can have nothing to show: a mark, what is
// missing, what happens next, and the way on. A bare sentence left the reader stuck.
function emptyState({ icon = ICON.inbox, title, hint, action = '' }) {
  return `<section class="empty">
      <span class="empty-mark">${icon}</span>
      <b>${esc(title)}</b>
      <p>${esc(hint)}</p>
      ${action ? `<div class="empty-action">${action}</div>` : ''}
    </section>`;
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
  let progressFailed = false;
  await Promise.all(trainings.map(async (training) => {
    const instance = instanceOf(training);
    if (!instance) return;
    const { data, error } = await supabase.rpc('get_my_logbook_summary', { p_instance_id: instance.id });
    if (error) { progressFailed = true; return; }
    if (data) summaries[instance.id] = data;
  }));
  if (progressFailed) notice(t('home.progressUnavailable'), 'error');
  return summaries;
}

// The certificate is generated from stored rows by an RPC that takes only the instance
// id. Nothing on this screen decides what the numbers say.
async function issueRecord(instanceId, button) {
  if (!instanceId || button.disabled) return;
  if (!supabase) { notice(t('record.demo'), 'info'); return; }
  button.disabled = true;
  const label = button.textContent;
  button.textContent = t('record.issuing');
  const { data, error } = await supabase.rpc('issue_my_training_record', { p_instance_id: instanceId });
  if (error || !data || !data.code) {
    button.disabled = false;
    button.textContent = label;
    notice(/at least one logged entry/i.test(String((error && error.message) || '')) ? t('record.none') : friendlyError(error, 'record.error'), 'error');
    return;
  }
  window.location.assign(`/verify/${encodeURIComponent(data.code)}`);
}

function bindRecordButtons() {
  document.querySelectorAll('[data-record]').forEach((button) => {
    button.addEventListener('click', () => issueRecord(button.dataset.record, button));
  });
}

function bindOpenButtons() {
  document.querySelectorAll('[data-open]').forEach((button) => {
    button.addEventListener('click', () => openLogbook(button.dataset.open));
  });
}

function bindRequestButtons() {
  document.querySelectorAll('[data-request]').forEach((button) => {
    // A request now has one question in front of it: where would they train. The step is a
    // screen of its own so the picks are never a hidden field, and a trainee who does not care
    // can send it empty in one tap.
    button.addEventListener('click', async () => {
      state.requestFor = { id: button.dataset.request, repeat: button.dataset.repeat === '1' };
      state.placeGov = '';
      state.placePicks = [];
      await loadTrainingPlaces();
      await renderSpecialties();
    });
  });
  bindPlaceStep();
}

const openTrainingsOf = () => state.trainings.filter((item) => ['CONFIRMED', 'ACTIVE'].includes(item.status));

// An account is reviewed before it can apply to anything: the team checks the university and
// the university card. Until the account is VERIFIED the portal says that plainly and offers
// the two things the trainee can do, instead of a button the database would refuse.
const accountApproved = () => (state.profile?.account_status || '') === 'VERIFIED';
const accountRefused = () => (state.profile?.account_status || '') === 'REJECTED';

function gateBodyText() {
  if (accountRefused()) return t('gate.refusedBody');
  const key = gateWaitBody();
  const card = (state.documents || [])[0];
  return key === 'gate.waitBodyCard' ? t(key, { date: portfolioDate(card.created_at) }) : t(key);
}

function gateWaitBody() {
  const card = (state.documents || [])[0];
  if (!card) return 'gate.waitBody';
  if (card.status === 'REJECTED') return 'gate.waitBodyCardRefused';
  if (card.status === 'APPROVED') return 'gate.waitBody';
  return 'gate.waitBodyCard';
}

function missingProfileFields() {
  const profile = state.profile || {};
  return [
    String(profile.full_name || '').trim().length < 2 ? 'full_name' : null,
    String(profile.university_name || '').trim().length < 2 ? 'university_name' : null,
    profile.year_of_study ? null : 'year_of_study'
  ].filter(Boolean);
}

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
  const publishableSet = (!demo && !approved && !pending.length && state.documents.length > 0) ? await loadPublishableSpecialties() : null;
  const cardAccepted = state.documents.some((doc) => doc.status === 'APPROVED');
  // A card with no open request goes nowhere: the review list only shows requests. Offer the
  // specialty pick right here instead of leaving the trainee on a screen that looks finished.
  const needsPick = accountApproved() && !approved && !pending.length && state.documents.length > 0 && state.specialties.length > 0;
  const pickable = needsPick
    ? state.specialties.filter((item) => !trainingFor(item.id) && (!publishableSet || publishableSet.has(item.id)))
    : [];

  shell(`
    <h1 class="page">${esc(t('home.hello', { name: firstName }))}</h1>
    <p class="lede">${openTrainings.length
      ? `${esc(countPhrase('logbooks', openTrainings.length))}${pending.length ? '، و' + esc(countPhrase('requests', pending.length)) : ''}.`
      : esc(pending.length ? t('home.ledeAwaiting') : rejected.length ? t('home.ledeRefused') : t('home.ledeEmpty'))}</p>
    ${profileLine(state.profile) ? `<div class="who-line"><span class="chip chip--soft">${esc(profileLine(state.profile))}</span></div>` : ''}
    ${rejected.length ? `<div class="notice notice--error" style="margin-top:14px">${rejected.map((item) => `${esc(specialtyName(item.specialties || {}))}: ${esc(t('home.rowRejected'))}${item.decision_note ? ' — ' + esc(t('home.rejectedNote', { note: item.decision_note })) : ' — ' + esc(t('home.rejectedNoNote'))}`).join('<br>')}</div>` : ''}

    ${!accountApproved() && !approved ? `<section class="card" style="margin-top:18px">
      <div class="row"><span class="chip chip--${accountRefused() ? 'red' : 'wait'}"><i class="dot"></i>${esc(t(accountRefused() ? 'gate.refusedChip' : 'gate.waitChip'))}</span></div>
      <h2 style="margin-top:12px">${esc(t(accountRefused() ? 'gate.refusedTitle' : 'gate.waitTitle'))}</h2>
      <p class="sub">${esc(gateBodyText())}</p>
      ${missingProfileFields().length ? `<p class="sub">${esc(t('gate.missing', { fields: missingProfileFields().map((field) => t('gate.field.' + field)).join(state.lang === 'ar' ? '، ' : ', ') }))}</p>` : ''}
      <div class="actions">
        <button class="btn btn-ghost btn-sm" type="button" data-open-profile>${esc(t('gate.complete'))}</button>
      </div>
    </section>` : ''}

    ${pickable.length ? `<section class="card" id="pick-card" style="margin-top:18px">
      <h2>${esc(t('pick.title'))}</h2>
      <p class="sub">${esc(t('pick.lede'))}</p>
      <div class="form" style="margin-top:12px">
        <div class="field">
          <select id="pick-specialty" aria-label="${esc(t('pick.choose'))}">
            <option value="">${esc(t('pick.choose'))}</option>
            ${pickable.map((item) => `<option value="${esc(item.id)}"${item.id === (state.user?.user_metadata || {}).preferred_specialty_id ? ' selected' : ''}>${esc(specialtyName(item))}</option>`).join('')}
          </select>
        </div>
        <div class="actions"><button class="btn btn-primary btn-block" type="button" id="pick-request">${esc(t('pick.send'))}</button></div>
      </div>
    </section>` : ''}

    ${pending.length ? `<section class="card" style="margin-top:18px">
      <div class="row"><span class="chip chip--wait"><i class="dot"></i>${esc(t('wait.chip'))}</span><span class="sub">${esc(relativeTime(pending[0].requested_at))}</span></div>
      <h2 style="margin-top:12px">${esc(t('wait.title'))}</h2>
      ${pending[0].intake_position ? `<p class="sub">${esc(t('wait.position', { n: num(pending[0].intake_position) }))}</p>` : ''}
      <p class="sub">${esc(specialtyName(pending[0].specialties || {}) ? t('wait.body', { specialty: specialtyName(pending[0].specialties || {}), when: relativeTime(pending[0].requested_at) }) : t('wait.bodyNoSpecialty', { when: relativeTime(pending[0].requested_at) }))}</p>
      <ul class="doc-list">
        <li><span>${esc(t('wait.item1'))}</span></li>
        <li><span>${esc(t('wait.item2'))}</span></li>
      </ul>
    </section>` : ''}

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
        <button class="btn btn-primary btn-block" type="button" data-open="${esc(instanceOf(lead)?.id || '')}">${esc(t('home.open'))} <svg class="ext-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 3.4H4.1A1.6 1.6 0 0 0 2.5 5v6.9A1.6 1.6 0 0 0 4.1 13.5H11a1.6 1.6 0 0 0 1.6-1.6V9.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9.7 2.5H13.5V6.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.2 2.8 7.9 8.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
        <p class="hint">${esc(t('home.openNewTab'))}</p>
      </div>
    </section>` : ''}

    ${approved ? `<section class="card" style="margin-top:18px">
      <h2>${esc(t('week.title'))}</h2>
      <p class="sub">${esc(t('week.lede'))}</p>
      <ul class="doc-list">
        <li><span>${esc(t('week.one'))}</span></li>
        <li><span>${esc(t('week.two'))}</span></li>
        <li><span>${esc(t('week.three'))}</span></li>
      </ul>
    </section>` : ''}

    ${approved
      ? (cardAccepted ? `<section class="card" style="margin-top:18px"><div class="row"><h2>${esc(t('card.title'))}</h2><span class="chip chip--ok"><i class="dot"></i>${esc(t('card.verified'))}</span></div></section>` : '')
      : `<section class="card" style="margin-top:18px">
      <h2>${esc(t('card.title'))}</h2>
      <p class="sub">${esc(t('card.lede'))}</p>
      ${state.documents.length
        ? `<ul class="doc-list">${state.documents.map((doc) => `<li><span>${esc(t(`doc.${doc.document_type}`) || t('doc.default'))}</span><span class="chip chip--${doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'red' : 'soft'}">${esc(t(`docStatus.${doc.status}`) || t('docStatus.default'))}</span>${doc.status === 'APPROVED' ? '' : `<button class="btn btn-ghost btn-sm" type="button" data-card-delete="${esc(doc.id)}">${esc(t('card.delete'))}</button>`}</li>`).join('')}</ul>`
        : ''}
      ${state.cardPreview ? `<div class="card-preview">
        ${String(state.cardPreview.type).startsWith('image/')
          ? `<img src="${esc(state.cardPreview.url)}" alt="${esc(t('card.previewAlt'))}">`
          : `<p class="sub" dir="ltr">${esc(state.cardPreview.name)}</p>`}
        <p class="sub" style="margin-top:10px">${esc(t('card.previewAsk'))}</p>
        <div class="actions">
          <button class="btn btn-primary btn-sm" type="button" data-card-ok>${esc(t('card.previewOk'))}</button>
          <button class="btn btn-ghost btn-sm" type="button" data-card-cancel>${esc(t('card.previewAnother'))}</button>
        </div>
      </div>` : `<div class="actions">
        <label class="btn btn-ghost btn-sm" for="card-file">${esc(t('card.choose'))}</label>
        <input id="card-file" type="file" accept="image/jpeg,image/png,application/pdf" hidden />
      </div>`}
      <p class="hint">${esc(t('card.hint'))}</p>
    </section>`}
  `, { tabbar: tabbar('home') });

  bindCommon();

  document.querySelector('#email-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const input = document.querySelector('#acc-email');
    const slot = document.querySelector('#acc-email-error');
    const nextEmail = String(input?.value || '').trim();
    const paint = (text) => {
      if (input) { if (text) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid'); }
      if (!slot) return;
      slot.hidden = !text;
      slot.textContent = text || '';
    };
    const problem = checkEmailAddress(nextEmail);
    if (problem.status !== 'ok') {
      paint(problem.status === 'disposable' ? t('field.emailDisposable') : t('field.emailInvalid'));
      input?.focus();
      return;
    }
    paint('');
    if (nextEmail.toLowerCase() === String(email || '').toLowerCase()) {
      notice(t('account.emailSame'), 'error');
      return;
    }
    if (demo) { notice(t('account.emailSent', { email: nextEmail }), 'ok'); return; }
    try {
      const { error } = await supabase.auth.updateUser({ email: nextEmail }, { emailRedirectTo: `${location.origin}${location.pathname}` });
      if (error) throw error;
      notice(t('account.emailSent', { email: nextEmail }), 'ok');
      if (input) input.value = '';
    } catch (error) {
      notice(friendlyError(error, 'account.emailFailed'), 'error');
    }
  });
  bindOpenButtons();
  document.querySelector('#pick-request')?.addEventListener('click', (event) => {
    const chosen = String(document.querySelector('#pick-specialty')?.value || '');
    if (!chosen) { notice(t('pick.none'), 'error'); return renderHome(); }
    requestAccess(chosen, event.currentTarget);
  });
  const cardFile = document.querySelector('#card-file');
  if (cardFile) cardFile.addEventListener('change', () => previewCard(cardFile.files && cardFile.files[0]));
  document.querySelector('[data-card-ok]')?.addEventListener('click', (event) => withBusyButton(event.currentTarget, () => uploadCard(state.cardPreview?.file)));
  document.querySelector('[data-card-cancel]')?.addEventListener('click', () => { clearCardPreview(); renderHome(); });
  document.querySelectorAll('[data-card-delete]').forEach((button) => button.addEventListener('click', () => deleteCard(button.dataset.cardDelete)));
  document.querySelector('[data-open-profile]')?.addEventListener('click', () => {
    state.accountEdit = true;
    notice(null);
    renderAccount();
  });
}

// The hub is what one open logbook should land on: where the trainee is in the real
// curriculum, what the logbook is made of, what they logged last, and the way in.
const HUB_SECTION_KEYS = ['roadmap', 'sessions', 'cases', 'procedures', 'emergency', 'reflection'];

function entryTitle(type, item) {
  const first = (value) => (typeof value === 'string' && value.trim() ? value.trim() : '');
  if (type === 'session') return first(item.focus) || first(item.setting) || t('hub.typeSession');
  if (type === 'case') return first(item.presentation) || first(item.dx) || t('hub.typeCase');
  if (type === 'procedure') return first(item.procedure) || first(item.topic) || t('hub.typeProcedure');
  return first(item.complaint) || first(item.template) || t('hub.typeEmergency');
}

function entryTypeLabel(type, item) {
  if (type === 'session') return t('hub.typeSession');
  if (type === 'case') return t('hub.typeCase');
  if (type === 'procedure') return item.role === 'Discussion' ? t('hub.typeDiscussion') : t('hub.typeProcedure');
  return t('hub.typeEmergency');
}

// Every entry type the logbook writes, newest first, capped for the hub.
function recentEntries(state_) {
  const rows = [];
  const push = (type, list) => (Array.isArray(list) ? list : []).forEach((item) => {
    if (!item) return;
    rows.push({ type, item, date: String(item.date || '') });
  });
  push('session', state_?.sessions);
  push('case', state_?.cases);
  push('procedure', state_?.procedures);
  push('emergency', state_?.emergency);
  return rows
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 3);
}

async function loadLogbookState(instanceId) {
  if (demo) return demoLogbookState();
  try {
    const { data, error } = await supabase.rpc('get_my_logbook_html_state', { p_instance_id: instanceId });
    if (error) { notice(t('home.progressUnavailable'), 'error'); return null; }
    if (!data) return null;
    return data.state || null;
  } catch (error) {
    notice(t('home.progressUnavailable'), 'error');
    return null;
  }
}

// Demo data so the hub can be reviewed without a live logbook behind it.
function demoLogbookState() {
  return {
    roadmap: { '1': 'done', '2': 'done', '3': 'done', '4': 'done' },
    sessions: [
      { date: '2026-12-02', setting: 'Ward', focus: 'اعتلال عضلة القلب' },
      { date: '2026-11-27', setting: 'CCU', focus: 'قصور القلب الحاد' }
    ],
    cases: [{ date: '2026-12-01', presentation: 'ألم صدر عند الجهد' }],
    procedures: [{ date: '2026-11-29', procedure: 'تخطيط القلب' }],
    emergency: [{ date: '2026-11-20', complaint: 'خفقان' }],
    reflection: { next: 'x' }
  };
}

async function renderLogbookHub(instanceId) {
  if (state.isAdmin) return renderAdmin();
  state.route = 'logbooks';
  const openTrainings = openTrainingsOf();
  const training = openTrainings.find((item) => instanceOf(item)?.id === instanceId) || null;
  if (!training) return renderLogbookList(openTrainings);
  const instance = instanceOf(training);
  const summaries = await loadSummaries([training]);
  const summary = summaries[instance?.id] || {};
  const totals = demo ? {} : await loadRoadmapTotals([training]);
  // Demo has no curriculum file behind it, so it carries its own denominator unless the
  // screenshot needs the "no plan loaded" state.
  const total = demo ? (params.get('noplan') ? 0 : 117) : totals[instance?.id] || 0;
  const logbookState = await loadLogbookState(instance.id);
  const done = summary.roadmap_done || (logbookState?.roadmap
    ? Object.values(logbookState.roadmap).filter((value) => value === 'done').length
    : 0);
  const percent = total ? Math.min(100, Math.round((done / total) * 100)) : null;
  const countOf = (key, fallback) => (Array.isArray(logbookState?.[key]) ? logbookState[key].length : fallback || 0);
  const sections = [
    { view: 'roadmap', name: t('hub.roadmap'), count: total ? t('hub.ofTotal', { done: num(done), total: num(total) }) : countPhrase('items', done) },
    { view: 'sessions', name: t('hub.sessions'), count: countPhrase('entries', countOf('sessions', summary.sessions)) },
    { view: 'cases', name: t('hub.cases'), count: countPhrase('entries', countOf('cases', summary.cases)) },
    { view: 'procedures', name: t('hub.procedures'), count: countPhrase('entries', countOf('procedures', summary.procedures)) },
    { view: 'emergency', name: t('hub.emergency'), count: countPhrase('entries', countOf('emergency', 0)) },
    { view: 'progress', name: t('hub.reflection'), count: logbookState?.reflection && Object.keys(logbookState.reflection).length ? t('hub.logged') : t('hub.notYet') }
  ];
  const recent = recentEntries(logbookState);
  const specialty = specialtyName(training.specialties || {});

  shell(`
    ${openTrainings.length > 1 ? `<button class="link-quiet back-link" type="button" data-back-hub>&larr; ${esc(t('logbooks.back'))}</button>` : ''}
    <h1 class="page">${esc(specialty)}</h1>
    <p class="lede">${esc(training.kind === 'DIRECT' ? t('home.leadDirect') : t('home.leadMentored'))}</p>

    ${total ? `<section class="card card--lead" style="margin-top:16px">
      <div class="hub-progress">
        <b>${num(percent)}%</b>
        <span>${esc(t('hub.progress'))}</span>
      </div>
      <div class="progress">
        <div class="track"><i style="width:${percent}%"></i></div>
        <div class="meter-meta">
          <span>${esc(t('hub.ofTotal', { done: num(done), total: num(total) }))}</span>
          <span>${esc(summary.updated_at ? t('hub.lastActivity', { when: relativeTime(summary.updated_at) }) : '')}</span>
        </div>
      </div>
      <div class="actions">
        <button class="btn btn-primary btn-block" type="button" data-open="${esc(instance.id)}">${esc(t('hub.open'))} <svg class="ext-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 3.4H4.1A1.6 1.6 0 0 0 2.5 5v6.9A1.6 1.6 0 0 0 4.1 13.5H11a1.6 1.6 0 0 0 1.6-1.6V9.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9.7 2.5H13.5V6.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.2 2.8 7.9 8.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
        <button class="btn btn-ghost btn-block" type="button" data-record="${esc(instance.id)}">${esc(t('hub.record'))}</button>
      </div>
      <p class="hint">${esc(t('home.openNewTab'))}</p>
    </section>` : `<div style="margin-top:16px">${emptyState({
        icon: ICON.logbooks,
        title: t('empty.planTitle'),
        hint: t('empty.planHint'),
        action: `<button class="btn btn-ghost btn-sm" type="button" data-open="${esc(instance.id)}">${esc(t('hub.open'))} <svg class="ext-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 3.4H4.1A1.6 1.6 0 0 0 2.5 5v6.9A1.6 1.6 0 0 0 4.1 13.5H11a1.6 1.6 0 0 0 1.6-1.6V9.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9.7 2.5H13.5V6.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.2 2.8 7.9 8.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
          <button class="btn btn-ghost btn-sm" type="button" data-record="${esc(instance.id)}">${esc(t('hub.record'))}</button>`
      })}<p class="hint" style="margin-top:8px">${esc(t('home.openNewTab'))}</p></div>`}

    <div class="section-head"><h2>${esc(t('hub.sections'))}</h2></div>
    <div class="list hub-sections">
      ${sections.map((section) => `<button class="hub-section" type="button" data-open-view="${esc(section.view)}" data-instance="${esc(instance.id)}">
        <span class="name">${esc(section.name)}</span>
        <span class="count">${esc(section.count)}<span class="chev" aria-hidden="true">&lsaquo;</span></span>
      </button>`).join('')}
    </div>

    <div class="section-head"><h2>${esc(t('hub.recent'))}</h2></div>
    ${recent.length
      ? `<div class="list">${recent.map((row) => `<div class="entry-row">
          <span class="what">${esc(entryTypeLabel(row.type, row.item))} · ${esc(entryTitle(row.type, row.item))}</span>
          <span class="when">${esc(row.date || '')}</span>
        </div>`).join('')}</div>`
      : `<p class="caption" style="text-align:start">${esc(t('hub.noRecent'))}</p>`}
  `, { tabbar: tabbar('logbooks') });
  bindCommon();
  bindOpenButtons();
  bindRecordButtons();
  document.querySelectorAll('[data-open-view]').forEach((button) => {
    button.addEventListener('click', () => openLogbook(button.dataset.instance, button.dataset.openView));
  });
  document.querySelector('[data-back-hub]')?.addEventListener('click', () => {
    state.hubInstance = null;
    renderLogbooks();
  });
}

// The list is only for a trainee with more than one open logbook.
async function renderLogbookList(openTrainings) {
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
        <button class="btn btn-primary btn-block" type="button" data-hub="${esc(instance?.id || '')}">${esc(t('home.open'))} <svg class="ext-icon" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M6.2 3.4H4.1A1.6 1.6 0 0 0 2.5 5v6.9A1.6 1.6 0 0 0 4.1 13.5H11a1.6 1.6 0 0 0 1.6-1.6V9.8" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/><path d="M9.7 2.5H13.5V6.3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/><path d="M13.2 2.8 7.9 8.1" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg></button>
        <p class="hint">${esc(t('home.openNewTab'))}</p>
      </div>
    </section>`;
  });
  shell(`
    <h1 class="page">${esc(t('logbooks.title'))}</h1>
    <p class="lede">${esc(countPhrase('logbooks', openTrainings.length))}.</p>
    ${rows.join('')}
  `, { tabbar: tabbar('logbooks') });
  bindCommon();
  document.querySelectorAll('[data-hub]').forEach((button) => {
    button.addEventListener('click', () => {
      state.hubInstance = button.dataset.hub;
      renderLogbooks();
    });
  });
}

async function renderLogbooks() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'logbooks';
  const openTrainings = openTrainingsOf();
  if (!openTrainings.length) {
    shell(`
      <h1 class="page">${esc(t('logbooks.title'))}</h1>
      <div style="margin-top:16px">${emptyState({
        icon: ICON.logbooks,
        title: t('empty.logbooksTitle'),
        hint: t('empty.logbooksHint'),
        action: `<a class="btn btn-ghost btn-sm" href="#specialties" data-go="specialties">${esc(t('logbooks.goSpecialties'))}</a>`
      })}</div>
    `, { tabbar: tabbar('logbooks') });
    bindCommon();
    return;
  }
  const target = state.hubInstance && openTrainings.some((item) => instanceOf(item)?.id === state.hubInstance)
    ? state.hubInstance
    : (openTrainings.length === 1 ? instanceOf(openTrainings[0])?.id : null);
  if (target) return renderLogbookHub(target);
  return renderLogbookList(openTrainings);
}

// The portfolio is the one page that spans specialties: it reads every enrollment of the
// signed-in trainee through get_my_portfolio(), which is scoped to auth.uid() and returns
// counts only, never entry text. Nothing here can be shared or linked.
async function loadPortfolio() {
  if (demo) return demoPortfolio();
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('get_my_portfolio');
  if (error) { notice(friendlyError(error, 'msg.network'), 'error'); return null; }
  return data;
}

function demoPortfolio() {
  return {
    totals: { specialties: 3, sessions: 11, cases: 24, procedures: 7, emergency: 3 },
    specialties: [
      { slug: 'cardiology', name_en: 'Cardiology', name_ar: 'أمراض القلب', status: 'ACTIVE', sessions: 6, cases: 14, procedures: 4, emergency: 2, roadmap_done: 9, roadmap_total: 24, last_activity: new Date(Date.now() - 2 * 86400000).toISOString(), has_entries: true },
      { slug: 'general-surgery', name_en: 'General Surgery', name_ar: 'الجراحة العامة', status: 'ACTIVE', sessions: 5, cases: 10, procedures: 3, emergency: 1, roadmap_done: 4, roadmap_total: 18, last_activity: new Date(Date.now() - 9 * 86400000).toISOString(), has_entries: true },
      { slug: 'pediatrics', name_en: 'Pediatrics', name_ar: 'طب الأطفال', status: 'CANCELLED', sessions: 0, cases: 0, procedures: 0, emergency: 0, roadmap_done: 0, roadmap_total: 0, last_activity: null, has_entries: false }
    ]
  };
}

const portfolioStatusKey = (status) => (status === 'ACTIVE' ? 'portfolio.statusActive'
  : status === 'COMPLETED' ? 'portfolio.statusCompleted'
    : status === 'CANCELLED' ? 'portfolio.statusCancelled' : 'portfolio.statusOther');

const portfolioChip = (status) => (status === 'ACTIVE' ? 'chip chip--ok'
  : status === 'COMPLETED' ? 'chip chip--soft'
    : status === 'CANCELLED' ? 'chip chip--red' : 'chip chip--wait');

function portfolioDate(value) {
  if (!value) return '';
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return '';
  // Western digits everywhere on this screen, matching the rest of the portal.
  // Latin digits in both languages: the portal keeps one numeral style per screen, and an
  // Arabic month name reads correctly where the English one lands out of order under RTL.
  const locale = state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB';
  return at.toLocaleDateString(locale, { day: 'numeric', month: 'short', year: 'numeric' });
}

async function renderPortfolio() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'portfolio';
  const data = await loadPortfolio();
  const totals = (data && data.totals) || { specialties: 0, sessions: 0, cases: 0, procedures: 0, emergency: 0 };
  const rows = (data && Array.isArray(data.specialties)) ? data.specialties : [];
  // The RPC counts roadmap progress inside the trainee's own map, so a trainee who has done the
  // work can still read "0 of 0". Home reads the logbook summary and the curriculum total instead,
  // and both screens have to agree: when the RPC has no roadmap numbers, ask the same two sources
  // Home uses. A row that already carries a total is left exactly as the RPC returned it.
  const roadmapFix = {};
  if (!demo && rows.length) {
    // Same two reads Home uses, for the same set of logbooks Home counts (open ones only). A row
    // whose specialty has no open logbook gets no progress line at all: a cancelled or refused
    // enrollment has no curriculum progress to report, and the RPC's own total is the size of the
    // trainee's map, not the curriculum.
    const trainings = openTrainingsOf().filter((training) => rows.some((row) => row.slug === logbookSlugOf(training)));
    if (trainings.length) {
      const [summaries, catalogueTotals] = await Promise.all([loadSummaries(trainings), loadRoadmapTotals(trainings)]);
      trainings.forEach((training) => {
        const instance = instanceOf(training);
        const summary = instance ? summaries[instance.id] : null;
        const total = instance ? catalogueTotals[instance.id] : null;
        const slug = logbookSlugOf(training);
        if (summary && total && slug) roadmapFix[slug] = { done: summary.roadmap_done || 0, total };
      });
    }
  }
  const nameOf = (row) => (state.lang === 'ar' ? (row.name_ar || row.name_en) : (row.name_en || row.name_ar)) || row.slug;
  const figure = (value, label) => `<div class="pf-figure"><b>${esc(num(value || 0))}</b><span>${esc(label)}</span></div>`;

  const card = (row) => {
    const when = portfolioDate(row.last_activity);
    const hasWork = row.has_entries || row.sessions || row.cases || row.procedures;
    const progress = roadmapFix[row.slug];
    const roadmap = progress && progress.total
      ? `<p class="pf-line">${esc(t('portfolio.roadmap', { done: num(progress.done), total: num(progress.total) }))}</p>`
      : '';
    return `<article class="card pf-card">
      <header class="pf-card-head">
        <h2>${esc(nameOf(row))}</h2>
        <span class="${portfolioChip(row.status)}">${esc(t(portfolioStatusKey(row.status)))}</span>
      </header>
      ${hasWork ? `<div class="pf-figures">
        ${figure(row.sessions, t('portfolio.totalSessions'))}
        ${figure(row.cases, t('portfolio.totalCases'))}
        ${figure(row.procedures, t('portfolio.totalProcedures'))}
        ${figure(row.emergency, t('portfolio.totalEmergency'))}
      </div>
      ${roadmap}
      <p class="pf-when">${esc(when ? t('portfolio.lastActivity', { when }) : t('portfolio.noActivity'))}</p>`
        : `<p class="pf-empty">${esc(t('portfolio.emptyCard'))}</p>`}
    </article>`;
  };

  shell(`
    <div class="pf-head">
      <div>
        <h1 class="page">${esc(t('portfolio.title'))}</h1>
        <p class="lede">${esc(t('portfolio.lede'))}</p>
      </div>
      <button type="button" class="btn btn-ghost btn-sm" data-print>${esc(t('portfolio.print'))}</button>
    </div>
    ${rows.length ? `<section class="pf-totals" aria-label="${esc(t('portfolio.title'))}">
      ${figure(totals.specialties, t('portfolio.totalSpecialties'))}
      ${figure(totals.sessions, t('portfolio.totalSessions'))}
      ${figure(totals.cases, t('portfolio.totalCases'))}
      ${figure(totals.procedures, t('portfolio.totalProcedures'))}
      ${figure(totals.emergency, t('portfolio.totalEmergency'))}
    </section>
    <div class="pf-grid">${rows.map(card).join('')}</div>
    <p class="pf-note">${esc(t('portfolio.ownerNote'))}</p>`
      : `<div style="margin-top:16px">${emptyState({ icon: ICON.portfolio, title: t('portfolio.emptyTitle'), hint: t('portfolio.emptyHint'), action: `<a class="btn btn-ghost btn-sm" href="#specialties" data-go="specialties">${esc(t('logbooks.goSpecialties'))}</a>` })}</div>`}
  `, { tabbar: tabbar('portfolio') });
  bindCommon();
  // The tab is reached from a scrolled page, and Chrome's scroll anchoring can keep the old
  // position after the content is replaced, so reset once the record is on screen.
  window.scrollTo({ top: 0 });
  const printButton = document.querySelector('[data-print]');
  if (printButton) printButton.addEventListener('click', () => window.print());
}

// The specialties tab is the catalogue: what is open, what is pending, what can be asked for.
async function renderSpecialties() {
  if (state.isAdmin) return renderAdmin();
  state.route = 'specialties';
  const latest = latestAccess();
  // Only a specialty with a published, assignable HTML template can actually be approved, so
  // the rest say "soon" instead of offering a request that would sit unapprovable in the queue.
  // null means the answer is unknown (the read failed) and every row keeps its button.
  const publishable = demo ? null : await loadPublishableSpecialties();
  if (state.requestFor) await loadTrainingPlaces();
  shell(`
    <h1 class="page">${esc(t('specialties.title'))}</h1>
    <p class="lede">${esc(t('specialties.lede'))}</p>
    ${state.specialties.length ? '' : `<div style="margin-top:14px">${emptyState({ icon: ICON.specialties, title: t('empty.specialtiesTitle'), hint: t('empty.specialtiesHint') })}</div>`}
    ${state.requestFor ? placeStep() : ''}
    <div class="list" style="margin-top:14px" ${state.specialties.length && !state.requestFor ? '' : 'hidden'}>
      ${state.specialties.map((specialty) => {
        const training = trainingFor(specialty.id);
        const access = latest.get(specialty.id) || null;
        const name = specialtyName(specialty);
        if (training) {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowOpen', { n: countPhrase('trainings', state.trainings.filter((row) => row.specialty_id === specialty.id && ['CONFIRMED', 'ACTIVE'].includes(row.status)).length) }))}</span></div>
            <span class="chip chip--ok">${esc(t('chip.open'))}</span>
          </div>`;
        }
        if (access?.status === 'REJECTED') {
          return `<div class="list-row">
            <div class="mark mark--locked">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowRejected'))}${access.decision_note ? ' · ' + esc(access.decision_note) : ''}</span></div>
            ${accountApproved()
              ? `<button class="btn btn-ghost btn-sm" type="button" data-request="${esc(specialty.id)}" data-repeat="1">${esc(t('home.reRequest'))}</button>`
              : `<span class="chip chip--soft">${esc(t('gate.applyLocked'))}</span>`}
          </div>`;
        }
        if (access?.status === 'REQUESTED') {
          return `<div class="list-row">
            <div class="mark">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowPending'))}</span></div>
            <span class="chip chip--wait">${esc(t('chip.review'))}</span>
          </div>`;
        }
        if (publishable && !publishable.has(specialty.id)) {
          return `<div class="list-row">
            <div class="mark mark--locked">${esc(initial(name))}</div>
            <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowComing'))}</span></div>
            <span class="chip chip--soft">${esc(t('chip.coming'))}</span>
          </div>`;
        }
        return `<div class="list-row">
          <div class="mark mark--locked">${esc(initial(name))}</div>
          <div class="body"><b>${esc(name)}</b><span>${esc(t('home.rowLocked'))}</span></div>
          ${accountApproved()
            ? `<button class="btn btn-ghost btn-sm" type="button" data-request="${esc(specialty.id)}">${esc(t('home.request'))}</button>`
            : `<span class="chip chip--soft">${esc(t('gate.applyLocked'))}</span>`}
        </div>`;
      }).join('')}
    </div>
    ${state.specialties.length && !state.requestFor ? `<p class="caption">${esc(t('specialties.note'))}</p>` : ''}
  `, { tabbar: tabbar('specialties') });
  bindCommon();
  bindRequestButtons();
}

// Where would they train ------------------------------------------------------
// Two levels: the governorate means anywhere inside it, and its big cities can be picked one by
// one. الغربية alone is not an answer he can place someone with, because المحلة and طنطا are
// different commutes inside it.
async function loadTrainingPlaces() {
  if (state.places) return state.places;
  if (demo) { state.places = DEMO_PLACES; return state.places; }
  const { data, error } = await supabase
    .from('training_places')
    .select('governorate_code,governorate_ar,city_code,city_ar,sort_order')
    .order('sort_order', { ascending: true });
  state.places = error ? [] : (data || []);
  if (error) console.error('training places failed', error);
  return state.places;
}

const placeLabel = (code) => {
  const [gov, city] = String(code).split(':');
  const row = (state.places || []).find((item) => item.governorate_code === gov && (item.city_code || null) === (city || null));
  if (!row) return code;
  return city ? `${row.city_ar} — ${row.governorate_ar}` : row.governorate_ar;
};

function placeStep() {
  const specialty = state.specialties.find((row) => row.id === state.requestFor?.id);
  const name = specialty ? specialtyName(specialty) : '';
  const picks = state.placePicks || [];
  const chosen = picks.length
    ? `<div class="place-picks">${picks.map((code) => `<button class="chip chip--soft" type="button" data-place-remove="${esc(code)}">${esc(placeLabel(code))} <span aria-hidden="true">×</span></button>`).join('')}</div>`
    : `<p class="sub">${esc(t('place.noneYet'))}</p>`;
  const govs = [...new Map((state.places || []).map((row) => [row.governorate_code, row.governorate_ar])).entries()];
  const govOptions = govs.map(([code, label]) => `<option value="${esc(code)}"${state.placeGov === code ? ' selected' : ''}>${esc(label)}</option>`).join('');
  const inGov = (state.places || []).filter((row) => row.governorate_code === state.placeGov);
  const whole = inGov.find((row) => !row.city_code);
  const cities = inGov.filter((row) => row.city_code);
  const choices = state.placeGov
    ? `<div class="place-choices">
        ${whole ? `<label class="place-choice"><input type="checkbox" data-place-pick="${esc(whole.governorate_code)}"${picks.includes(whole.governorate_code) ? ' checked' : ''}><span>${esc(t('place.wholeGov', { gov: whole.governorate_ar }))}</span></label>` : ''}
        ${cities.map((city) => {
          const code = `${city.governorate_code}:${city.city_code}`;
          return `<label class="place-choice"><input type="checkbox" data-place-pick="${esc(code)}"${picks.includes(code) ? ' checked' : ''}><span>${esc(city.city_ar)}</span></label>`;
        }).join('')}
      </div>`
    : `<p class="sub">${esc(t('place.pickGovFirst'))}</p>`;
  return `<section class="card place-step">
    <p class="eyebrow">${esc(t('place.eyebrow', { name }))}</p>
    <h1 class="page">${esc(t('place.title'))}</h1>
    <p class="lede">${esc(t('place.lede'))}</p>
    ${chosen}
    <label class="place-gov">
      <span class="file-k">${esc(t('place.governorate'))}</span>
      <select data-place-gov>
        <option value="">${esc(t('place.chooseGov'))}</option>
        ${govOptions}
      </select>
    </label>
    ${choices}
    <div class="rowacts">
      <button class="btn btn-primary" type="button" data-place-submit>${esc(t('place.submit'))}</button>
      <button class="btn btn-ghost" type="button" data-place-cancel>${esc(t('place.cancel'))}</button>
    </div>
    <p class="hint">${esc(t('place.required'))}</p>
  </section>`;
}

function bindPlaceStep() {
  const gov = document.querySelector('[data-place-gov]');
  if (gov) {
    gov.addEventListener('change', () => { state.placeGov = gov.value; renderSpecialties(); });
  }
  document.querySelectorAll('[data-place-pick]').forEach((box) => {
    box.addEventListener('change', () => {
      const code = box.dataset.placePick;
      const set = new Set(state.placePicks || []);
      if (box.checked) set.add(code); else set.delete(code);
      state.placePicks = [...set];
      renderSpecialties();
    });
  });
  document.querySelectorAll('[data-place-remove]').forEach((chip) => {
    chip.addEventListener('click', () => {
      state.placePicks = (state.placePicks || []).filter((code) => code !== chip.dataset.placeRemove);
      renderSpecialties();
    });
  });
  const cancel = document.querySelector('[data-place-cancel]');
  if (cancel) {
    cancel.addEventListener('click', () => { state.requestFor = null; state.placePicks = []; state.placeGov = ''; renderSpecialties(); });
  }
  const submit = document.querySelector('[data-place-submit]');
  if (submit) {
    submit.addEventListener('click', async () => {
      const request = state.requestFor;
      if (!request) return;
      // The governorate is required, and the server refuses a request without one: say so here
      // rather than send something that will come back as an error.
      if (!(state.placePicks || []).length) { notice(t('place.needOne'), 'error'); return; }
      submit.disabled = true;
      state.requestFor = null;
      await requestAccess(request.id, submit, { repeat: request.repeat, places: state.placePicks || [] });
      state.placePicks = [];
      state.placeGov = '';
    });
  }
}

// The account screen is the trainee's own record: every field the platform holds, the
// ones they can change, and the ones that belong to somebody else. A field they cannot
// change says so in words instead of looking like a form that failed to load.
async function renderAccount() {
  state.route = 'account';
  if (!demo && !state.isAdmin) await loadTraineeData();
  const name = state.profile?.full_name || '';
  const email = state.user?.email || state.profile?.email || '';
  const role = state.isAdmin ? t('account.roleAdmin') : t('account.roleTrainee');
  const editing = !state.isAdmin && state.accountEdit === true;
  const shown = (field) => (field ? esc(field) : `<span class="sub">${esc(t('account.notProvided'))}</span>`);
  const line = (label, body, dir = '') => `
        <div style="display:flex;justify-content:space-between;gap:12px;align-items:baseline">
          <span class="sub">${esc(label)}</span>
          <b style="text-align:end;min-width:0;word-break:break-word"${dir ? ` dir="${dir}"` : ''}>${body}</b>
        </div>`;
  const yearValue = Number(state.profile?.year_of_study || 0);
  const yearShown = yearValue ? yearLabel(yearValue, state.profile?.graduation_year) : '';
  const phone = state.profile?.contact_phone || '';

  const detailsCard = editing ? `
    <section class="card" style="margin-top:14px">
      <h2 >${esc(t('account.details'))}</h2>
      <form class="form" id="account-form" style="margin-top:12px">
        <div class="field">
          <label for="acc-name">${esc(t('field.name'))}</label>
          <input id="acc-name" name="fullName" type="text" autocomplete="name" required value="${esc(name)}" placeholder="${esc(t('field.namePh'))}">
        </div>
        <div class="field">
          <label for="acc-university">${esc(t('field.university'))}</label>
          <input id="acc-university" name="university" type="text" required value="${esc(state.profile?.university_name || '')}" placeholder="${esc(t('field.universityPh'))}">
        </div>
        <div class="field">
          <label for="acc-year">${esc(t('field.year'))}</label>
          <select id="acc-year" name="year">
            ${yearOptions(yearValue).map((option) => `<option value="${option}"${option === yearValue ? ' selected' : ''}>${esc(yearLabel(option))}</option>`).join('')}
          </select>
        </div>
        <div class="field" id="grad-field"${yearValue === GRAD_CODE ? '' : ' hidden'}>
          <label for="grad-year">${esc(t('field.gradYear'))}</label>
          <input id="grad-year" name="gradYear" type="text" inputmode="numeric" dir="ltr" maxlength="4" autocomplete="off" value="${esc(state.profile?.graduation_year || '')}" placeholder="${esc(t('field.gradYearPh'))}">
        </div>
        <div class="field">
          <label for="acc-phone">${esc(t('field.phone'))}</label>
          <input id="acc-phone" name="phone" type="tel" dir="ltr" inputmode="tel" autocomplete="tel" maxlength="11" value="${esc(phone)}" placeholder="${esc(t('field.phonePh'))}">
          <span class="hint">${esc(t('account.phoneHint'))}</span>
        </div>
        <div class="actions">
          <button class="btn btn-primary btn-block" type="submit">${esc(t('account.save'))}</button>
          <button class="btn btn-ghost btn-block" type="button" id="account-cancel">${esc(t('account.cancel'))}</button>
        </div>
      </form>
    </section>` : `
    <section class="card" style="margin-top:14px">
      <h2 >${esc(t('account.details'))}</h2>
      <div style="display:grid;gap:10px;margin-top:12px">
        ${line(t('field.name'), shown(state.profile?.full_name || name))}
        ${line(t('field.university'), shown(state.profile?.university_name))}
        ${line(t('field.year'), shown(yearShown))}
        ${line(t('field.phone'), shown(phone), 'ltr')}
      </div>
      <div class="actions" style="margin-top:14px">
        <button class="btn btn-ghost btn-block" type="button" id="account-edit">${esc(t('account.edit'))}</button>
      </div>
    </section>`;

  // The address on the account is the only way back in, so it has to be fixable from inside.
  // Supabase sends a confirmation to the new address and moves the account when it is opened;
  // with the project's mail path this is the one step that depends on delivery.
  const emailCard = `
    <section class="card" style="margin-top:14px">
      <h2>${esc(t('account.emailTitle'))}</h2>
      <p class="sub" style="margin-top:6px">${esc(t('account.emailLede'))}</p>
      <div style="display:grid;gap:10px;margin-top:12px">
        ${line(t('account.emailCurrent'), esc(email || ''), 'ltr')}
      </div>
      <form class="form" id="email-form" style="margin-top:12px" novalidate>
        <div class="field">
          <label for="acc-email">${esc(t('account.emailNew'))}</label>
          <input id="acc-email" name="email" type="email" dir="ltr" autocomplete="email" required placeholder="name@example.com" aria-describedby="acc-email-error">
          <span class="field-error" id="acc-email-error" role="alert" hidden></span>
        </div>
        <button class="btn btn-primary btn-block" type="submit">${esc(t('account.emailSave'))}</button>
      </form>
    </section>`;

  const access = latestAccess();
  const accessRows = state.isAdmin ? '' : state.specialties.map((specialty) => {
    const training = trainingFor(specialty.id);
    const request = access.get(specialty.id) || null;
    if (!training && !request) return '';
    const specialtyLabel = esc(specialtyName(specialty));
    if (training) {
      return `<div class="list-row">
            <div class="mark">${esc(initial(specialtyLabel))}</div>
            <div class="body"><b>${specialtyLabel}</b><span>${esc(t('account.specialtyOpened'))}</span></div>
            <span class="chip chip--ok">${esc(t('chip.open'))}</span>
          </div>`;
    }
    if (request.status === 'REJECTED') {
      return `<div class="list-row">
            <div class="mark mark--locked">${esc(initial(specialtyLabel))}</div>
            <div class="body"><b>${specialtyLabel}</b><span>${esc(request.decision_note || t('home.rowRejected'))}</span></div>
            <span class="chip chip--soft">${esc(t('account.specialtyRefused'))}</span>
          </div>`;
    }
    return `<div class="list-row">
            <div class="mark">${esc(initial(specialtyLabel))}</div>
            <div class="body"><b>${specialtyLabel}</b><span>${esc(t('home.rowPending'))}</span></div>
            <span class="chip chip--wait">${esc(t('chip.review'))}</span>
          </div>`;
  }).join('');

  const docs = state.documents || [];
  const documentRows = docs.map((row) => `
        <div class="list-row">
          <div class="mark">${esc(initial(t('doc.' + row.document_type) || t('doc.default')))}</div>
          <div class="body"><b>${esc(t('doc.' + row.document_type))}</b><span>${esc(t('account.docLocked'))}</span></div>
          ${row.status === 'APPROVED' ? `<span class="chip chip--ok">${esc(t('docStatus.APPROVED'))}</span>` : row.status === 'REJECTED' ? `<span class="chip chip--soft">${esc(t('docStatus.REJECTED'))}</span>` : `<span class="chip chip--wait">${esc(t('docStatus.PENDING'))}</span>`}
        </div>`).join('');

  shell(`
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
        ${line(t('account.role'), esc(role))}
      </div>
    </section>
    ${state.isAdmin ? `<section class="card" style="margin-top:14px"><p class="sub">${esc(t('account.adminNote'))}</p></section>` : detailsCard}
    ${state.isAdmin ? '' : emailCard}
    ${state.isAdmin ? '' : `<section class="card" style="margin-top:14px">
      <h2 >${esc(t('account.specialties'))}</h2>
      ${accessRows ? `<div class="list" style="margin-top:12px">${accessRows}</div>` : `<p class="sub" style="margin-top:8px">${esc(t('account.specialtiesEmpty'))}</p>`}
      <p class="caption" style="margin-top:10px">${esc(t('account.specialtiesNote'))}</p>
    </section>
    <section class="card" style="margin-top:14px">
      <h2 >${esc(t('account.documents'))}</h2>
      ${docs.length ? `<div class="list" style="margin-top:12px">${documentRows}</div>` : `<p class="sub" style="margin-top:8px">${esc(t('account.docMissing'))}</p>`}
    </section>`}
    <section class="card" style="margin-top:14px">
      <p class="sub">${esc(t('account.signOutLede'))}</p>
      <div class="actions">
        <button class="btn btn-ghost btn-block" type="button" id="sign-out">${esc(t('account.signOut'))}</button>
      </div>
    </section>
  `, { tabbar: tabbar('account') });
  bindCommon();

  document.querySelector('#account-edit')?.addEventListener('click', () => {
    state.accountEdit = true;
    notice(null);
    renderAccount();
  });
  document.querySelector('#account-cancel')?.addEventListener('click', () => {
    state.accountEdit = false;
    notice(null);
    renderAccount();
  });
  bindGradToggle(document);
  document.querySelector('#account-form')?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const fullName = String(document.querySelector('#acc-name')?.value || '').trim();
    const university = String(document.querySelector('#acc-university')?.value || '').trim();
    const year = Number(document.querySelector('#acc-year')?.value || 0);
    const gradYear = year === GRAD_CODE ? Number(String(document.querySelector('#grad-year')?.value || '').trim()) || null : null;
    const nextPhone = String(document.querySelector('#acc-phone')?.value || '').replace(/[^0-9]/g, '');
    if (fullName.length < 2 || university.length < 2 || !year) {
      notice(t('account.fillAll'), 'error');
      return;
    }
    if (year === GRAD_CODE && !validGradYear(gradYear)) {
      notice(t('msg.gradYearNeeded'), 'error');
      return;
    }
    if (nextPhone && !/^01[0-9]{9}$/.test(nextPhone)) {
      notice(t('field.phoneInvalid'), 'error');
      return;
    }
    if (demo) {
      state.profile = { ...state.profile, full_name: fullName, university_name: university, year_of_study: year, graduation_year: gradYear, contact_phone: nextPhone || state.profile?.contact_phone || '' };
      state.accountEdit = false;
      notice(t('account.saved'), 'ok');
      return renderAccount();
    }
    const saved = await supabase.rpc('update_current_trainee_profile', {
      p_full_name: fullName,
      p_university_name: university,
      p_year_of_study: year,
      p_graduation_year: gradYear
    });
    if (saved.error) {
      notice(friendlyError(saved.error, 'account.saveFailed'), 'error');
      return;
    }
    if (nextPhone && nextPhone !== phone) {
      const phoneSaved = await supabase.rpc('set_my_contact_phone', { p_phone: nextPhone });
      if (phoneSaved.error) {
        notice(friendlyError(phoneSaved.error, 'account.saveFailed'), 'error');
        return;
      }
    }
    state.accountEdit = false;
    notice(t('account.saved'), 'ok');
    await loadTraineeData();
    await renderAccount();
  });
}

// Year of study codes: 1 to 5 are the study years, 6 and 7 the two internship years, 8 a graduate.
// A graduate also gives the year they graduated. Anything else the column can hold (it allows
// 1 to 12) falls back to "year n" rather than inventing a name for it.
const GRAD_CODE = 8;
const YEAR_CODES = [1, 2, 3, 4, 5, 6, 7, 8];
function validGradYear(value) {
  return Number.isInteger(value) && value >= 1990 && value <= 2100;
}
function yearLabel(year, gradYear) {
  const base = YEAR_CODES.includes(Number(year)) ? t('year.' + Number(year)) : t('admin.yearLine', { n: year });
  return Number(year) === GRAD_CODE && gradYear ? `${base} ${gradYear}` : base;
}
function yearOptions(current) {
  const usual = YEAR_CODES.slice();
  if (current && !usual.includes(current)) usual.push(current);
  return usual.sort((a, b) => a - b);
}
// Show the graduation year box only while "graduate" is picked.
function bindGradToggle(root) {
  const select = root.querySelector('select[name="year"]');
  const field = root.querySelector('#grad-field');
  if (!select || !field) return;
  const sync = () => { field.hidden = Number(select.value) !== GRAD_CODE; };
  select.addEventListener('change', sync);
  sync();
}

// Tell the reviewer a request is waiting. Best effort: the request itself already
// succeeded, and the server route re-checks the row with the trainee's own token.
async function notifyReviewer(applicationId) {
  if (!applicationId) return;
  try {
    const { data } = await supabase.auth.getSession();
    const token = data?.session?.access_token;
    if (!token) return;
    await fetch('/api/notifications/admin-request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ applicationId })
    });
  } catch {
    /* the request stands even when the ping does not land */
  }
}

const CARD_MAX_BYTES = 8 * 1024 * 1024;
const CARD_TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'application/pdf': 'pdf' };

// The file is not saved the moment it is picked: it is shown to the trainee first, and only
// the OK on that preview uploads it. A photo of the wrong card used to be irreversible until
// an administrator looked at it.
function previewCard(file) {
  if (!file) return;
  const extension = CARD_TYPES[file.type];
  if (!extension) { notice(t('card.badType'), 'error'); return renderHome(); }
  if (file.size > CARD_MAX_BYTES) { notice(t('card.badSize'), 'error'); return renderHome(); }
  if (state.cardPreview?.url) URL.revokeObjectURL(state.cardPreview.url);
  state.cardPreview = { file, extension, name: file.name || '', type: file.type || '', url: URL.createObjectURL(file) };
  notice(null);
  renderHome();
}

function clearCardPreview() {
  if (state.cardPreview?.url) URL.revokeObjectURL(state.cardPreview.url);
  state.cardPreview = null;
}

// Take back a document that has not been approved yet, so a wrong photo is not permanent.
async function deleteCard(docId) {
  if (!window.confirm(t('card.deleteConfirm'))) return;
  try {
    if (demo) {
      state.documents = (state.documents || []).filter((doc) => doc.id !== docId);
      notice(t('card.deleted'), 'ok');
      return renderHome();
    }
    const { data, error } = await supabase.rpc('delete_my_verification_document', { p_document_id: docId });
    if (error) throw error;
    // The row is gone; the stored file goes with it. A storage failure leaves an orphan file
    // that nobody references, which is worth a notice but not a failure of the removal.
    if (data) {
      const removed = await supabase.storage.from('trainee-verification').remove([data]);
      if (removed.error) notice(t('card.deleteFailed'), 'error');
    }
    notice(t('card.deleted'), 'ok');
    await loadTraineeData();
    await renderHome();
  } catch (error) {
    notice(friendlyError(error, 'card.deleteFailed'), 'error');
    await renderHome();
  }
}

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
    clearCardPreview();
    await loadTraineeData();
    await renderHome();
  } catch (error) {
    notice(friendlyError(error, 'card.failed'), 'error');
    await renderHome();
  }
}

async function requestAccess(specialtyId, button, { repeat = false, places = [] } = {}) {
  // A refused request must never quietly slide back into the admin queue: the trainee is
  // told why it was refused, and a second attempt is an explicit, confirmed action that
  // arrives at the reviewer marked as a repeat.
  if (repeat && !window.confirm(t('home.reRequestConfirm'))) return;
  button.disabled = true;
  try {
    if (demo) { notice(t('msg.requestSent'), 'ok'); return renderHome(); }
    // The places go in with the request, so an application can never exist without them.
    let { data: application, error } = await supabase.rpc('request_specialty_access', {
      p_specialty_id: specialtyId,
      p_note: repeat ? 'REPEAT_REQUEST' : null,
      p_places: places
    });
    // Against a database that does not take the places yet, the request goes without them and they
    // are written straight after, as they were before.
    if (error && error.code === 'PGRST202') {
      ({ data: application, error } = await supabase.rpc('request_specialty_access', {
        p_specialty_id: specialtyId,
        p_note: repeat ? 'REPEAT_REQUEST' : null
      }));
      if (!error && places.length && application?.id) {
        const placed = await supabase.rpc('set_my_preferred_places', { p_application_id: application.id, p_places: places });
        if (placed.error) console.error('saving the preferred places failed', placed.error);
      }
    }
    if (error) throw error;
    notifyReviewer(application?.id);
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

// A slice of the reference list, enough for the fixtures to show both levels.
const DEMO_PLACES = [
  { governorate_code: 'GH', governorate_ar: 'الغربية', city_code: null, city_ar: null, sort_order: 50 },
  { governorate_code: 'GH', governorate_ar: 'الغربية', city_code: 'MAHALLA', city_ar: 'المحلة الكبرى', sort_order: 51 },
  { governorate_code: 'GH', governorate_ar: 'الغربية', city_code: 'TANTA', city_ar: 'طنطا', sort_order: 52 },
  { governorate_code: 'C', governorate_ar: 'القاهرة', city_code: null, city_ar: null, sort_order: 10 },
  { governorate_code: 'C', governorate_ar: 'القاهرة', city_code: 'NASR', city_ar: 'مدينة نصر', sort_order: 11 },
  { governorate_code: 'KFS', governorate_ar: 'كفر الشيخ', city_code: null, city_ar: null, sort_order: 100 },
  { governorate_code: 'KFS', governorate_ar: 'كفر الشيخ', city_code: 'DESOUK', city_ar: 'دسوق', sort_order: 102 }
];

const openWindows = new Map();
const syncState = new Map();

// Asks the license service for a one-use launch ticket. Resolves '' when the device gate is not
// enforcing this specialty (open as before) or the service cannot be reached (fail open: the gate
// itself also fails open then). Rejects only on an explicit refusal, which the trainee must see.
async function launchTicket(instanceId) {
  if (!supabase) return '';
  try {
    const { data, error } = await supabase.functions.invoke('mentoro-license', { body: { action: 'launch', instanceId } });
    if (error) {
      const status = error.context && error.context.status;
      if (status === 403) {
        let code = '';
        try { code = (await error.context.json()).error || ''; } catch { /* keep empty */ }
        const refusal = new Error(code || 'not_allowed');
        refusal.refused = true;
        throw refusal;
      }
      return '';
    }
    return data && data.gated && typeof data.ticket === 'string' ? data.ticket : '';
  } catch (error) {
    if (error && error.refused) throw error;
    return '';
  }
}

async function openLogbook(instanceId, view = '') {
  if (!instanceId) return;
  const training = state.trainings.find((item) => instanceOf(item)?.id === instanceId);
  const path = htmlPathOf(training);
  if (!path) { notice(t('msg.notWired'), 'error'); return renderHome(); }
  const url = `${path}?instance=${instanceId}${view ? `&view=${encodeURIComponent(view)}` : ''}`;
  const existing = openWindows.get(instanceId);
  if (existing && !existing.closed) {
    // A section tap on a logbook that is already open moves it instead of opening a second one.
    if (view) existing.location.href = url;
    existing.focus();
    return;
  }
  // Open the window inside the tap so the browser allows it, then point it at the logbook once the
  // launch ticket is back. Phones block a window opened after an await.
  const child = window.open('', '_blank');
  if (!child) { notice(t('msg.popup'), 'error'); return renderHome(); }
  let ticket = '';
  try {
    ticket = await launchTicket(instanceId);
  } catch (error) {
    child.close();
    notice(t(error.message === 'access_revoked' ? 'msg.logbookRevoked' : 'msg.logbookNotAllowed'), 'error');
    return;
  }
  child.location.href = ticket ? `${url}&t=${encodeURIComponent(ticket)}` : url;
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
  let child = openWindows.get(instanceId);
  if (child && (child.closed || event.source !== child)) return;
  if (!child) {
    // Re-attach: the portal reloaded, or the logbook was opened before this tab knew about it.
    // The message is same-origin and carries a valid instance id, so adopt the window instead of
    // dropping it and leaving the logbook stuck on "connecting" forever.
    if (!event.source || typeof event.source.postMessage !== 'function') return;
    child = event.source;
    openWindows.set(instanceId, child);
    if (!syncState.has(instanceId)) {
      syncState.set(instanceId, { revision: null, loaded: false, saving: false, state: null, timer: null });
    }
  }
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

const isSpecialtyOpen = (row) => row.status === 'PUBLISHED' && row.isAssignable === true && row.templateActive !== false;

// One card per specialty, so opening the next specialty is a decision an admin can make
// from the portal instead of a SQL statement somebody has to remember to run.
function specialtyCard(item) {
  const name = specialtyName({ name_ar: item.name_ar, name_en: item.name_en });
  const open = isSpecialtyOpen(item);
  const chip = open
    ? `<span class="chip chip--ok">${esc(t('admin.specialtyStateOpen'))}</span>`
    : item.versionId
      ? `<span class="chip chip--wait">${esc(t('admin.specialtyStateDraft'))}</span>`
      : `<span class="chip chip--soft">${esc(t('admin.specialtyStateNone'))}</span>`;
  return `<section class="card" style="margin-top:12px">
      <div class="row"><h2>${esc(name)}</h2>${chip}</div>
      ${item.path ? `<p class="sub" dir="ltr" style="margin-top:4px;text-align:start">${esc(item.path)}</p>` : ''}
      ${open ? '' : item.versionId
        ? (can('MANAGE_ENROLLMENTS') ? `<div class="actions" style="margin-top:12px"><button class="btn btn-primary btn-block" type="button" data-open-specialty="${esc(item.id)}">${esc(t('admin.specialtyOpen'))}</button></div>` : '')
        : `<p class="sub" style="margin-top:8px">${esc(t('admin.specialtyNoVersion'))}</p>`}
    </section>`;
}

async function openSpecialty(specialtyId, button) {
  const item = state.catalogue.find((row) => row.id === specialtyId);
  const name = item ? specialtyName({ name_ar: item.name_ar, name_en: item.name_en }) : '';
  if (!window.confirm(t('admin.specialtyOpenConfirm', { specialty: name }))) return;
  button.disabled = true;
  const idle = button.innerHTML;
  button.textContent = t('common.busy');
  try {
    if (demo) { notice(t('admin.specialtyOpened', { specialty: name }), 'ok'); return; }
    const { error } = await supabase.rpc('admin_open_specialty_to_trainees', { p_specialty_id: specialtyId, p_note: null });
    if (error) throw error;
    notice(t('admin.specialtyOpened', { specialty: name }), 'ok');
    await loadAdminData();
    await renderAdmin();
  } catch (error) {
    notice(friendlyError(error, 'admin.specialtyOpenFailed'), 'error');
    await renderAdmin();
  } finally {
    button.disabled = false;
    button.innerHTML = idle;
  }
}

/* -------------------------------------------------------------- applicants */

// The queue reads as a list of people in order, not a table: on a phone a five-column table
// is unreadable, and the only decision on each row is a position and a yes or no.
const APPLICANT_STATE = {
  UNDER_REVIEW: ['chip--wait', 'admin.appUnderReview'],
  WAITING: ['chip--soft', 'admin.appWaitingStatus'],
  OFFERED: ['chip--ok', 'admin.appOffered'],
  ACCEPTED: ['chip--ok', 'admin.appAccepted'],
  DECLINED: ['chip--soft', 'admin.appDeclined'],
  EXPIRED: ['chip--soft', 'admin.appExpired']
};

function applicantWhen(value) {
  if (!value) return '';
  const stamp = new Date(value);
  if (Number.isNaN(stamp.getTime())) return '';
  return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG' : 'en-GB', {
    day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit'
  }).format(stamp);
}

const applicantSpecialty = (row) => (state.lang === 'ar'
  ? (row.specialty_ar || row.specialty_en || '')
  : (row.specialty_en || row.specialty_ar || ''));

function applyApplicationPayload(payload) {
  if (!payload || typeof payload !== 'object') return;
  state.applications = Array.isArray(payload.applications) ? payload.applications : [];
  state.capacity = Array.isArray(payload.capacity) ? payload.capacity : [];
}

async function loadApplications() {
  if (demo) return; // demo rows are fixtures in loadAdminData
  const { data, error } = await supabase.rpc('admin_list_applications');
  if (error) {
    state.adminError = friendlyError(error, 'admin.loadFailed');
    state.applications = null;
    state.capacity = null;
    return;
  }
  state.adminError = null;
  applyApplicationPayload(data);
}

// The position field and the two decisions, the same on the card and inside the profile, so
// he can decide while looking at the person instead of scrolling back to a card.
// Acceptance is always offered: admin_decide_application admits without a mentor when the
// specialty has no approved doctor, and only waits the applicant in the numbered list when
// approved doctors exist and every seat is taken.
function specialtyHasFreeSeat(specialtyId) {
  return (state.capacity || []).some((row) => row.specialty_id === specialtyId
    && Number(row.free ?? (Number(row.seats || 0) - Number(row.taken || 0))) > 0);
}

// The place an applicant actually holds: the live applications for that specialty counted in
// review order. The stored rank is the submission order and never goes down, so three declined
// applications leave the next live one at four - which read as a queue position that was wrong.
function livePlace(row) {
  if (!['UNDER_REVIEW', 'WAITING', 'OFFERED'].includes(row.status)) return null;
  const live = (state.applications || [])
    .filter((other) => other.specialty_id && other.specialty_id === row.specialty_id
      && ['UNDER_REVIEW', 'WAITING', 'OFFERED'].includes(other.status))
    .sort((a, b) => (a.rank_position || 0) - (b.rank_position || 0));
  const index = live.findIndex((other) => other.id === row.id);
  return index >= 0 ? index + 1 : null;
}

function applicantControls(row) {
  const decided = row.status === 'ACCEPTED' || row.status === 'DECLINED';
  // Accepting never needs a doctor: with no approved mentor in the specialty the enrollment is
  // created unassigned. The only thing worth saying out loud is the real capacity conflict,
  // where approved mentors exist and every seat is taken, because then accept waits the
  // applicant in the numbered list instead of admitting them.
  const hasMentorCapacity = (state.capacity || []).some((row_) => row_.specialty_id === row.specialty_id);
  const allFull = hasMentorCapacity && !specialtyHasFreeSeat(row.specialty_id);
  return `<div class="field" style="margin-top:12px">
        <label class="label" for="rank-${esc(row.id)}">${esc(t('admin.appOrderLabel'))}</label>
        <div class="row" style="gap:8px;align-items:center">
          <input class="input" id="rank-${esc(row.id)}" name="rank-${esc(row.id)}" type="number" inputmode="numeric" min="1" step="1" value="${esc(String(row.rank_position || 1))}" style="max-width:110px">
          <button class="btn btn-sm" type="button" data-app-rank="${esc(row.id)}">${esc(t('admin.appSaveRank'))}</button>
        </div>
        <p class="hint">${esc(t('admin.appOrderHint'))}</p>
      </div>
      ${decided ? '' : `<div class="req-actions">
        ${allFull ? `<p class="sub" style="margin:0 0 10px;grid-column:1/-1">${esc(t('admin.appAllFull'))}</p>` : ''}
        <button class="btn btn-primary btn-sm" type="button" data-app-accept="${esc(row.id)}">${esc(t('admin.appAccept'))}</button>
        <button class="btn btn-ghost btn-sm" type="button" data-app-decline="${esc(row.id)}">${esc(t('admin.appDecline'))}</button>
      </div>`}`;
}

// One applicant's profile is a real address, not a screen state: #applicant=<id> renders that
// profile on its own, survives a refresh, and can be pasted into another tab or sent to nobody
// but the administrator who already has the queue open.
const applicantHref = (id) => routeHash(['admin', 'applicants', id]);

const setApplicantHash = (id) => writeHash(id ? applicantHref(id) : routeHash(['admin', 'applicants']));

function applicantCard(row) {
  const state_ = APPLICANT_STATE[row.status] || APPLICANT_STATE.UNDER_REVIEW;
  const place = livePlace(row);
  const waiting = place ? `<p class="sub">${esc(t('admin.appPlace', { n: num(place) }))}</p>` : '';
  const offer = row.status === 'OFFERED' && row.offer_expires_at
    ? `<p class="sub">${esc(t('admin.appOfferUntil', { when: applicantWhen(row.offer_expires_at) }))}</p>` : '';
  // The assigned doctor is no longer shown: the doctor surfaces are out of the interface.
  // tabindex lets the card take focus when the administrator comes back to the queue, so the
  // keyboard lands on the row they left instead of at the top of the page.
  return `<section class="card" data-app-row="${esc(row.id)}" tabindex="-1" style="margin-top:12px">
      <button class="app-open-head" type="button" data-app-open="${esc(row.id)}">
        <span class="app-open-name">${esc(row.full_name || row.email || '')}</span>
        <span class="chip ${state_[0]}">${esc(t(state_[1]))}</span>
      </button>
      <p class="sub"><span dir="ltr">${esc(row.email || '')}${row.phone ? ` · ${esc(row.phone)}` : ''}</span></p>
      <p class="sub">${row.has_account === false
        ? `<span class="chip chip--wait">${esc(t('admin.appNoAccount'))}</span>`
        : `<span class="chip chip--ok">${esc(t('admin.appHasAccount'))}</span>`}</p>
      <p class="sub app-meta">
        <span class="app-meta-spec">${esc(applicantSpecialty(row))}</span>
        ${row.university_name ? `<span class="app-meta-dot" aria-hidden="true">·</span><span class="app-meta-univ">${esc(row.university_name)}</span>` : ''}
      </p>
      <p class="sub">${esc(t('place.onFile'))}: ${row.preferred_place_names && row.preferred_place_names.length
        ? esc(row.preferred_place_names.join(' · '))
        : `<span class="muted">${esc(t('place.none'))}</span>`}</p>
      ${waiting}${offer}
      <p class="sub">${esc(t('admin.appSubmitted', { when: applicantWhen(row.submitted_at) }))}</p>
      ${row.note ? `<p class="sub" style="unicode-bidi:plaintext;margin-top:6px">${esc(row.note)}</p>` : ''}
      <a class="btn btn-ghost btn-sm" href="${applicantHref(row.id)}" target="_blank" rel="noopener" title="${esc(t('admin.appOpenProfileNewTab'))}" style="margin-top:12px">${esc(t('admin.appOpenProfile'))}</a>
      ${applicantControls(row)}
    </section>`;
}

// The whole person, not just the row: the account the application came from, the documents
// they uploaded, and the decision controls, on one screen.
function applicantProfile(row) {
  const state_ = APPLICANT_STATE[row.status] || APPLICANT_STATE.UNDER_REVIEW;
  const docs = Array.isArray(row.documents) ? row.documents : [];
  const card = docs.find((doc) => doc.document_type === 'UNIVERSITY_ID') || null;
  const others = docs.filter((doc) => doc !== card);
  const line = (label, value) => `<div class="prow"><span class="prow-k">${esc(label)}</span><span class="prow-v">${esc(value || '—')}</span></div>`;
  const account = [
    line(t('admin.appEmail'), row.email),
    line(t('admin.appPhone'), row.phone),
    line(t('admin.appSpecialty'), applicantSpecialty(row)),
    line(t('admin.appAccountCreatedLabel'), row.account_created_at ? applicantWhen(row.account_created_at) : ''),
    line(t('admin.appAccountStatus'), row.account_status ? t(`acct.${row.account_status}`) : ''),
    line(t('admin.appUniversity'), row.university_name),
    row.graduation_year ? line(t('admin.appGradYear'), String(row.graduation_year)) : line(t('admin.appYear'), row.year_of_study ? t(`year.${row.year_of_study}`) : '')
  ].join('');
  const application = [
    line(t('admin.appSubmittedLabel'), applicantWhen(row.submitted_at)),
    livePlace(row) ? line(t('admin.appPlaceLabel'), String(livePlace(row))) : '',
    line(t('admin.appOrderLabel'), String(row.rank_position || '')),
    line(t('admin.appStatusLabel'), t(state_[1])),
    row.waiting_position ? line(t('admin.appWaitingLabel'), String(row.waiting_position)) : '',
    row.offer_expires_at ? line(t('admin.appOfferLabel'), applicantWhen(row.offer_expires_at)) : ''
  ].filter(Boolean).join('');
  // Approving the card is the act that marks the account verified, so it belongs here, next to
  // the person, rather than in another tab.
  const awaiting = ['PENDING_VERIFICATION', 'REJECTED'].includes(row.account_status);
  const canReview = can('APPROVE_REQUESTS');
  const docRow = (doc) => {
    const kind = doc.document_type === 'UNIVERSITY_ID' ? t('admin.appDocUniversityId')
      : doc.document_type === 'ENROLLMENT_LETTER' ? t('admin.appDocEnrollment') : t('admin.appDocOther');
    const review = doc.status === 'PENDING' && awaiting && canReview
      ? `<span class="doc-buttons">
          <button class="btn btn-ghost btn-sm" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(row.profile_id || '')}" data-decision="APPROVE">${esc(t('admin.docApprove'))}</button>
          <button class="btn btn-ghost btn-sm btn-danger" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(row.profile_id || '')}" data-decision="REJECT">${esc(t('admin.docReject'))}</button>
        </span>` : '';
    return `<div class="doc-line">
        <span class="doc-name">${esc(kind)}</span>
        <span class="sub">${esc(applicantWhen(doc.created_at))}</span>
        ${doc.object_path ? `<button class="btn btn-sm" type="button" data-doc-preview="${esc(doc.object_path)}">${esc(t('admin.appViewCard'))}</button>` : ''}
        ${review}
      </div>`;
  };
  return `<button class="link-quiet" type="button" data-app-back style="margin-top:6px">← ${esc(t('admin.appBack'))}</button>
    <div class="row" style="margin-top:14px;align-items:flex-start">
      <h1 class="page" style="margin:0">${esc(row.full_name || row.email || '')}</h1>
      <span class="chip ${state_[0]}">${esc(t(state_[1]))}</span>
    </div>
    <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">
      ${row.has_account === false
        ? `<span class="chip chip--wait">${esc(t('admin.appNoAccount'))}</span>`
        : `<span class="chip chip--ok">${esc(t('admin.appHasAccount'))}</span>`}
    </div>

    <section class="card" style="margin-top:16px">
      <h2>${esc(t('admin.appAccountTitle'))}</h2>
      <div class="prows">${account}</div>
    </section>

    <section class="card" style="margin-top:12px">
      <div class="row"><h2>${esc(t('admin.appDocsTitle'))}</h2><span class="chip chip--soft">${esc(t('admin.appDocsCount', { n: num(docs.length) }))}</span></div>
      ${card ? docRow(card) : `<p class="sub" style="margin-top:10px">${esc(t('admin.appNoCard'))}</p>`}
      ${others.map(docRow).join('')}
      <div class="doc-holder" id="doc-holder"></div>
      <p class="hint" style="margin-top:10px">${esc(awaiting ? t('admin.appVerifyHint') : t('admin.appDocsHint'))}</p>
    </section>

    <section class="card" style="margin-top:12px">
      <h2>${esc(t('admin.appApplicationTitle'))}</h2>
      <div class="prows">${application}</div>
      ${row.note ? `<p class="sub" style="unicode-bidi:plaintext;margin-top:10px">${esc(row.note)}</p>` : ''}
      ${applicantControls(row)}
    </section>`;
}

function capacityCard() {
  const rows = state.capacity || [];
  const editable = can('MANAGE_DOCTORS');
  const lines = rows.length
    ? rows.map((row) => `<div class="row" style="margin-top:10px;gap:8px;align-items:flex-end">
        <div style="flex:1 1 auto">
          <p class="sub">${esc(applicantSpecialty(row))} · ${esc(row.mentor || '')}</p>
          <p class="sub">${esc(t('admin.capacityTaken', { taken: num(row.taken || 0), seats: num(row.seats || 0) }))}</p>
        </div>
        ${editable ? `<input class="input" type="number" inputmode="numeric" min="0" max="500" step="1" value="${esc(String(row.seats || 0))}" data-capacity-seats="${esc(row.mentor_profile_id)}" data-capacity-specialty="${esc(row.specialty_id)}" style="max-width:96px" aria-label="${esc(t('admin.capacitySeats'))}">
        <button class="btn btn-sm" type="button" data-capacity-save>${esc(t('admin.capacitySave'))}</button>` : ''}
      </div>`).join('')
    : `<p class="sub" style="margin-top:10px">${esc(t('admin.capacityNone'))}</p>`;
  const mentors = (state.adminMentors || []).filter((row) => row.profile_status === 'APPROVED');
  const add = editable && mentors.length
    ? `<div class="field" style="margin-top:14px">
        <label class="label" for="capacity-specialty">${esc(t('admin.capacitySpecialty'))}</label>
        <select class="input" id="capacity-specialty" name="capacity-specialty">
          ${(state.catalogue || []).map((item) => `<option value="${esc(item.id)}">${esc(specialtyName(item))}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin-top:10px">
        <label class="label" for="capacity-mentor">${esc(t('admin.capacityMentor'))}</label>
        <select class="input" id="capacity-mentor" name="capacity-mentor">
          ${mentors.map((row) => `<option value="${esc(row.profile_id)}">${esc(mentorName(row))}</option>`).join('')}
        </select>
      </div>
      <div class="field" style="margin-top:10px">
        <label class="label" for="capacity-seats">${esc(t('admin.capacitySeats'))}</label>
        <div class="row" style="gap:8px;align-items:center">
          <input class="input" id="capacity-seats" name="capacity-seats" type="number" inputmode="numeric" min="0" max="500" step="1" value="0" style="max-width:110px">
          <button class="btn btn-sm" type="button" data-capacity-add>${esc(t('admin.capacityAdd'))}</button>
        </div>
      </div>`
    : editable
      ? `<p class="sub" style="margin-top:14px">${esc(t('admin.capacityNoMentors'))}</p>`
      : '';
  return `<section class="card" style="margin-top:12px">
      <h2>${esc(t('admin.capacityTitle'))}</h2>
      <p class="sub" style="margin-top:6px">${esc(t('admin.capacityLede'))}</p>
      ${lines}
      ${add}
    </section>`;
}

function applicantsList() {
  const rows = state.applications || [];
  if (!rows.length) {
    return emptyState({ icon: ICON.inbox, title: t('admin.appEmptyTitle'), hint: t('admin.appEmptyHint') });
  }
  if (state.applicantOpen) {
    const open = rows.find((row) => row.id === state.applicantOpen);
    if (open) return applicantProfile(open);
    // A pasted link to an application that has since gone must not read as an empty queue.
    state.applicantOpen = null;
    setApplicantHash(null);
    notice(t('admin.appNotFound'), 'error');
  }
  // A declined application has left the queue: the database already stops returning it, and
  // this filter keeps a stale payload or a demo row from putting it back on screen. The row
  // stays in the database with its decision and its timestamp, and out of every count below.
  const live = rows.filter((row) => row.status !== 'DECLINED');
  if (!live.length) {
    return emptyState({ icon: ICON.inbox, title: t('admin.appEmptyTitle'), hint: t('admin.appEmptyHint') });
  }
  const bySpecialty = new Map();
  live.forEach((row) => {
    const key = row.specialty_id || row.specialty_slug || '';
    if (!bySpecialty.has(key)) bySpecialty.set(key, []);
    bySpecialty.get(key).push(row);
  });
  // One closed section per specialty, so the tab opens as a short list instead of a wall of
  // cards. The header carries the count, and the waiting number when there is one, which is
  // what tells him at a glance where the work is. Which sections are open lives in state, so
  // accepting someone does not fold the section he was working in.
  // The specialty with the most live applicants sits at the top, because that is where the
  // work is. Ties break on the specialty name in the interface language, then on the id, so
  // the order never depends on the order the query happened to return.
  const collate = new Intl.Collator(state.lang === 'ar' ? 'ar-EG' : 'en-GB');
  const sections = [...bySpecialty.entries()].sort((a, b) => {
    if (b[1].length !== a[1].length) return b[1].length - a[1].length;
    const byName = collate.compare(applicantSpecialty(a[1][0]), applicantSpecialty(b[1][0]));
    if (byName) return byName;
    return String(a[0]).localeCompare(String(b[0]));
  });
  const groups = sections.map(([key, list]) => {
    const ordered = list.slice().sort((a, b) => (a.rank_position || 0) - (b.rank_position || 0));
    const open = state.openApplicants.has(key);
    const waiting = list.filter((row) => row.status === 'WAITING' || row.status === 'OFFERED').length;
    const pending = list.filter((row) => row.status === 'UNDER_REVIEW' || row.status === 'WAITING').length;
    const chips = [
      `<span class="chip chip--soft">${esc(t('admin.appGroupCount', { n: num(list.length) }))}</span>`,
      waiting ? `<span class="chip chip--wait">${esc(t('admin.appGroupWaiting', { n: num(waiting) }))}</span>` : '',
      !waiting && pending ? `<span class="chip chip--ok">${esc(t('admin.appGroupPending', { n: num(pending) }))}</span>` : ''
    ].filter(Boolean).join('');
    return `<section class="card app-group">
      <button class="app-group-head" type="button" data-app-toggle="${esc(key)}" aria-expanded="${open ? 'true' : 'false'}" aria-controls="group-${esc(key)}">
        <span class="app-group-chev">${open ? '▾' : '▸'}</span>
        <span class="app-group-name">${esc(applicantSpecialty(ordered[0]))}</span>
        <span class="app-group-meta">${chips}</span>
      </button>
      ${open ? `<div class="app-group-body" id="group-${esc(key)}">${ordered.map(applicantCard).join('')}</div>` : ''}
    </section>`;
  }).join('');
  // The queue comes first: it is what the owner opens this tab for. Capacity sits under it,
  // because it is set once and then left alone.
  // The capacity card is hidden on the owner's instruction: the doctor surfaces come out of the
  // interface while nothing is deleted. The function stays, so putting it back is one line.
  return `<p class="hint">${esc(t('admin.appGroupHint'))}</p>` + groups;
}

async function withBusyButton(button, work) {
  const idle = button.innerHTML;
  button.disabled = true;
  button.textContent = t('common.busy');
  try {
    await work();
  } finally {
    button.disabled = false;
    button.innerHTML = idle;
  }
}

async function decideApplicant(id, decision, button) {
  const row = (state.applications || []).find((item) => item.id === id);
  const name = row ? (row.full_name || row.email || '') : '';
  const confirmKey = decision === 'ACCEPT' ? 'admin.appAcceptConfirm' : 'admin.appDeclineConfirm';
  if (!window.confirm(t(confirmKey, { name }))) return;
  await withBusyButton(button, async () => {
    try {
      if (demo) { notice(t(decision === 'ACCEPT' ? 'admin.appAcceptDone' : 'admin.appDeclineDone'), 'ok'); return; }
      const { data, error } = await supabase.rpc('admin_decide_application', { p_id: id, p_decision: decision, p_mentor: null });
      if (error) throw error;
      applyApplicationPayload(data);
      notice(t(decision === 'ACCEPT' ? 'admin.appAcceptDone' : 'admin.appDeclineDone'), 'ok');
    } catch (error) {
      notice(friendlyError(error, 'admin.appFailed'), 'error');
    }
    await renderAdmin();
  });
}

async function saveApplicantRank(id, button) {
  const field = document.getElementById(`rank-${id}`);
  const position = Number(field ? field.value : 0);
  if (!Number.isFinite(position) || position < 1) return;
  await withBusyButton(button, async () => {
    try {
      if (demo) { notice(t('admin.appRankSaved'), 'ok'); return; }
      const { data, error } = await supabase.rpc('admin_set_application_rank', { p_id: id, p_position: Math.round(position) });
      if (error) throw error;
      applyApplicationPayload(data);
      notice(t('admin.appRankSaved'), 'ok');
    } catch (error) {
      notice(friendlyError(error, 'admin.appFailed'), 'error');
    }
    await renderAdmin();
  });
}

async function saveCapacity(mentorId, specialtyId, seats, button) {
  await withBusyButton(button, async () => {
    try {
      if (demo) { notice(t('admin.capacitySaved'), 'ok'); return; }
      const { data, error } = await supabase.rpc('admin_set_mentor_capacity', {
        p_mentor: mentorId, p_specialty: specialtyId, p_seats: Math.max(0, Math.round(seats))
      });
      if (error) throw error;
      applyApplicationPayload(data);
      notice(t('admin.capacitySaved'), 'ok');
    } catch (error) {
      notice(friendlyError(error, 'admin.capacityFailed'), 'error');
    }
    await renderAdmin();
  });
}

// One honest line about supply: how many open requests sit in a governorate no approved doctor
// covers. Silence when the data is not there, and silence when everything is covered - a line
// that always says zero is a line nobody reads.
function coverageLine() {
  const coverage = state.coverage;
  if (!coverage || !Array.isArray(coverage.governorates)) return '';
  const uncovered = Number(coverage.uncovered_requests || 0);
  if (!uncovered) return `<p class="hint" style="margin:0 0 10px">${esc(t('admin.coverageAllCovered'))}</p>`;
  const names = coverage.governorates
    .filter((row) => !row.has_doctor)
    .slice(0, 4)
    .map((row) => row.governorate_ar)
    .join('، ');
  return `<p class="hint" style="margin:0 0 10px"><strong>${esc(t('admin.coverageLine', { n: num(uncovered) }))}</strong>${names ? ` ${esc(names)}` : ''}</p>`;
}

async function renderAdmin() {
  state.route = 'admin';
  state.profileId = null;
  // The Requests tab is built from the applications, so they have to be here before the queue
  // is computed below. Loading them later left the first paint of the tab empty - an admin who
  // landed on Requests read "no new requests" while fifty-seven applications waited.
  if (!demo && state.applications === null) await loadApplications();
  // Where demand has no doctor. Read with the queue so the line and the cards are one picture.
  if (!demo && state.coverage === undefined) {
    const coverage = await supabase.rpc('admin_place_coverage');
    state.coverage = coverage.error ? null : coverage.data;
  }
  // One row per trainee, not one per specialty request. The counter used to count enrollment
  // rows, so eight students with thirteen requests read as thirteen trainees.
  const trainees = state.trainees || [];
  // Requests reads the applications the current flow writes - the same rows the Applicants tab
  // reads, from intake_applications - instead of the access rows it used to read. Those access
  // rows are only written for an account holder the flow reaches, so an applicant parked as
  // WAITING in a specialty with no approved mentor never showed up here. One source, one
  // decision path: the cards below are the Applicants cards, so Accept and Decline here run
  // the same admin_decide_application the Applicants tab runs.
  const queue = (state.applications || [])
    .filter((row) => ['UNDER_REVIEW', 'WAITING', 'OFFERED'].includes(row.status))
    .sort((a, b) => String(a.submitted_at || '').localeCompare(String(b.submitted_at || '')));
  const approved = trainees.filter((entry) => entry.approved.length).sort((a, b) => String(b.lastDecided || '').localeCompare(String(a.lastDecided || '')));
  const list = state.adminTab === 'queue' ? queue : approved;
  const cardCount = waitingCards().length;
  // Which screens this administrator may open at all. The database refuses the actions either
  // way; this only stops the page from offering a door that opens onto nothing.
  const allowedTabs = [
    ...(canAny(['APPROVE_REQUESTS', 'VIEW_REPORTS']) ? ['queue', 'cards', 'approved'] : []),
    ...(canAny(['MANAGE_ENROLLMENTS', 'VIEW_REPORTS']) ? ['catalogue'] : []),
    ...(can('APPROVE_REQUESTS') ? ['applicants', 'verified'] : [])
  ];
  const activeTab = allowedTabs.includes(state.adminTab) ? state.adminTab : (allowedTabs[0] || null);
  state.adminTab = activeTab;

  // Requests and Applicants read the same rows, so both need them before the list is drawn:
  // the queue above is computed from state.applications, and a null there would render as an
  // empty queue rather than as a read still in flight.
  if (activeTab === 'applicants' || activeTab === 'queue') {
    if (state.applications === null) await loadApplications();
  }
  if (activeTab === 'applicants' && can('MANAGE_DOCTORS') && state.adminMentors === null) await loadMentors();

  if (activeTab === 'verified' && state.verified === null) await loadVerifiedAccounts();

  if (!activeTab) {
    shell(`
      <p class="eyebrow">${esc(t('admin.eyebrow'))}</p>
      <h1 class="page">${esc(t('admin.title'))}</h1>
      <div class="empty" style="margin-top:16px"><p class="empty-title">${esc(t('admin.adminsNoArea'))}</p></div>
      ${noticeMarkup()}
    `, { tabbar: tabbar('admin'), screen: activeTab });
    bindCommon();
    return;
  }

  shell(`
    <p class="eyebrow">${esc(t('admin.eyebrow'))}</p>
    <h1 class="page">${esc(state.adminTab === 'catalogue' ? t('admin.specialtyTitle') : state.adminTab === 'applicants' ? t('admin.applicantsTitle') : state.adminTab === 'cards' ? t('admin.cardsTitle') : state.adminTab === 'verified' ? t('admin.verifiedTitle') : state.adminTab === 'approved' ? t('admin.traineesTitle') : t('admin.title'))}</h1>
    <p class="lede">${esc(state.adminTab === 'catalogue' ? t('admin.specialtyLede') : state.adminTab === 'applicants' ? t('admin.applicantsLede') : state.adminTab === 'cards' ? t('admin.cardsLede') : state.adminTab === 'verified' ? t('admin.verifiedLede') : state.adminTab === 'approved' ? t('admin.traineesLede') : t('admin.lede'))}</p>
    <div class="admin-links">
      ${''/* the doctors link is hidden with the rest of the doctor surfaces */}
      ${can('VIEW_REPORTS') ? `<button class="btn btn-ghost btn-sm" type="button" data-open-reports>${esc(t('admin.reportsLink'))}</button>` : ''}
      ${isOwner() ? `<button class="btn btn-ghost btn-sm" type="button" data-open-admins>${esc(t('admin.adminsLink'))}</button>` : ''}
    </div>
    ${!can('APPROVE_REQUESTS') && can('VIEW_REPORTS') ? `<p class="hint" style="margin-top:10px"><span class="chip chip--soft">${esc(t('admin.adminsReadOnly'))}</span></p>` : ''}

    <div class="tabs" role="tablist">
      ${allowedTabs.includes('queue') ? `<button class="tab ${state.adminTab === 'queue' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'queue' ? 'true' : 'false'}" data-tab="queue">${esc(t('admin.tabRequests', { n: num(queue.length) }))}</button>` : ''}
      ${allowedTabs.includes('cards') ? `<button class="tab ${state.adminTab === 'cards' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'cards' ? 'true' : 'false'}" data-tab="cards">${esc(t('admin.tabCards', { n: num(cardCount) }))}</button>` : ''}
      ${allowedTabs.includes('approved') ? `<button class="tab ${state.adminTab === 'approved' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'approved' ? 'true' : 'false'}" data-tab="approved">${esc(t('admin.tabTrainees', { n: num(approved.length) }))}</button>` : ''}
      ${allowedTabs.includes('catalogue') ? `<button class="tab ${state.adminTab === 'catalogue' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'catalogue' ? 'true' : 'false'}" data-tab="catalogue">${esc(t('admin.tabSpecialties', { n: num(state.catalogue.filter((row) => !isSpecialtyOpen(row)).length) }))}</button>` : ''}
      ${allowedTabs.includes('applicants') ? `<button class="tab ${state.adminTab === 'applicants' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'applicants' ? 'true' : 'false'}" data-tab="applicants">${esc(t('admin.tabApplicants', { n: num((state.applications || []).filter((row) => row.status === 'UNDER_REVIEW' || row.status === 'WAITING').length) }))}</button>` : ''}
      ${allowedTabs.includes('verified') ? `<button class="tab ${state.adminTab === 'verified' ? 'is-active' : ''}" type="button" role="tab" aria-selected="${state.adminTab === 'verified' ? 'true' : 'false'}" data-tab="verified">${esc(t('admin.tabVerified', { n: num((state.verified || []).length) }))}</button>` : ''}
    </div>

    ${state.waFollowUp ? waFollowUpCard() : ''}
    ${state.adminError ? `<div class="empty"><p class="empty-title">${esc(state.adminError)}</p><button class="btn btn-sm" type="button" data-retry-admin>${esc(t('admin.retry'))}</button></div>` : state.adminTab === 'verified' ? (state.cardOpen ? cardFile(state.cardOpen) : verifiedList()) : state.adminTab === 'applicants' ? applicantsList()
      : state.adminTab === 'cards' ? (state.cardOpen ? cardFile(state.cardOpen) : cardsList())
      : state.adminTab === 'catalogue' ? (state.catalogue.length ? state.catalogue.map(specialtyCard).join('') : emptyState({ icon: ICON.specialties, title: t('empty.specialtiesTitle'), hint: t('empty.specialtiesHint') })) : list.length ? (state.adminTab === 'queue' ? `${coverageLine()}${list.map(applicantCard).join('')}` : list.map((entry) => traineeRow(entry)).join(''))
      : emptyState(state.adminTab === 'queue'
        ? {
            icon: ICON.inbox,
            title: t('empty.queueTitle'),
            hint: t('empty.queueHint'),
            action: `<button class="btn btn-ghost btn-sm" type="button" data-tab="approved">${esc(t('empty.queueAction'))}</button>`
          }
        : {
            icon: ICON.account,
            title: t('empty.traineesTitle'),
            hint: t('empty.traineesHint'),
            action: `<button class="btn btn-ghost btn-sm" type="button" data-tab="queue">${esc(t('empty.traineesAction'))}</button>`
          })}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin'), screen: activeTab });

  bindCommon();
  bindAdminEvents();
  // The tab strip is one scrolling row on a phone; open it on the tab he is standing on rather
  // than at the first tab, and never move the page itself.
  const strip = document.querySelector('.tabs');
  const activeTabButton = strip && strip.querySelector('.tab.is-active');
  if (strip && activeTabButton && strip.scrollWidth > strip.clientWidth + 4) {
    activeTabButton.scrollIntoView({ block: 'nearest', inline: 'center' });
  }
  // A lane label cut mid-word reads as broken unless the strip says there is more of it. The fade
  // marks the edge that still has lanes behind it, and follows the scroll in either direction.
  if (strip) {
    const markStrip = () => {
      if (strip.scrollWidth - strip.clientWidth <= 4) { strip.removeAttribute('data-overflow'); return; }
      const atStart = Math.abs(strip.scrollLeft) <= 2;
      const atEnd = Math.abs(strip.scrollLeft) + strip.clientWidth >= strip.scrollWidth - 2;
      strip.setAttribute('data-overflow', atStart ? 'end' : atEnd ? 'start' : 'both');
    };
    markStrip();
    strip.addEventListener('scroll', markStrip, { passive: true });
  }
}

// The outcome message stays one tap away after a decision, on whichever screen is showing.
function waFollowUpCard() {
  return `<a class="card wa-card" href="${esc(state.waFollowUp.href)}" target="_blank" rel="noopener noreferrer" style="margin-top:14px;display:block;text-decoration:none">
      <b>${esc(t('admin.waSend'))}</b>
      <span class="sub">${esc(t('admin.waHint'))}</span>
    </a>`;
}

async function openTrainee(traineeId) {
  if (!traineeById(traineeId)) return;
  state.profileId = traineeId;
  state.route = 'trainee';
  window.scrollTo({ top: 0 });
  await renderTraineeProfile();
}

// A decision reloads the data and re-renders whatever the admin is looking at: the list, or
// the trainee profile they decided from.
async function refreshAdminView() {
  if (state.route === 'trainee' && state.profileId) return renderTraineeProfile();
  return renderAdmin();
}

// One trainee: who they are, their university card, and every specialty they asked for with
// the decision controls for each. This is the screen the list opens into, so a trainee with
// several specialties is one person with several decisions instead of several people.
async function renderTraineeProfile() {
  const trainee = traineeById(state.profileId);
  if (!trainee) return renderAdmin();
  state.route = 'trainee';
  const profile = trainee.profile || {};
  const details = trainee.trainee || {};
  const name = profile.full_name || profile.email || '';
  const accountStatus = profile.account_status || '';
  const statusChip = accountStatus === 'VERIFIED'
    ? `<span class="chip chip--ok">${esc(t('admin.accountVerified'))}</span>`
    : accountStatus === 'REJECTED'
      ? `<span class="chip chip--red">${esc(t('admin.accountRejected'))}</span>`
      : `<span class="chip chip--soft">${esc(t('admin.accountPending'))}</span>`;
  const groups = specialtyGroupsOf(trainee);

  shell(`
    <p class="eyebrow">${esc(t('admin.eyebrow'))}</p>
    <button class="link-quiet" type="button" data-back-admin>${esc(t('admin.backToList'))}</button>
    <h1 class="page" style="margin-top:8px">${esc(name)}</h1>
    <p class="lede">${esc(t('admin.profileLede'))}</p>

    <section class="card card--lead">
      <div class="profile-head">
        <div class="mark">${esc(initial(name))}</div>
        <div class="body">
          <b>${esc(name)}</b>
          <span>${esc(profileLine(details) || t('admin.incomplete'))}</span>
        </div>
      </div>
      <div class="req-meta" style="margin-top:12px">
        ${profile.email ? `<span class="sub" dir="ltr">${esc(profile.email)}</span>` : ''}
        ${details.contact_phone ? `<span class="sub" dir="ltr">${esc(details.contact_phone)}</span>` : ''}
        ${statusChip}
      </div>
    </section>

    <div class="section-head">
      <h2>${esc(t('admin.specialtiesHeading'))}</h2>
      <span>${esc(countPhrase('specialties', trainee.access.length))}</span>
    </div>
    ${groups.length
      ? groups.map((group) => specialtyGroupCard(group, trainee)).join('')
      : `<div class="empty"><p class="empty-title">${esc(t('admin.noSpecialties'))}</p></div>`}

    <div class="section-head"><h2>${esc(t('admin.cardHeading'))}</h2></div>
    ${(trainee.documents || []).length
      ? `<ul class="doc-list">${trainee.documents.map((doc) => documentRow(doc, trainee)).join('')}</ul><p class="hint">${esc(t('admin.imageHint'))}</p>`
      : `<p class="hint">${esc(t('admin.noDocs'))}</p>`}
    ${state.waFollowUp ? waFollowUpCard() : ''}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });

  bindCommon();
  bindAdminEvents();
}

function bindAdminEvents() {
  document.querySelectorAll('[data-app-toggle]').forEach((button) => {
    button.addEventListener('click', () => {
      const key = button.dataset.appToggle;
      if (state.openApplicants.has(key)) state.openApplicants.delete(key);
      else state.openApplicants.add(key);
      renderAdmin();
    });
  });
  document.querySelectorAll('[data-app-open]').forEach((button) => {
    button.addEventListener('click', () => {
      state.queueFocusId = button.dataset.appOpen;
      state.applicantOpen = button.dataset.appOpen;
      setApplicantHash(state.applicantOpen);
      renderAdmin();
    });
  });
  const back = document.querySelector('[data-app-back]');
  if (back) back.addEventListener('click', () => {
    state.applicantOpen = null;
    writeHash(routeHash(['admin', 'applicants']), { replace: true });
    renderAdmin();
  });
  document.querySelectorAll('[data-doc-preview]').forEach((button) => {
    button.addEventListener('click', () => previewVerificationImage(button.dataset.docPreview, button));
  });
  if (demo && state.demoPreviewDoc) {
    state.demoPreviewDoc = false;
    const first = document.querySelector('[data-doc-preview]');
    if (first) previewVerificationImage(first.dataset.docPreview, first);
  }
  document.querySelectorAll('[data-app-accept]').forEach((button) => {
    button.addEventListener('click', () => decideApplicant(button.dataset.appAccept, 'ACCEPT', button));
  });
  document.querySelectorAll('[data-app-decline]').forEach((button) => {
    button.addEventListener('click', () => decideApplicant(button.dataset.appDecline, 'DECLINE', button));
  });
  document.querySelectorAll('[data-app-rank]').forEach((button) => {
    button.addEventListener('click', () => saveApplicantRank(button.dataset.appRank, button));
  });
  document.querySelectorAll('[data-capacity-save]').forEach((button) => {
    button.addEventListener('click', () => {
      const field = button.parentElement.querySelector('[data-capacity-seats]');
      if (!field) return;
      saveCapacity(field.dataset.capacitySeats, field.dataset.capacitySpecialty, Number(field.value), button);
    });
  });
  document.querySelectorAll('[data-capacity-add]').forEach((button) => {
    button.addEventListener('click', () => {
      const mentor = document.getElementById('capacity-mentor');
      const specialty = document.getElementById('capacity-specialty');
      const seats = document.getElementById('capacity-seats');
      if (!mentor || !specialty || !seats) return;
      saveCapacity(mentor.value, specialty.value, Number(seats.value), button);
    });
  });
  document.querySelectorAll('[data-tab]').forEach((button) => {
    button.addEventListener('click', async () => {
      state.adminTab = button.dataset.tab;
      state.profileId = null;
      state.applicantOpen = null;
      state.cardOpen = null;
      writeHash(routeHash(['admin'], button.dataset.tab === 'applicants' ? {} : { tab: button.dataset.tab }));
      await renderAdmin();
    });
  });
  document.querySelectorAll('[data-verified-open]').forEach((row) => {
    const open = () => openCardFile(row.dataset.verifiedOpen);
    row.addEventListener('click', open);
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); open(); }
    });
  });
  const verifiedSearch = document.querySelector('[data-verified-search]');
  if (verifiedSearch) {
    verifiedSearch.addEventListener('input', () => {
      state.verifiedSearch = verifiedSearch.value;
      renderAdmin();
    });
  }
  document.querySelectorAll('[data-open-mentors]').forEach((button) => {
    button.addEventListener('click', () => openMentors());
  });
  document.querySelectorAll('[data-open-admins]').forEach((button) => {
    button.addEventListener('click', () => openAdmins());
  });
  document.querySelectorAll('[data-open-reports]').forEach((button) => {
    button.addEventListener('click', () => openReports());
  });
  document.querySelector('#admin-add-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    addAdmin(event.currentTarget);
  });
  document.querySelectorAll('form[data-permissions]').forEach((form) => {
    form.addEventListener('submit', (event) => {
      event.preventDefault();
      saveAdminPermissions(form);
    });
  });
  document.querySelectorAll('[data-remove-admin]').forEach((button) => {
    button.addEventListener('click', () => { state.adminRemove = button.dataset.removeAdmin; renderAdmins(); });
  });
  document.querySelectorAll('[data-cancel-remove]').forEach((button) => {
    button.addEventListener('click', () => { state.adminRemove = null; renderAdmins(); });
  });
  const typedRemoval = document.querySelector('#remove-typed');
  const confirmRemoval = document.querySelector('[data-confirm-remove]');
  if (typedRemoval && confirmRemoval) {
    const target = (state.admins || []).find((row) => row.user_id === confirmRemoval.dataset.confirmRemove);
    const expected = String((target && target.email) || '').trim().toLowerCase();
    // Typing the address is the confirmation: a removal is not a one-click action.
    typedRemoval.addEventListener('input', () => {
      confirmRemoval.disabled = typedRemoval.value.trim().toLowerCase() !== expected;
      confirmRemoval.setAttribute('aria-disabled', String(confirmRemoval.disabled));
    });
    confirmRemoval.addEventListener('click', () => {
      removeAdmin(confirmRemoval.dataset.confirmRemove, (document.querySelector('#remove-reason') || {}).value || '', confirmRemoval);
    });
  }
  document.querySelectorAll('[data-open-trainee]').forEach((button) => {
    button.addEventListener('click', () => openTrainee(button.dataset.openTrainee));
  });
  document.querySelectorAll('[data-back-admin]').forEach((button) => {
    button.addEventListener('click', () => { state.profileId = null; renderAdmin(); });
  });
  bindCardBoard();
  document.querySelectorAll('[data-card-back]').forEach((button) => {
    button.addEventListener('click', () => closeCardFile());
  });
  document.querySelectorAll('[data-file-doc]').forEach((button) => {
    button.addEventListener('click', () => openFileCard(button));
    // The file is one card, so it loads straight away instead of waiting for a scroll.
    if (!(state.cardThumbs && state.cardThumbs[button.dataset.fileDoc])) loadCardThumb(button);
  });
  document.querySelectorAll('[data-approve-no-doc]').forEach((button) => {
    button.addEventListener('click', () => approveWithoutDocument(button.dataset.approveNoDoc, button));
  });
  document.querySelectorAll('[data-review-doc]').forEach((button) => {
    button.addEventListener('click', () => reviewDocument(button.dataset.reviewDoc, button.dataset.trainee, button.dataset.decision, button));
  });
  document.querySelectorAll('[data-open-specialty]').forEach((button) => {
    button.addEventListener('click', () => openSpecialty(button.dataset.openSpecialty, button));
  });
  document.querySelectorAll('[data-retry-admin]').forEach((button) => {
    button.addEventListener('click', async () => {
      state.adminError = null;
      await loadAdminData();
      await renderAdmin();
    });
  });
  document.querySelectorAll('[data-decide]').forEach((button) => {
    button.addEventListener('click', () => decide(button.dataset.decide, button.dataset.decision, button));
  });
  document.querySelectorAll('[data-revoke]').forEach((button) => {
    button.addEventListener('click', () => revoke(button.dataset.revoke, button));
  });
  document.querySelectorAll('[data-goto-cards]').forEach((button) => {
    button.addEventListener('click', async () => { state.adminTab = 'cards'; state.profileId = null; await renderAdmin(); });
  });
  document.querySelectorAll('[data-view-doc]').forEach((button) => {
    button.addEventListener('click', () => openVerificationImage(button.dataset.viewDoc, button));
  });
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

// The card image, inside the profile. Storage hands out a 60-second signed URL; the bytes are
// fetched with it and shown through a blob URL, so the signed link never lands in the DOM, in
// state or in a log, and the picture dies with the page.
async function previewVerificationImage(objectPath, button) {
  const holder = document.getElementById('doc-holder');
  if (!objectPath || !holder) return;
  button.disabled = true;
  try {
    if (demo) {
      holder.innerHTML = `<img class="doc-image" src="/demo-university-card.svg" alt="${esc(t('admin.appDocUniversityId'))}"><p class="hint">${esc(t('admin.appDemoImage'))}</p>`;
      return;
    }
    const { data, error } = await supabase.storage.from('trainee-verification').createSignedUrl(objectPath, 60);
    if (error) throw error;
    const response = await fetch(data.signedUrl);
    if (!response.ok) throw new Error('image');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    holder.innerHTML = '';
    const img = document.createElement('img');
    img.className = 'doc-image';
    img.alt = t('admin.appDocUniversityId');
    img.src = url;
    holder.appendChild(img);
  } catch (error) {
    notice(friendlyError(error, 'admin.imageError'), 'error');
  } finally {
    button.disabled = false;
  }
}

// The notification system this product actually needs: the admin taps once and WhatsApp opens
// with the message written, sent from their own number. No outbox, no mail infrastructure.
function waLink(phone, text) {
  const digits = String(phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  // Local Egyptian numbers arrive as 01xxxxxxxxx; wa.me needs the country code.
  const international = digits.startsWith('0') ? `20${digits.slice(1)}` : digits;
  return `https://wa.me/${international}?text=${encodeURIComponent(text)}`;
}

function waText(kind, { name, specialty, note }) {
  const portal = `${location.origin}${location.pathname}`;
  const who = name || t('admin.traineeFallback');
  const what = specialty || '';
  if (kind === 'APPROVE') return t('admin.waApprove', { name: who, specialty: what, portal });
  if (kind === 'REJECT') return t('admin.waReject', { name: who, specialty: what, note: note ? ` ${note}` : '' });
  return t('admin.waNudgeText', { name: who, specialty: what });
}

// University and year travel together; the faculty is no longer asked.
function profileLine(profile) {
  if (!profile) return '';
  const parts = [profile.university_name].filter(Boolean);
  if (profile.year_of_study) parts.push(yearLabel(profile.year_of_study, profile.graduation_year));
  return parts.join(' · ');
}

// University cards are reviewed on their own, per trainee, whether or not a specialty was ever
// requested. Approving one verifies the account; specialty requests are a separate decision.
// The new-accounts screen is a board of what each account is still missing. The reviewer reads
// the shape of the backlog first - how many are waiting on a card, how many cards are waiting on
// a decision, how many profiles are incomplete - and then works one lane.
function cardLaneOf(item) {
  const trainee = item.trainee_profiles || {};
  const docs = item.documents || [];
  if (!trainee.university_name || !trainee.year_of_study) return 'incomplete';
  if (docs.some((doc) => doc.status === 'PENDING')) return 'card';
  return 'nocards';
}

// The phone shows one lane at a time behind the chips; the desktop keeps the whole board.
function isPhoneBoard() {
  return typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(max-width: 900px)').matches;
}

// One rule for the whole board and its tab counter: an account that is not waiting on a
// decision is not on it. The board and the number can never disagree.
function waitingCards() {
  return (state.cards || []).filter((item) => ['PENDING_VERIFICATION', 'REJECTED'].includes((item.profiles || {}).account_status));
}

// The account file: everything the account signed up with, the card at full size with its
// decision, and - when there is no card to review - an approval that says so in the record.
// It has its own address (#/admin/cards/<id>), so a link opens it and Back returns to the lane.
function cardFile(id) {
  const back = `<button class="btn btn-ghost btn-sm" type="button" data-card-back>${esc(t('admin.cardFileBack'))}</button>`;
  const item = waitingCards().find((row) => row.trainee_profile_id === id)
    || (state.verified || []).find((row) => row.trainee_profile_id === id);
  if (!item) {
    return `<p class="eyebrow">${esc(t('admin.cardFileTitle'))}</p>
      <p class="sub">${esc(t('admin.cardFileGone'))}</p>${back}`;
  }
  const profile = item.profiles || {};
  const trainee = item.trainee_profiles || {};
  const docs = item.documents || [];
  const pending = docs.find((doc) => doc.status === 'PENDING');
  const app = (state.applications || []).find((row) => row.profile_id === id && row.status !== 'DECLINED')
    || (state.applications || []).find((row) => row.profile_id === id);
  const status = profile.account_status || '';
  const statusChip = status === 'VERIFIED'
    ? `<span class="chip chip--ok">${esc(t('admin.accountVerified'))}</span>`
    : status === 'REJECTED'
      ? `<span class="chip chip--red">${esc(t('admin.accountRejected'))}</span>`
      : `<span class="chip chip--soft">${esc(t('admin.accountPending'))}</span>`;
  // Nothing here blocks an approval. The list is what the reviewer is choosing to accept, and
  // the same list goes into the audit row so the gap is on the record afterwards.
  const missing = [];
  if (!trainee.university_name) missing.push(t('admin.missingUniversity'));
  if (!trainee.year_of_study) missing.push(t('admin.missingYear'));
  if (!pending) missing.push(t('admin.cardNotUploaded'));
  const fact = (label, value, ltr) => `<div class="file-row"><span class="file-k">${esc(label)}</span><span class="file-v"${ltr ? ' dir="ltr"' : ''}>${esc(value || '—')}</span></div>`;
  const approveNoDoc = can('APPROVE_REQUESTS')
    ? `<div class="rowacts"><button class="sbtn pri" type="button" data-approve-no-doc="${esc(item.trainee_profile_id)}">${esc(t('admin.approveNoDoc'))}</button></div>
      <p class="hint">${esc(t('admin.approveNoDocHint'))}</p>`
    : '';
  const cardBlock = pending
    ? `<button class="file-doc" type="button" data-file-doc="${esc(item.trainee_profile_id)}" data-card-thumb="${esc(item.trainee_profile_id)}" data-doc-path="${esc(pending.object_path || '')}">
        ${state.cardThumbs && state.cardThumbs[item.trainee_profile_id]
          ? `<img src="${esc(state.cardThumbs[item.trainee_profile_id])}" alt="${esc(t('admin.cardThumb'))}">`
          : `<span class="thumb-load">${esc(t('admin.cardThumb'))}</span>`}
      </button>
      ${can('APPROVE_REQUESTS') ? `<div class="rowacts">
        <button class="sbtn pri" type="button" data-review-doc="${esc(pending.id)}" data-trainee="${esc(item.trainee_profile_id)}" data-decision="APPROVE">${esc(t('admin.docApprove'))}</button>
        <button class="sbtn" type="button" data-review-doc="${esc(pending.id)}" data-trainee="${esc(item.trainee_profile_id)}" data-decision="REJECT">${esc(t('admin.docReject'))}</button>
      </div>` : ''}`
    : `<p class="sub">${esc(t('admin.cardFileNoDoc'))}</p>`;
  // The gap goes first: it is the reason the file is open, and the approval that accepts it sits
  // with it instead of at the bottom of the page. Then the facts, and the card beside them on a
  // desk, under them on a phone.
  return `<div class="file">
    <p class="file-top-back">${back}</p>
    <p class="eyebrow">${esc(t('admin.cardFileTitle'))}</p>
    <h1 class="page file-name">${esc(profile.full_name || profile.email || '')}</h1>
    <p class="file-status">${statusChip}</p>
    ${missing.length ? `<section class="card file-card file-missing">
      <p class="file-k">${esc(t('admin.fileMissing'))}</p>
      <p class="sub">${esc(missing.join(' · '))}</p>
      <p class="hint">${esc(t('admin.fileMissingHint'))}</p>
      ${pending ? '' : approveNoDoc}
    </section>` : ''}
    <div class="file-grid">
      <section class="card file-card">
        ${fact(t('admin.appEmail'), profile.email, true)}
        ${fact(t('admin.appPhone'), trainee.contact_phone, true)}
        ${fact(t('admin.appUniversity'), trainee.university_name)}
        ${fact(t('admin.appYear'), trainee.year_of_study ? yearLabel(trainee.year_of_study, trainee.graduation_year) : '')}
        ${fact(t('admin.appSpecialty'), app ? applicantSpecialty(app) : t('admin.fileNoSpecialty'))}
        ${fact(t('admin.fileSubmitted'), profile.created_at ? applicantWhen(profile.created_at) : '')}
        ${fact(t('place.onFile'), livePlaces())}
      </section>
      ${pending ? `<section class="card file-card">
        <p class="file-k">${esc(t('admin.fileCard'))}</p>
        ${cardBlock}
      </section>` : ''}
    </div>
    ${attemptHistory(id)}
    <p class="file-back">${back}</p>`;
}

// Every attempt this person has made, refused ones included. The queue hides DECLINED rows so its
// totals agree with the specialty counters; the file is where the reviewer sees that this is a
// second attempt and what the first one was refused for.
// The picks of the live attempt, which is the one a reviewer acts on. An empty answer prints a
// dash like every other missing fact: a gap, not a refusal.
function livePlaces() {
  const rows = state.fileHistoryFor === state.cardOpen ? (state.fileHistory || []) : [];
  const live = rows.find((row) => ['WAITING', 'OFFERED', 'UNDER_REVIEW', 'ACCEPTED'].includes(row.status)) || rows[0];
  const names = (live && live.preferred_place_names) || [];
  return names.length ? names.join(' · ') : '';
}

function attemptHistory(profileId) {
  // The file can be reached by a direct link, not only by tapping a row, so the history is asked
  // for here too: whoever renders the file for the first time triggers the read once.
  if (state.fileHistoryFor !== profileId) {
    loadFileHistory(profileId).then(() => { if (state.cardOpen === profileId) renderAdmin(); });
  }
  const rows = state.fileHistoryFor === profileId ? state.fileHistory : null;
  if (!rows || !rows.length) {
    return `<section class="card file-card file-attempts">
      <p class="file-k">${esc(t('admin.fileAttempts'))}</p>
      <p class="sub">${esc(t('admin.fileAttemptsNone'))}</p>
    </section>`;
  }
  return `<section class="card file-card file-attempts">
    <p class="file-k">${esc(t('admin.fileAttempts'))}</p>
    <ul class="attempt-list">
      ${rows.map((row) => {
        const meta = APPLICANT_STATE[row.status] || APPLICANT_STATE.UNDER_REVIEW;
        const labelKey = row.status === 'WAITING' && row.waiting_position ? 'admin.appWaiting' : meta[1];
        const when = applicantWhen(row.submitted_at);
        const decided = row.decided_at ? applicantWhen(row.decided_at) : '';
        return `<li class="attempt-row">
          <div class="attempt-head">
            <b>${esc(state.lang === 'ar' ? (row.specialty_ar || '') : (row.specialty_en || row.specialty_ar || ''))}</b>
            <span class="chip ${esc(meta[0])}">${esc(t(labelKey, { n: row.waiting_position || '' }))}</span>
          </div>
          <span class="attempt-when">${esc(when ? t('admin.fileAttemptSubmitted', { when }) : '')}${decided ? ' · ' + esc(t('admin.fileAttemptDecided', { when: decided })) : ''}</span>
          ${row.preferred_place_names && row.preferred_place_names.length ? `<span class="attempt-when">${esc(t('place.onFile'))}: ${esc(row.preferred_place_names.join(' · '))}</span>` : ''}
        </li>`;
      }).join('')}
    </ul>
  </section>`;
}

async function loadFileHistory(profileId) {
  if (!profileId) return;
  // Claim the id before the read so a re-render cannot start a second request for the same file.
  state.fileHistoryFor = profileId;
  state.fileHistory = null;
  if (demo) {
    state.fileHistory = (state.applications || [])
      .filter((row) => row.profile_id === profileId || row.trainee_profile_id === profileId)
      .slice()
      .sort((a, b) => new Date(b.submitted_at || 0) - new Date(a.submitted_at || 0));
    return;
  }
  try {
    const { data, error } = await supabase.rpc('admin_application_history', { p_profile_id: profileId });
    if (error) throw error;
    state.fileHistory = Array.isArray(data) ? data : [];
  } catch (error) {
    console.error('application history failed', error);
    state.fileHistory = [];
  }
}

// Approving an account with no card, or whose profile is still missing fields. The database
// writes an audit row saying no document backed it, so the gap stays visible afterwards.
async function approveWithoutDocument(profileId, button) {
  if (!window.confirm(t('admin.approveNoDocConfirm'))) return;
  const scrollY = window.scrollY;
  button.disabled = true;
  try {
    if (demo) { notice(t('admin.approveNoDocDone'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_approve_account_without_document', { p_profile_id: profileId });
    if (error) throw error;
    notice(t('admin.approveNoDocDone'), 'ok');
    state.cardOpen = null;
    await loadAdminData();
    writeHash(routeHash(['admin', 'cards']), { replace: true });
    await refreshAdminView();
    holdCardPosition(profileId, scrollY);
  } catch (error) {
    console.error('approve without document failed', error);
    notice(friendlyError(error, 'admin.approveNoDocFailed'), 'error');
  } finally {
    button.disabled = false;
  }
}

// Everyone he has accepted, applied or not. A person he approved who never asked for a specialty
// appears on no other board, so this tab exists to make them findable as a group.
function verifiedList() {
  const rows = state.verified || [];
  const q = (state.verifiedSearch || '').trim().toLowerCase();
  const shown = q
    ? rows.filter((row) => [row.full_name, row.email, row.university_name, row.contact_phone]
      .filter(Boolean).join(' ').toLowerCase().includes(q))
    : rows;
  const search = `<label class="lanes-search"><input type="search" data-verified-search value="${esc(state.verifiedSearch || '')}" placeholder="${esc(t('admin.verifiedSearch'))}" aria-label="${esc(t('admin.verifiedSearch'))}"></label>`;
  if (!rows.length) {
    return search + emptyState({ icon: ICON.account, title: t('empty.verifiedTitle'), hint: t('empty.verifiedHint') });
  }
  const item = (row) => {
    const name = row.full_name || row.email || '';
    const meta = [row.university_name, row.year_of_study ? yearLabel(row.year_of_study, row.graduation_year) : '', row.contact_phone].filter(Boolean).join(' · ') || t('admin.incomplete');
    const searchText = [name, row.email, row.university_name, row.contact_phone].filter(Boolean).join(' ').toLowerCase();
    const applied = row.has_applied
      ? `<span class="chip chip--soft">${esc(t('admin.verifiedApplied', { n: num(row.live_applications || 0) }))}</span>`
      : `<span class="chip chip--wait">${esc(t('admin.verifiedNoApplication'))}</span>`;
    const gap = row.missing_fields && row.missing_fields.length
      ? `<span class="chip chip--red">${esc(t('admin.verifiedGap'))}</span>`
      : '';
    return `<article class="item" data-verified-open="${esc(row.trainee_profile_id)}" tabindex="0" role="link" data-search="${esc(searchText)}">
      <span class="av" aria-hidden="true">${esc((name.trim().charAt(0) || '·'))}</span>
      <div><div class="nm">${esc(name)}</div><div class="meta">${esc(meta)}</div></div>
      <div class="rowacts">${applied}${gap}</div>
    </article>`;
  };
  return `${search}
    <p class="lanes-counts">${esc(t('admin.verifiedCounts', { a: num(rows.length), b: num(rows.filter((row) => !row.has_applied).length) }))}</p>
    ${shown.map(item).join('') || `<p class="quiet">${esc(t('admin.laneEmpty'))}</p>`}`;
}

async function loadVerifiedAccounts() {
  if (demo) {
    state.verified = (state.verifiedDemo || []);
    return;
  }
  try {
    const { data, error } = await supabase.rpc('admin_list_verified_accounts');
    if (error) throw error;
    state.verified = (Array.isArray(data) ? data : []).map((row) => ({
      trainee_profile_id: row.trainee_profile_id,
      full_name: row.full_name,
      email: row.email,
      contact_phone: row.contact_phone,
      university_name: row.university_name,
      year_of_study: row.year_of_study,
      graduation_year: row.graduation_year,
      live_applications: row.live_applications,
      has_applied: row.has_applied,
      missing_fields: row.missing_fields || [],
      profiles: { full_name: row.full_name, email: row.email, account_status: row.account_status, created_at: row.created_at },
      trainee_profiles: { university_name: row.university_name, year_of_study: row.year_of_study, graduation_year: row.graduation_year, contact_phone: row.contact_phone },
      documents: []
    }));
  } catch (error) {
    console.error('verified accounts failed', error);
    state.verified = [];
  }
}

// A card's wait, short enough to survive the row's one-line meta on a phone.
function cardAge(value) {
  const at = new Date(value).getTime();
  if (Number.isNaN(at)) return '';
  const days = Math.floor((Date.now() - at) / 86400000);
  if (days <= 0) return t('admin.waitedToday');
  // Latin digits, like every other count on this board.
  return t('admin.waitedDays', { n: String(days) });
}

function cardsList() {
  const cards = waitingCards();
  if (!cards.length) return emptyState({ icon: ICON.inbox, title: t('empty.cardsTitle'), hint: t('empty.cardsHint') });
  const lanes = { nocards: [], card: [], incomplete: [] };
  cards.forEach((item) => lanes[cardLaneOf(item)].push(item));
  const counts = t(isPhoneBoard() ? 'admin.cardsCountsShort' : 'admin.cardsCounts', { a: num(lanes.nocards.length), b: num(lanes.card.length), c: num(lanes.incomplete.length) });
  const phone = isPhoneBoard();
  const active = phone ? (state.cardLane && state.cardLane !== 'all' ? state.cardLane : 'card') : (state.cardLane || 'all');

  // One account, one compact row: who it is, what is missing, and the one action that moves it.
  const item = (entry) => {
    const profile = entry.profiles || {};
    const trainee = entry.trainee_profiles || {};
    const lane = cardLaneOf(entry);
    const name = profile.full_name || profile.email || '';
    const phone = trainee.contact_phone || '';
    const search = [name, profile.email, phone, trainee.university_name, trainee.faculty_name].filter(Boolean).join(' ').toLowerCase();
    const cardDoc = lane === 'card' ? (entry.documents || []).find((row) => row.status === 'PENDING') : null;
    // How long it has waited leads the line, because the lane is ordered by it and the meta line
    // truncates on a phone: a date at the end of it was the first thing to disappear.
    const waited = cardDoc && cardDoc.created_at ? cardAge(cardDoc.created_at) : '';
    const meta = [waited, profileLine(trainee), phone].filter(Boolean).join(' · ') || t('admin.incomplete');
    const remind = () => {
      const link = waLink(phone, t('admin.waCardNudge'));
      // The reminder is a link out to WhatsApp on the admin's own phone: nothing is sent from
      // here, and an account with no number gets a plain note instead of a dead button.
      return link
        ? `<a class="sbtn wa" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${ICON.whatsapp}<span>${esc(t('admin.remindCard'))}</span></a>`
        : `<span class="quiet">${esc(t('admin.noPhone'))}</span>`;
    };
    let thumb = '';
    let acts = '';
    if (lane === 'card') {
      const doc = (entry.documents || []).find((row) => row.status === 'PENDING');
      // The picture is the point of this lane, so the row carries a real thumbnail. The signed
      // URL is never written to the DOM: it is fetched into a blob and cached per row for the
      // life of the page, and the tap opens that blob full screen.
      thumb = doc && doc.object_path
        ? `<button class="thumb-shot" type="button" data-card-thumb="${esc(entry.trainee_profile_id)}" data-doc-path="${esc(doc.object_path)}" aria-label="${esc(t('admin.cardThumb'))}">
            ${state.cardThumbs && state.cardThumbs[entry.trainee_profile_id]
              ? `<img src="${esc(state.cardThumbs[entry.trainee_profile_id])}" alt="${esc(t('admin.cardThumb'))}">`
              : `<span class="thumb-load">${esc(t('admin.cardThumb'))}</span>`}
          </button>`
        : `<span class="thumb">${esc(t('admin.cardNotUploaded'))}</span>`;
      const awaiting = ['PENDING_VERIFICATION', 'REJECTED'].includes(profile.account_status);
      if (doc && awaiting && can('APPROVE_REQUESTS')) {
        acts = `<button class="sbtn pri" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(entry.trainee_profile_id)}" data-decision="APPROVE">${esc(t('admin.docApprove'))}</button>
          <button class="sbtn" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(entry.trainee_profile_id)}" data-decision="REJECT">${esc(t('admin.docReject'))}</button>`;
      }
    } else if (lane === 'incomplete') {
      const missing = [];
      if (!trainee.university_name) missing.push(t('admin.missingUniversity'));
      if (!trainee.year_of_study) missing.push(t('admin.missingYear'));
      thumb = `<span class="thumb none">${esc(missing.join(' · '))}</span>`;
      acts = remind();
    } else {
      thumb = `<span class="thumb none">${esc(t('admin.cardNotUploaded'))}</span>`;
      acts = remind();
    }
    return `<article class="item" data-card-row="${esc(entry.trainee_profile_id)}" data-card-open="${esc(entry.trainee_profile_id)}" tabindex="0" role="link" data-search="${esc(search)}">
      <span class="av" aria-hidden="true">${esc((name.trim().charAt(0) || '·'))}</span>
      <div><div class="nm">${esc(name)}</div><div class="meta">${esc(meta)}</div></div>
      ${thumb}
      ${acts ? `<div class="rowacts">${acts}</div>` : ''}
    </article>`;
  };

  const laneMarkup = (key, title, hint) => `<section class="lane" data-lane="${key}">
      <div class="lhead"><span class="ltitle">${esc(title)}</span><span class="lcount">${num(lanes[key].length)}</span></div>
      ${lanes[key].map(item).join('') || `<p class="quiet">${esc(t('admin.laneEmpty'))}</p>`}
      ${hint ? `<p class="quiet">${esc(hint)}</p>` : ''}
    </section>`;

  const chip = (key, label, n) => `<button class="chip ${active === key ? 'is-active' : ''}" type="button" aria-pressed="${active === key ? 'true' : 'false'}" data-card-lane="${key}">${esc(label)} · ${num(n)}</button>`;
  return `<p class="lanes-counts">${esc(counts)}</p>
    <div class="lanes-bar">
      <label class="lanes-search"><input type="search" data-card-search value="${esc(state.cardSearch || '')}" placeholder="${esc(t('admin.cardSearch'))}" aria-label="${esc(t('admin.cardSearch'))}"></label>
      <div class="lanes-chips">
        ${phone ? '' : chip('all', t('admin.laneAll'), cards.length)}
        ${chip('card', t('admin.laneCard'), lanes.card.length)}
        ${chip('nocards', t('admin.laneNoCard'), lanes.nocards.length)}
        ${lanes.incomplete.length ? chip('incomplete', t('admin.laneIncomplete'), lanes.incomplete.length) : ''}
      </div>
    </div>
    <div class="lanes" data-lanes data-view="${esc(active)}">
      ${laneMarkup('card', t('admin.laneCard'))}
      ${laneMarkup('nocards', t('admin.laneNoCard'))}
      ${lanes.incomplete.length ? laneMarkup('incomplete', t('admin.laneIncomplete'), t('admin.laneIncompleteHint')) : ''}
      <p class="quiet lanes-none" data-card-none hidden>${esc(t('admin.cardSearchNone'))}</p>
    </div>`;
}

// One card thumbnail: a 60-second signed URL, fetched straight into a blob, so the link never
// lands in the DOM, in state or in a log. The blob is cached for the life of the page, and the
// same blob is what the full-screen view shows.
async function loadCardThumb(button, attempt = 0) {
  const id = button.dataset.cardThumb;
  const path = button.dataset.docPath;
  if (!id || !path) return;
  if (state.cardThumbs && state.cardThumbs[id]) return;
  try {
    if (demo) {
      // The demo thumbnail is a plain sample document, not the wordmark: a card-shaped picture is
      // what the reviewer is meant to read at a glance, and branding there reads as a bug.
      button.innerHTML = `<img src="/demo-university-card.svg" alt="${esc(t('admin.cardThumb'))}">`;
      return;
    }
    const { data, error } = await supabase.storage.from('trainee-verification').createSignedUrl(path, 60);
    if (error) throw error;
    const response = await fetch(data.signedUrl);
    if (!response.ok) throw new Error('image');
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    state.cardThumbs[id] = url;
    button.innerHTML = '';
    const img = document.createElement('img');
    img.alt = t('admin.cardThumb');
    img.src = url;
    button.appendChild(img);
    button.onclick = () => openCardShot(url);
  } catch (error) {
    // One quiet retry: a burst of storage reads fails now and then, and a row that keeps its
    // decision but loses its picture reads as a missing card.
    if (attempt < 1) {
      await new Promise((resolve) => setTimeout(resolve, 600));
      return loadCardThumb(button, attempt + 1);
    }
    console.error('card thumbnail failed', error);
    button.innerHTML = `<span class="thumb-load">${esc(t('admin.cardThumb'))}</span>`;
  }
}

// Tap the thumbnail and the card fills the screen, from the blob already in memory.
function openCardShot(url) {
  if (!url) return;
  const overlay = document.createElement('div');
  overlay.className = 'shot-overlay';
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  const img = document.createElement('img');
  img.src = url;
  img.alt = t('admin.cardThumb');
  overlay.appendChild(img);
  const close = () => { overlay.remove(); document.removeEventListener('keydown', onKey); };
  const onKey = (event) => { if (event.key === 'Escape') close(); };
  overlay.addEventListener('click', close);
  document.addEventListener('keydown', onKey);
  document.body.appendChild(overlay);
}

// Opening a file and coming back. The lane, the filter and the scroll position are kept, so a
// reviewer working down a lane lands back on the row they left instead of the top of the board.
function openCardFile(id) {
  if (!id) return;
  state.cardBoardScroll = window.scrollY;
  state.cardOpen = id;
  writeHash(routeHash(['admin', 'cards', id]));
  renderAdmin();
  // The attempt history is a second read, so the file paints immediately and fills in.
  if (state.fileHistoryFor !== id) {
    loadFileHistory(id).then(() => { if (state.cardOpen === id) renderAdmin(); });
  }
}

function closeCardFile() {
  const id = state.cardOpen;
  const scrollY = state.cardBoardScroll || 0;
  state.cardOpen = null;
  writeHash(routeHash(['admin', 'cards']));
  renderAdmin();
  requestAnimationFrame(() => {
    window.scrollTo({ top: scrollY });
    const row = document.querySelector(`[data-card-row="${id}"]`);
    if (row) row.focus({ preventScroll: true });
  });
}

// The card in the account file is the same card, bigger: the tap opens it full screen once the
// signed URL is in hand.
async function openFileCard(button) {
  const id = button.dataset.fileDoc;
  if (state.cardThumbs && state.cardThumbs[id]) { openCardShot(state.cardThumbs[id]); return; }
  if (demo) { openCardShot('/demo-university-card.svg'); return; }
  await loadCardThumb(button);
  if (state.cardThumbs && state.cardThumbs[id]) openCardShot(state.cardThumbs[id]);
}

// Search and lane filters work on the rendered rows, so the page never re-renders under the
// reviewer's fingers: typing keeps the caret, and a decision keeps the scroll position.
function bindCardBoard() {
  const input = document.querySelector('[data-card-search]');
  const board = document.querySelector('[data-lanes]');
  if (!board) return;
  const chips = [...document.querySelectorAll('[data-card-lane]')];
  const none = board.querySelector('[data-card-none]');
  const apply = () => {
    const query = (state.cardSearch || '').trim().toLowerCase();
    const phone = isPhoneBoard();
    const laneFilter = phone
      ? (state.cardLane && state.cardLane !== 'all' ? state.cardLane : 'card')
      : (state.cardLane || 'all');
    board.dataset.view = laneFilter;
    let shown = 0;
    board.querySelectorAll('.lane').forEach((lane) => {
      const key = lane.dataset.lane;
      let laneShown = 0;
      lane.querySelectorAll('.item').forEach((row) => {
        const match = !query || (row.dataset.search || '').includes(query);
        row.hidden = !match;
        if (match) laneShown += 1;
      });
      const visible = laneShown > 0 && (laneFilter === 'all' || laneFilter === key);
      lane.hidden = !visible;
      if (visible) shown += laneShown;
    });
    if (none) none.hidden = shown > 0;
    chips.forEach((chip) => {
      const on = chip.dataset.cardLane === laneFilter;
      chip.classList.toggle('is-active', on);
      chip.setAttribute('aria-pressed', String(on));
    });
  };
  // Decision-lane rows only, and only the ones on screen: one short-lived URL per row, fetched
  // into a blob and kept for the life of the page. Nothing wider, nothing cached across pages.
  const thumbs = [...document.querySelectorAll('[data-card-thumb]')];
  thumbs.forEach((button) => {
    const id = button.dataset.cardThumb;
    if (state.cardThumbs && state.cardThumbs[id]) {
      button.innerHTML = `<img src="${esc(state.cardThumbs[id])}" alt="${esc(t('admin.cardThumb'))}">`;
    }
  });
  // The whole row opens the account file, not just the thumbnail. A decision button and a
  // reminder link keep their own tap.
  board.querySelectorAll('[data-card-open]').forEach((row) => {
    const open = (event) => {
      if (event.target.closest('a, [data-review-doc]')) return;
      openCardFile(row.dataset.cardOpen);
    };
    row.addEventListener('click', open);
    row.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); openCardFile(row.dataset.cardOpen); }
    });
  });
  // Load a thumbnail when its row comes near the screen, three at a time. Firing one signed URL
  // and one fetch for every row at once is what left most of a long lane with empty boxes.
  const pending = thumbs.filter((button) => !(state.cardThumbs && state.cardThumbs[button.dataset.cardThumb]));
  const queue = [];
  let running = 0;
  const pump = () => {
    while (running < 3 && queue.length) {
      const button = queue.shift();
      running += 1;
      loadCardThumb(button).finally(() => { running -= 1; pump(); });
    }
  };
  const observer = typeof IntersectionObserver === 'function'
    ? new IntersectionObserver((entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        observer.unobserve(entry.target);
        queue.push(entry.target);
        pump();
      });
    }, { rootMargin: '200px' })
    : null;
  pending.forEach((button) => {
    if (observer) observer.observe(button);
    else queue.push(button);
  });
  if (!observer) pump();
  input?.addEventListener('input', () => { state.cardSearch = input.value; apply(); });
  chips.forEach((chip) => chip.addEventListener('click', () => {
    state.cardLane = chip.dataset.cardLane;
    apply();
  }));
  apply();
}

// A decision re-reads the list, which used to land the reviewer back at the top of it. The row
// they just decided keeps its place and takes focus; once that account is out of the waiting
// list, the first account still waiting takes the focus instead.
function holdCardPosition(id, scrollY) {
  const attempt = (n) => {
    const same = document.querySelector(`[data-card-row="${id}"]`);
    const row = same || document.querySelector('[data-card-row]');
    if (row) {
      if (same) window.scrollTo({ top: scrollY });
      else row.scrollIntoView({ block: 'center' });
      row.focus({ preventScroll: true });
      if (document.activeElement === row) return;
    }
    if (n < 8) setTimeout(() => attempt(n + 1), 120);
  };
  requestAnimationFrame(() => attempt(0));
}

// One word for where a trainee's card stands, for the request card and its approve gate.
function cardState(item) {
  if ((item.profiles || {}).account_status === 'VERIFIED') return 'ok';
  const docs = item.documents || [];
  if (docs.some((doc) => doc.status === 'PENDING')) return 'pending';
  if (docs.some((doc) => doc.status === 'REJECTED')) return 'rejected';
  return docs.length ? 'pending' : 'none';
}
// A specialty is approved only for a verified trainee. One switch, so the rule is easy to find.
const REQUIRE_VERIFIED_FOR_SPECIALTY = true;

// The access table keeps one row per specialty a trainee asked for, so every admin screen
// groups those rows by the person. Nothing is collapsed: a specialty asked for twice keeps
// both rows and both sets of controls, so no decision is hidden behind another one.
function groupTrainees(rows) {
  const byId = new Map();
  (rows || []).forEach((row) => {
    const id = row.trainee_profile_id;
    if (!id) return;
    if (!byId.has(id)) byId.set(id, { id, profile: null, trainee: null, documents: [], access: [] });
    const entry = byId.get(id);
    entry.access.push(row);
    if (!entry.profile && row.profiles) entry.profile = row.profiles;
    if (!entry.trainee && row.trainee_profiles) entry.trainee = row.trainee_profiles;
    if (!entry.documents.length && (row.documents || []).length) entry.documents = row.documents;
  });
  return [...byId.values()].map((entry) => {
    const pending = entry.access.filter((row) => row.status === 'REQUESTED');
    const approved = entry.access.filter((row) => row.status === 'APPROVED');
    return {
      ...entry,
      pending,
      approved,
      lastDecided: approved.reduce((latest, row) => (!latest || String(row.decided_at || '') > String(latest) ? row.decided_at : latest), null)
    };
  });
}

const traineeById = (id) => (state.trainees || []).find((entry) => entry.id === id) || null;

// Oldest request first, so the queue stays a queue of people rather than of specialties.
const pendingSince = (entry) => entry.pending.reduce((earliest, row) => (!earliest || String(row.requested_at || '') < earliest ? row.requested_at : earliest), null) || '';

// One card per trainee waiting on a decision. A trainee with one pending specialty keeps the
// one-tap approve and reject they had; a trainee with several opens into their profile, where
// each specialty is decided on its own.
function traineeRequestCard(trainee) {
  const profile = trainee.profile || {};
  const details = trainee.trainee || {};
  const name = profile.full_name || profile.email || '';
  const cardNow = cardState({ profiles: profile, documents: trainee.documents });
  const cardOk = cardNow === 'ok';
  const single = trainee.pending.length === 1 ? trainee.pending[0] : null;
  const published = single ? (!state.publishable || state.publishable.has(single.specialty_id)) : true;
  const canApprove = Boolean(single) && published && (cardOk || !REQUIRE_VERIFIED_FOR_SPECIALTY);
  const repeat = trainee.pending.some((row) => row.request_note === 'REPEAT_REQUEST');
  const phone = details.contact_phone;
  // The decisions belong to the APPROVE_REQUESTS permission. Without it the card still opens
  // the profile, and the database refuses the decision either way: the button is not offered
  // because a button that always fails is worse than no button.
  const openProfile = `<div class="req-actions"><button class="btn btn-primary btn-sm" type="button" data-open-trainee="${esc(trainee.id)}">${esc(t('admin.openProfile'))}</button></div>`;
  const actions = !single
    ? openProfile
    : !can('APPROVE_REQUESTS')
      ? openProfile
      : `<div class="req-actions">
      ${canApprove
        ? `<button class="btn btn-primary btn-sm" type="button" data-decide="${esc(single.id)}" data-decision="APPROVE">${esc(t('admin.approve'))}</button>`
        : `<button class="btn btn-blocked btn-sm" type="button" disabled aria-disabled="true">${esc(t('admin.approve'))}</button>`}
      <button class="btn btn-ghost btn-sm btn-danger" type="button" data-decide="${esc(single.id)}" data-decision="REJECT">${esc(t('admin.reject'))}</button>
    </div>
    <button class="link-quiet" type="button" data-open-trainee="${esc(trainee.id)}" style="margin-top:10px">${esc(t('admin.openProfile'))}</button>`;
  return `<article class="card req-card">
    <div class="req-head">
      <b>${esc(name)}</b>
      <span class="chip chip--wait">${esc(countPhrase('requests', trainee.pending.length))}</span>
    </div>
    <p class="sub">${esc(profileLine(details) || t('admin.incomplete'))}</p>
    <div class="req-meta" style="margin-top:8px">
      ${trainee.pending.map((row) => `<span class="chip chip--wait">${esc(specialtyName(row.specialties || {}))}</span>`).join('')}
      ${repeat ? `<span class="chip chip--red">${esc(t('admin.reRequest'))}</span>` : ''}
    </div>
    <p class="sub" dir="ltr" style="text-align:start;margin-top:8px">${esc(profile.email || '')}${phone ? ' · ' + esc(phone) : ''}</p>
    <div class="req-meta" style="margin-top:8px">
      <span class="sub">${esc(t('admin.cardStatus'))}</span>
      <span class="chip chip--${cardOk ? 'ok' : cardNow === 'rejected' ? 'red' : 'soft'}">${esc(t(cardOk ? 'admin.cardOk' : cardNow === 'pending' ? 'admin.cardPending' : cardNow === 'rejected' ? 'admin.cardRejected' : 'admin.cardNone'))}</span>
      ${cardOk ? '' : `<button class="link-quiet" type="button" data-goto-cards>${esc(t('admin.cardGo'))}</button>`}
    </div>
    ${actions}
    ${single && !published ? `<p class="hint hint--warn">${esc(t('admin.noTemplate'))}</p>` : single && !canApprove ? `<p class="hint hint--warn">${esc(t('admin.approveNeedsCard'))}</p>` : ''}
    ${phone
      ? `<a class="link-quiet" href="${esc(waLink(phone, waText('NUDGE', { name, specialty: specialtyName(trainee.pending[0].specialties || {}) })))}" target="_blank" rel="noopener noreferrer" style="display:block;margin-top:8px">${esc(t('admin.waNudge'))}</a>`
      : `<p class="hint">${esc(t('admin.waNoPhone'))}</p>`}
  </article>`;
}

// One row per approved trainee, with every specialty they hold. The controls live in the
// profile they open into.
function traineeRow(trainee) {
  const profile = trainee.profile || {};
  const name = profile.full_name || profile.email || '';
  const chips = trainee.approved.map((row) => `<span class="chip chip--ok">${esc(specialtyName(row.specialties || {}))}</span>`).join('');
  return `<div class="list-row list-row--trainee">
    <div class="mark">${esc(initial(name))}</div>
    <div class="body">
      <b>${esc(name)}</b>
      <span>${esc(countPhrase('specialties', trainee.approved.length))}${trainee.lastDecided ? ' · ' + esc(t('admin.decidedWhen', { when: relativeTime(trainee.lastDecided) })) : ''}</span>
    </div>
    <button class="link-quiet" type="button" data-open-trainee="${esc(trainee.id)}">${esc(t('admin.openProfile'))}</button>
    <div class="req-meta" style="flex:1 0 100%">${chips}</div>
  </div>`;
}

const ACCESS_ORDER = { REQUESTED: 0, APPROVED: 1, REJECTED: 2, REVOKED: 3 };

function specialtyGroupsOf(trainee) {
  const map = new Map();
  trainee.access.forEach((row) => {
    const key = row.specialty_id || row.id;
    if (!map.has(key)) map.set(key, { specialty: row.specialties || {}, rows: [] });
    map.get(key).rows.push(row);
  });
  return [...map.values()].sort((a, b) => {
    const rank = (group) => Math.min(...group.rows.map((row) => ACCESS_ORDER[row.status] ?? 9));
    return rank(a) - rank(b) || specialtyName(a.specialty).localeCompare(specialtyName(b.specialty));
  });
}

function accessChip(row) {
  if (row.status === 'REQUESTED') return `<span class="chip chip--wait">${esc(t('admin.stateRequested'))}</span>`;
  if (row.status === 'APPROVED') return `<span class="chip chip--ok">${esc(t(row.enrollment_id ? 'admin.stateOpen' : 'admin.stateApproved'))}</span>`;
  if (row.status === 'REVOKED') return `<span class="chip chip--soft">${esc(t('admin.stateRevoked'))}</span>`;
  return `<span class="chip chip--red">${esc(t('admin.stateRejected'))}</span>`;
}

function specialtyGroupCard(group, trainee) {
  return `<article class="card req-card">
    <div class="req-head"><b>${esc(specialtyName(group.specialty))}</b></div>
    ${group.rows.map((row) => accessRow(row, trainee, group.specialty)).join('')}
  </article>`;
}

// Every control the admin had per request, kept per specialty: approve, reject, revoke, the
// WhatsApp message, and the reason a decision carried.
function accessRow(row, trainee, specialty) {
  const profile = trainee.profile || {};
  const details = trainee.trainee || {};
  const name = profile.full_name || profile.email || '';
  const cardOk = cardState({ profiles: profile, documents: trainee.documents }) === 'ok';
  const published = !state.publishable || state.publishable.has(row.specialty_id);
  const canApprove = published && (cardOk || !REQUIRE_VERIFIED_FOR_SPECIALTY);
  const when = [
    row.requested_at ? t('admin.requestedWhen', { when: relativeTime(row.requested_at) }) : '',
    row.decided_at ? t('admin.decidedWhen', { when: relativeTime(row.decided_at) }) : ''
  ].filter(Boolean).join(' · ');
  const phone = details.contact_phone;
  const wa = phone
    ? (row.status === 'REQUESTED' ? waLink(phone, waText('NUDGE', { name, specialty: specialtyName(specialty) }))
      : row.status === 'APPROVED' ? waLink(phone, waText('APPROVE', { name, specialty: specialtyName(specialty) }))
        : '')
    : '';
  return `<div class="access-row">
    <div class="access-meta">
      ${accessChip(row)}
      <span class="access-note">${esc(when)}</span>
    </div>
    ${row.decision_note ? `<p class="access-note">${esc(t('admin.reasonLine', { note: row.decision_note }))}</p>` : ''}
    ${row.status === 'REQUESTED' ? (can('APPROVE_REQUESTS') ? `<div class="req-actions">
      ${canApprove
        ? `<button class="btn btn-primary btn-sm" type="button" data-decide="${esc(row.id)}" data-decision="APPROVE">${esc(t('admin.approve'))}</button>`
        : `<button class="btn btn-blocked btn-sm" type="button" disabled aria-disabled="true">${esc(t('admin.approve'))}</button>`}
      <button class="btn btn-ghost btn-sm btn-danger" type="button" data-decide="${esc(row.id)}" data-decision="REJECT">${esc(t('admin.reject'))}</button>
    </div>` : '') : ''}
    ${row.status === 'APPROVED' ? (can('APPROVE_REQUESTS') ? `<div class="req-actions"><button class="btn btn-ghost btn-sm btn-danger" type="button" data-revoke="${esc(row.id)}">${esc(t('admin.revoke'))}</button></div>` : '') : ''}
    ${row.status === 'REQUESTED' && !published ? `<p class="hint hint--warn">${esc(t('admin.noTemplate'))}</p>` : row.status === 'REQUESTED' && !canApprove ? `<p class="hint hint--warn">${esc(t('admin.approveNeedsCard'))}</p>` : ''}
    ${wa ? `<a class="link-quiet" href="${esc(wa)}" target="_blank" rel="noopener noreferrer" style="display:inline-block;margin-top:8px">${esc(t('admin.waNudge'))}</a>` : ''}
  </div>`;
}

// A verification document is its own decision, and it is the one that turns an account
// from PENDING_VERIFICATION into VERIFIED. It used to be visible on the card and
// undecidable anywhere, so a trainee could hold an open logbook and a card that said
// قيد المراجعة forever.
function documentRow(doc, trainee) {
  const awaiting = ['PENDING_VERIFICATION', 'REJECTED'].includes((trainee.profile || {}).account_status);
  const chip = `<span class="chip chip--${doc.status === 'APPROVED' ? 'ok' : doc.status === 'REJECTED' ? 'red' : 'soft'}">${esc(t(`docStatus.${doc.status}`) || t('docStatus.default'))}</span>`;
  const view = doc.object_path ? `<button class="link-quiet" type="button" data-view-doc="${esc(doc.object_path)}">${esc(t('admin.viewImage'))}</button>` : '';
  const decide = doc.status === 'PENDING' && awaiting && can('APPROVE_REQUESTS')
    ? `<button class="btn btn-ghost btn-sm" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(trainee.id)}" data-decision="APPROVE">${esc(t('admin.docApprove'))}</button><button class="btn btn-ghost btn-sm btn-danger" type="button" data-review-doc="${esc(doc.id)}" data-trainee="${esc(trainee.id)}" data-decision="REJECT">${esc(t('admin.docReject'))}</button>`
    : '';
  return `<li class="doc-row"><span class="doc-name">${esc(t(`doc.${doc.document_type}`) || t('doc.default'))}</span><span class="doc-actions">${chip}${view}</span>${decide ? `<span class="doc-buttons">${decide}</span>` : ''}</li>`;
}

async function reviewDocument(documentId, traineeProfileId, decision, button) {
  let reason = null;
  if (decision === 'REJECT') {
    const answer = window.prompt(t('admin.docRejectPrompt'));
    if (answer === null) return;
    reason = answer.trim();
    if (!reason) { notice(t('admin.docRejectReason'), 'error'); return; }
  }
  button.disabled = true;
  // Where the reviewer was standing, so the list does not jump to the top under them.
  const scrollY = window.scrollY;
  try {
    if (demo) { notice(decision === 'APPROVE' ? t('admin.docApproved') : t('admin.docRejected'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_review_trainee_verification', {
      p_trainee_profile_id: traineeProfileId,
      p_document_id: documentId,
      p_decision: decision,
      p_reason: reason
    });
    if (error) throw error;
    notice(decision === 'APPROVE' ? t('admin.docApproved') : t('admin.docRejected'), 'ok');
    await loadAdminData();
    await refreshAdminView();
    holdCardPosition(traineeProfileId, scrollY);
  } catch (error) {
    // The user sees Arabic, but a failure nobody can read is a failure nobody can fix:
    // the admin document review shipped with a missing id and the generic copy hid it.
    console.error('document review failed', error);
    notice(friendlyError(error, 'admin.docFailed'), 'error');
    await refreshAdminView();
  } finally {
    button.disabled = false;
  }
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
  // A tap that takes a second with no change reads as a dead button, so the tapped
  // button says what it is doing while the RPC is in flight.
  const idleLabel = button.innerHTML;
  button.textContent = t('common.busy');
  try {
    if (demo) { notice(decision === 'APPROVE' ? t('admin.approved') : t('admin.rejected'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_decide_specialty_access', {
      p_access_id: accessId, p_decision: decision, p_note: note, p_request_id: crypto.randomUUID()
    });
    if (error) throw error;
    notice(decision === 'APPROVE' ? t('admin.approved') : t('admin.rejected'), 'ok');
    const row = state.queue.find((entry) => entry.id === accessId);
    const phone = row?.trainee_profiles?.contact_phone;
    const href = phone
      ? waLink(phone, waText(decision, {
        name: row?.profiles?.full_name || row?.profiles?.email,
        specialty: specialtyName(row?.specialties || {}),
        note
      }))
      : '';
    await loadAdminData();
    state.waFollowUp = href ? { href } : null;
    await refreshAdminView();
  } catch (error) {
    notice(friendlyError(error, 'admin.decideError'), 'error');
    await refreshAdminView();
  } finally {
    button.disabled = false;
    button.innerHTML = idleLabel;
  }
}

async function revoke(accessId, button) {
  if (!window.confirm(t('admin.revokeConfirm'))) return;
  button.disabled = true;
  const idleLabel = button.innerHTML;
  button.textContent = t('common.busy');
  try {
    if (demo) { notice(t('admin.revoked'), 'ok'); return; }
    const { error } = await supabase.rpc('admin_revoke_specialty_access', { p_access_id: accessId, p_reason: null });
    if (error) throw error;
    notice(t('admin.revoked'), 'ok');
    await loadAdminData();
    await refreshAdminView();
  } catch (error) {
    notice(friendlyError(error, 'admin.revokeError'), 'error');
    await refreshAdminView();
  } finally {
    button.disabled = false;
    button.innerHTML = idleLabel;
  }
}

/* ------------------------------------------------------------------ boot */

async function goToSection(section) {
  notice(null);
  if (section === 'account') { writeHash(routeHash(['account'])); state.route = 'account'; return renderAccount(); }
  if (state.isAdmin) {
    writeHash(routeHash(['admin']));
    state.route = 'admin';
    return renderAdmin();
  }
  if (section === 'admin') return goToSection('home');
  if (section === 'logbooks') { writeHash(routeHash(['logbooks'])); await loadTraineeData(); state.hubInstance = null; state.route = 'logbooks'; return renderLogbooks(); }
  if (section === 'portfolio') { writeHash(routeHash(['portfolio'])); await loadTraineeData(); state.route = 'portfolio'; return renderPortfolio(); }
  if (section === 'specialties') { writeHash(routeHash(['specialties'])); await loadTraineeData(); state.hubInstance = null; state.route = 'specialties'; return renderSpecialties(); }
  if (state.route !== 'home') await loadTraineeData();
  writeHash(routeHash(['home']));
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


/* ---------------------------------------------------------------- doctors
   One screen that owns the public doctors page: the list of every mentor record, and a form
   that adds one or corrects one. It is deliberately not a tab - the admin tabs are about
   trainees, and a fifth tab would have pushed the four that exist onto a second row on a
   phone. Everything a doctor's card shows comes from this form, and nothing is pre-filled
   with a guess: an empty field stays empty on the page. */

async function openMentors() {
  state.route = 'mentors';
  state.mentorDraft = null;
  window.scrollTo({ top: 0 });
  await renderMentors();
}

// One doctor's places, in the same code form the form posts back. The reference list itself is
// the one the applicant already picks from (loadTrainingPlaces / state.places).
async function loadMentorPlaces(mentorId) {
  if (!mentorId) return [];
  if (demo) return ['DK:MANS', 'CAI'];
  const { data, error } = await supabase.rpc('admin_mentor_places', { p_mentor_profile_id: mentorId });
  if (error) return [];
  return (data && data.places) || [];
}

// The multi-select: one optgroup per governorate, the first option being the whole governorate,
// then its cities. Selecting a governorate and one of its cities is allowed and harmless - the
// coverage rule treats the governorate as covering every city in it.
function placesSelect(draft) {
  const rows = state.places || [];
  const chosen = new Set(draft.places || []);
  const groups = new Map();
  for (const row of rows) {
    if (!groups.has(row.governorate_code)) groups.set(row.governorate_code, []);
    groups.get(row.governorate_code).push(row);
  }
  const body = [...groups.entries()].map(([code, list]) => {
    const name = list[0].governorate_ar || code;
    const options = list.map((row) => {
      const value = row.city_code ? `${row.governorate_code}:${row.city_code}` : row.governorate_code;
      // The place names stay as they are in both languages - they are proper nouns and the list
      // only carries the Arabic - so only the "whole governorate" marker is translated.
      const label = row.city_code ? placeLabel(value) : (state.lang === 'ar' ? `كل ${name}` : `${name} (all)`);
      return `<option value="${esc(value)}" ${chosen.has(value) ? 'selected' : ''}>${esc(label)}</option>`;
    }).join('');
    return `<optgroup label="${esc(name)}">${options}</optgroup>`;
  }).join('');
  return `<select id="mentor-places" name="places" multiple size="10" style="width:100%">${body}</select>`;
}

async function loadMentors() {
  if (demo) {
    if (params.get('empty')) { state.adminMentors = []; return; }
    if (!(state.specialties || []).some((item) => item.id === 'demo-ortho')) {
      state.specialties = (state.specialties || []).concat([
        { id: 'demo-ortho', name_ar: 'جراحة العظام', name_en: 'Orthopedics' },
        { id: 'demo-oph', name_ar: 'طب العيون', name_en: 'Ophthalmology' }
      ]);
    }
    state.adminMentors = [
      { profile_id: 'demo-m1', display_name: 'Dr Ibrahim Mandour', display_name_ar: 'د. إبراهيم مندور', professional_title: null, institution: null, institution_ar: null, specialty_id: 'demo-ortho', specialty_name_ar: 'جراحة العظام', specialty_name_en: 'Orthopedics', bio: null, photo_path: null, availability_note: null, profile_status: 'APPROVED', is_public: true },
      { profile_id: 'demo-m2', display_name: 'Dr Abdel Moneim El-Hosy', display_name_ar: 'د. عبد المنعم الحصي', professional_title: null, institution: 'Royal Eye Center', institution_ar: 'المركز الملكي', specialty_id: 'demo-oph', specialty_name_ar: 'طب العيون', specialty_name_en: 'Ophthalmology', bio: null, photo_path: null, availability_note: null, profile_status: 'APPROVED', is_public: true }
    ];
    return;
  }
  const { data, error } = await supabase.rpc('admin_list_mentors');
  if (error) {
    state.adminMentors = null;
    notice(friendlyError(error, 'admin.loadFailed'), 'error');
    return;
  }
  state.adminMentors = data || [];
}

function mentorName(row) {
  return state.lang === 'ar' ? (row.display_name_ar || row.display_name || '') : (row.display_name || row.display_name_ar || '');
}

function mentorCard(row) {
  const name = mentorName(row);
  const other = state.lang === 'ar' ? row.display_name : row.display_name_ar;
  const institution = state.lang === 'ar' ? (row.institution_ar || row.institution) : (row.institution || row.institution_ar);
  const specialty = state.lang === 'ar' ? (row.specialty_name_ar || row.specialty_name_en) : (row.specialty_name_en || row.specialty_name_ar);
  const chip = row.is_public && row.profile_status === 'APPROVED'
    ? `<span class="chip chip--ok">${esc(t('admin.mentorPublicChip'))}</span>`
    : `<span class="chip chip--soft">${esc(t('admin.mentorHiddenChip'))}</span>`;
  const line = [other && other !== name ? other : '', specialty].filter(Boolean).join(' · ');
  return `<section class="card" style="margin-top:12px">
      <div class="profile-head">
        <div class="mark">${esc(initial(name))}</div>
        <div class="body"><b>${esc(name)}</b><span>${esc(line)}</span></div>
      </div>
      ${institution ? `<p class="sub" style="margin-top:10px">${esc(institution)}</p>` : ''}
      <div class="req-meta" style="margin-top:10px">${chip}</div>
      <div class="actions" style="margin-top:12px">
        <button class="btn btn-ghost btn-block" type="button" data-edit-mentor="${esc(row.profile_id)}">${esc(t('admin.mentorEdit'))}</button>
      </div>
    </section>`;
}

function mentorForm(draft) {
  const isNew = !draft.profile_id;
  const options = [`<option value="">${esc(t('admin.mentorNoSpecialty'))}</option>`]
    .concat((state.specialties || []).map((item) => `<option value="${esc(item.id)}" ${draft.specialty_id === item.id ? 'selected' : ''}>${esc(specialtyName(item))}</option>`))
    .join('');
  return `<section class="card card--lead" style="margin-top:14px;max-width:720px">
      <h2>${esc(isNew ? t('admin.mentorAdd') : t('admin.mentorEdit'))}</h2>
      <form class="form" id="mentor-form" style="margin-top:12px" novalidate>
        <div class="field"><label for="mentor-name">${esc(t('admin.mentorName'))}</label>
          <input id="mentor-name" name="display_name" dir="ltr" autocomplete="off" value="${esc(draft.display_name || '')}" required></div>
        <div class="field"><label for="mentor-name-ar">${esc(t('admin.mentorNameAr'))}</label>
          <input id="mentor-name-ar" name="display_name_ar" autocomplete="off" value="${esc(draft.display_name_ar || '')}"></div>
        <div class="field"><label for="mentor-title">${esc(t('admin.mentorTitleField'))}</label>
          <input id="mentor-title" name="professional_title" autocomplete="off" value="${esc(draft.professional_title || '')}"></div>
        <div class="field"><label for="mentor-institution">${esc(t('admin.mentorInstitution'))}</label>
          <input id="mentor-institution" name="institution" dir="ltr" autocomplete="off" value="${esc(draft.institution || '')}"></div>
        <div class="field"><label for="mentor-institution-ar">${esc(t('admin.mentorInstitutionAr'))}</label>
          <input id="mentor-institution-ar" name="institution_ar" autocomplete="off" value="${esc(draft.institution_ar || '')}"></div>
        <div class="field"><label for="mentor-specialty">${esc(t('admin.mentorSpecialty'))}</label>
          <select id="mentor-specialty" name="specialty_id">${options}</select></div>
        <div class="field"><label for="mentor-bio">${esc(t('admin.mentorBio'))}</label>
          <textarea id="mentor-bio" name="bio" rows="3">${esc(draft.bio || '')}</textarea></div>
        <div class="field"><label for="mentor-availability">${esc(t('admin.mentorAvailability'))}</label>
          <input id="mentor-availability" name="availability_note" autocomplete="off" value="${esc(draft.availability_note || '')}">
          <span class="hint">${esc(t('admin.mentorAvailabilityHint'))}</span></div>
        <div class="field"><label for="mentor-places">${esc(t('admin.mentorPlaces'))}</label>
          ${placesSelect(draft)}
          <span class="hint">${esc(t('admin.mentorPlacesHint'))}</span></div>
        <div class="field"><label for="mentor-photo">${esc(t('admin.mentorPhoto'))}</label>
          <input id="mentor-photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp">
          <span class="hint">${esc(t('admin.mentorPhotoHint'))}</span></div>
        <label class="check"><input type="checkbox" name="is_public" ${draft.is_public ? 'checked' : ''}> ${esc(t('admin.mentorPublicToggle'))}</label>
        <div class="actions" style="margin-top:6px">
          <button class="btn btn-primary btn-block" type="submit">${esc(t('admin.mentorSave'))}</button>
          <button class="btn btn-ghost btn-block" type="button" data-cancel-mentor>${esc(t('admin.mentorCancel'))}</button>
        </div>
      </form>
    </section>`;
}

async function renderMentors() {
  state.route = 'mentors';
  if (!state.adminMentors) await loadMentors();
  if (!state.places) await loadTrainingPlaces();
  const mentors = state.adminMentors || [];
  shell(`
    <p class="eyebrow">${esc(t('admin.eyebrow'))}</p>
    <button class="link-quiet" type="button" data-back-admin>${esc(t('admin.mentorsBack'))}</button>
    <h1 class="page" style="margin-top:8px">${esc(t('admin.mentorsTitle'))}</h1>
    <p class="lede">${esc(t('admin.mentorsLede'))}</p>
    ${state.mentorDraft
      ? mentorForm(state.mentorDraft)
      : `<div style="margin-top:14px"><button class="btn btn-primary btn-block" type="button" data-new-mentor>${esc(t('admin.mentorAdd'))}</button></div>
        ${mentors.length
          ? mentors.map(mentorCard).join('')
          : emptyState({ icon: ICON.account, title: t('admin.mentorsEmpty'), hint: t('admin.mentorsEmptyHint') })}`}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });
  bindCommon();
  bindMentorEvents();
}

function bindMentorEvents() {
  document.querySelectorAll('[data-back-admin]').forEach((button) => {
    button.addEventListener('click', () => { state.mentorDraft = null; state.route = 'admin'; renderAdmin(); });
  });
  document.querySelectorAll('[data-new-mentor]').forEach((button) => {
    button.addEventListener('click', () => { state.mentorDraft = { is_public: true }; renderMentors(); });
  });
  document.querySelectorAll('[data-edit-mentor]').forEach((button) => {
    button.addEventListener('click', () => {
      const row = (state.adminMentors || []).find((item) => item.profile_id === button.dataset.editMentor);
      if (!row) return;
      state.mentorDraft = { ...row, places: [] };
      window.scrollTo({ top: 0 });
      renderMentors();
      loadMentorPlaces(row.profile_id).then((places) => {
        if (!state.mentorDraft || state.mentorDraft.profile_id !== row.profile_id) return;
        state.mentorDraft = { ...state.mentorDraft, places };
        renderMentors();
      });
    });
  });
  document.querySelectorAll('[data-cancel-mentor]').forEach((button) => {
    button.addEventListener('click', () => { state.mentorDraft = null; renderMentors(); });
  });
  document.querySelector('#mentor-form')?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveMentor(event.currentTarget);
  });
}

// The record is saved first, so a new doctor exists before the photo has somewhere to go;
// the photo is then uploaded under that doctor's id and written back onto the record. A
// failed upload keeps the record and says so, instead of losing both.
async function saveMentor(form) {
  const data = new FormData(form);
  const draft = state.mentorDraft || {};
  const payload = {
    p_profile_id: draft.profile_id || null,
    p_display_name: String(data.get('display_name') || '').trim(),
    p_display_name_ar: String(data.get('display_name_ar') || '').trim(),
    p_professional_title: String(data.get('professional_title') || '').trim(),
    p_institution: String(data.get('institution') || '').trim(),
    p_institution_ar: String(data.get('institution_ar') || '').trim(),
    p_specialty_id: String(data.get('specialty_id') || '').trim() || null,
    p_bio: String(data.get('bio') || '').trim(),
    p_availability_note: String(data.get('availability_note') || '').trim(),
    p_photo_path: draft.photo_path || null,
    p_is_public: data.get('is_public') === 'on'
  };
  if (!payload.p_display_name) { notice(t('admin.mentorNameRequired'), 'error'); return; }
  const file = form.querySelector('input[name="photo"]')?.files?.[0] || null;
  if (file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) { notice(t('admin.mentorPhotoType'), 'error'); return; }
    if (file.size > 4 * 1024 * 1024) { notice(t('admin.mentorPhotoSize'), 'error'); return; }
  }
  const submit = form.querySelector('button[type="submit"]');
  const idle = submit ? submit.textContent : '';
  if (submit) { submit.disabled = true; submit.textContent = t('common.busy'); }
  try {
    if (demo) {
      notice(t('admin.mentorSaved'), 'ok');
      state.mentorDraft = null;
      state.adminMentors = null;
      await renderMentors();
      return;
    }
    const { data: savedId, error } = await supabase.rpc('admin_upsert_mentor', payload);
    if (error) throw error;
    const mentorId = savedId || payload.p_profile_id;
    if (file && mentorId) {
      const extension = (String(file.name).split('.').pop() || 'jpg').toLowerCase().replace(/[^a-z0-9]/g, '') || 'jpg';
      const path = `${mentorId}/photo-${Date.now()}.${extension}`;
      const upload = await supabase.storage.from('mentor-photos').upload(path, file, { contentType: file.type, upsert: true });
      if (upload.error) {
        notice(t('admin.mentorPhotoFailed'), 'error');
      } else {
        const withPhoto = await supabase.rpc('admin_upsert_mentor', { ...payload, p_profile_id: mentorId, p_photo_path: path });
        if (withPhoto.error) notice(t('admin.mentorPhotoFailed'), 'error');
      }
    }
    const picked = [...(form.querySelector('#mentor-places')?.selectedOptions || [])].map((option) => option.value);
    const places = await supabase.rpc('admin_set_mentor_places', { p_mentor_profile_id: mentorId, p_places: picked });
    // Until the places migration is applied the function does not exist. Saving the doctor must
    // still work: the places are the new part, not a precondition for the rest of the form.
    if (places.error && !/could not find the function|does not exist|PGRST202/i.test(String(places.error.message || places.error.code || ''))) {
      notice(friendlyError(places.error, 'admin.mentorPlacesFailed'), 'error');
      return;
    }
    notice(t('admin.mentorSaved'), 'ok');
    state.mentorDraft = null;
    state.adminMentors = null;
    state.coverage = undefined; // the line above the queue depends on where doctors now are
    await renderMentors();
  } catch (error) {
    notice(friendlyError(error, 'admin.mentorSaveFailed'), 'error');
  } finally {
    if (submit && document.body.contains(submit)) { submit.disabled = false; submit.textContent = idle; }
  }
}

/* --------------------------------------------------------- administrators
   Who administers the platform, and exactly what each of them may do. Managing administrators is
   the owner's alone; every function behind this page raises 42501 for anybody else, so the page
   being owner-only is not the lock. The four permissions are the whole vocabulary: there is no
   "full admin" switch that quietly means more than the list says. */

const PERMISSIONS = ['APPROVE_REQUESTS', 'MANAGE_DOCTORS', 'MANAGE_ENROLLMENTS', 'VIEW_REPORTS'];
const permissionLabel = (key) => t(`perm.${key}`);
const permissionHint = (key) => t(`perm.${key}.hint`);
const can = (permission) => (state.adminPermissions?.permissions || []).includes(permission);
const canAny = (permissions) => permissions.some(can);
const isOwner = () => Boolean(state.adminPermissions?.is_owner);

// The codes the administration functions raise, so the page says what happened in Arabic
// instead of printing a Postgres sentence at him.
const ADMIN_ERROR_KEYS = {
  MR001: 'admin.adminsNoAccount',
  MR002: 'admin.adminsUnconfirmed',
  MR003: 'admin.adminsNoProfile',
  MR004: 'admin.adminsAlready',
  MR005: 'admin.adminsNotAdmin',
  42501: 'admin.adminsNoPermission'
};
function adminError(error) {
  return t(ADMIN_ERROR_KEYS[String((error && error.code) || '')] || 'admin.adminsFailed');
}

async function loadAdminPermissions() {
  if (demo) return;
  const { data } = await supabase.rpc('my_admin_permissions');
  if (data) state.adminPermissions = data;
}

async function openAdmins() {
  state.route = 'admins';
  state.adminRemove = null;
  window.scrollTo({ top: 0 });
  await renderAdmins();
}

async function loadAdmins() {
  if (demo) {
    const hoursAgo = (hours) => new Date(Date.now() - hours * 3600e3).toISOString();
    state.admins = [
      { user_id: 'demo', email: 'mustafaelwazan@std.mans.edu.eg', full_name: 'مصطفى الوزان', role: 'SUPER_ADMIN', is_owner: true, permissions: PERMISSIONS.slice(), granted_at: hoursAgo(200), granted_by: null },
      { user_id: 'demo-admin-2', email: 'adham@example.com', full_name: 'أدهم الجمال', role: 'ADMIN', is_owner: false, permissions: ['APPROVE_REQUESTS', 'MANAGE_DOCTORS'], granted_at: hoursAgo(48), granted_by: 'مصطفى الوزان' },
      { user_id: 'demo-admin-3', email: 'reports@example.com', full_name: 'منال حسن', role: 'ADMIN', is_owner: false, permissions: ['VIEW_REPORTS'], granted_at: hoursAgo(30), granted_by: 'مصطفى الوزان' }
    ];
    // ?remove=1 opens the removal panel, so the typed confirmation can be looked at in a
    // screenshot without a database behind it.
    if (params.get('remove')) state.adminRemove = 'demo-admin-2';
    state.adminActivity = [
      { action: 'ADMIN_PERMISSIONS_CHANGED', at: hoursAgo(3), actor: 'مصطفى الوزان', target: 'منال حسن', permissions: ['VIEW_REPORTS'], reason: null },
      { action: 'ADMIN_GRANTED', at: hoursAgo(30), actor: 'مصطفى الوزان', target: 'منال حسن', permissions: ['VIEW_REPORTS'], reason: null },
      { action: 'ADMIN_PERMISSIONS_CHANGED', at: hoursAgo(40), actor: 'مصطفى الوزان', target: 'أدهم الجمال', permissions: ['APPROVE_REQUESTS', 'MANAGE_DOCTORS'], reason: null },
      { action: 'ADMIN_GRANTED', at: hoursAgo(48), actor: 'مصطفى الوزان', target: 'أدهم الجمال', permissions: ['APPROVE_REQUESTS', 'MANAGE_DOCTORS'], reason: null }
    ];
    return;
  }
  const { data, error } = await supabase.rpc('admin_list_admins');
  if (error) {
    state.admins = [];
    notice(adminError(error), 'error');
    return;
  }
  state.admins = (data && data.admins) || [];
  state.adminActivity = (data && data.activity) || [];
}

function permissionSwitch(key, checked) {
  return `<label class="check perm-row">
      <input type="checkbox" name="permission" value="${esc(key)}" ${checked ? 'checked' : ''}>
      <span class="perm-copy"><b>${esc(permissionLabel(key))}</b><span class="sub">${esc(permissionHint(key))}</span></span>
    </label>`;
}

function adminCard(admin) {
  const name = admin.full_name || admin.email || '';
  const you = admin.user_id === (state.user && state.user.id);
  const roleChip = admin.is_owner
    ? `<span class="chip chip--ok">${esc(t('admin.adminsOwner'))}</span>`
    : `<span class="chip chip--soft">${esc(t('admin.adminsAdmin'))}</span>`;
  const heading = `<div class="row"><h2>${esc(name)}${you ? ` <span class="sub">(${esc(t('admin.adminsYou'))})</span>` : ''}</h2>${roleChip}</div>
    <p class="sub" dir="ltr" style="text-align:start;margin-top:4px">${esc(admin.email || '')}</p>`;

  // The owner row has no controls: there is nothing to grant them and nothing to take away.
  if (admin.is_owner) {
    return `<section class="card" style="margin-top:12px">
      ${heading}
      <div class="perm-chips" style="margin-top:12px">${PERMISSIONS.map((key) => `<span class="chip chip--ok">${esc(permissionLabel(key))}</span>`).join('')}</div>
    </section>`;
  }

  return `<section class="card" style="margin-top:12px">
    ${heading}
    <form class="perm-list" data-permissions="${esc(admin.user_id)}" style="margin-top:12px">
      ${PERMISSIONS.map((key) => permissionSwitch(key, (admin.permissions || []).includes(key))).join('')}
      <div class="actions" style="margin-top:12px">
        <button class="btn btn-primary btn-sm btn-block" type="submit">${esc(t('admin.adminsSave'))}</button>
        <button class="btn btn-ghost btn-sm btn-danger btn-block" type="button" data-remove-admin="${esc(admin.user_id)}">${esc(t('admin.adminsRemove'))}</button>
      </div>
    </form>
    ${state.adminRemove === admin.user_id ? adminRemovePanel(admin) : ''}
  </section>`;
}

function adminRemovePanel(admin) {
  const name = admin.full_name || admin.email || '';
  return `<div class="remove-panel" role="group" aria-label="${esc(t('admin.adminsRemoveHeading', { name }))}">
      <h3>${esc(t('admin.adminsRemoveHeading', { name }))}</h3>
      <p class="sub">${esc(t('admin.adminsRemoveBody'))}</p>
      <div class="field"><label for="remove-reason">${esc(t('admin.adminsRemoveReason'))}</label>
        <input id="remove-reason" name="reason" autocomplete="off" maxlength="1000"></div>
      <div class="field"><label for="remove-typed">${esc(t('admin.adminsRemoveTyped', { email: admin.email || '' }))}</label>
        <input id="remove-typed" name="typed" dir="ltr" autocomplete="off" spellcheck="false"></div>
      <div class="actions" style="margin-top:10px">
        <button class="btn btn-danger btn-sm btn-block" type="button" data-confirm-remove="${esc(admin.user_id)}" disabled aria-disabled="true">${esc(t('admin.adminsRemoveAction'))}</button>
        <button class="btn btn-ghost btn-sm btn-block" type="button" data-cancel-remove>${esc(t('admin.adminsCancel'))}</button>
      </div>
    </div>`;
}

function adminActivityCard() {
  const rows = state.adminActivity || [];
  const labels = {
    ADMIN_GRANTED: 'admin.adminsActivityGranted',
    ADMIN_PERMISSIONS_CHANGED: 'admin.adminsActivityChanged',
    ADMIN_REVOKED: 'admin.adminsActivityRevoked'
  };
  return `<section class="card" style="margin-top:18px">
      <h2>${esc(t('admin.adminsActivityHeading'))}</h2>
      ${rows.length
        ? `<ul class="activity-list">${rows.map((row) => `<li>
            <span class="activity-line">${esc(t(labels[row.action] || row.action, { actor: row.actor || t('admin.adminsNobody'), target: row.target || t('admin.adminsNobody') }))}</span>
            <span class="sub">${esc(relativeTime(row.at))}${row.reason ? ' · ' + esc(row.reason) : ''}</span>
            ${Array.isArray(row.permissions) && row.permissions.length ? `<span class="perm-chips">${row.permissions.map((key) => `<span class="chip chip--soft">${esc(permissionLabel(key))}</span>`).join('')}</span>` : ''}
          </li>`).join('')}</ul>`
        : `<p class="sub" style="margin-top:6px">${esc(t('admin.adminsActivityEmpty'))}</p>`}
    </section>`;
}

async function renderAdmins() {
  state.route = 'admins';
  if (state.admins === null) await loadAdmins();
  const admins = state.admins || [];
  shell(`
    <p class="eyebrow">${esc(t('admin.adminsEyebrow'))}</p>
    <h1 class="page">${esc(t('admin.adminsTitle'))}</h1>
    <p class="lede">${esc(t('admin.adminsLede'))}</p>
    <p class="hint" style="margin-top:10px">${esc(t('admin.adminsOwnerNote'))}</p>
    <div class="admin-links" style="margin-top:12px">
      <button class="btn btn-ghost btn-sm" type="button" data-back-admin>${esc(t('admin.mentorsBack'))}</button>
    </div>

    <section class="card card--lead" style="margin-top:14px">
      <h2>${esc(t('admin.adminsAddHeading'))}</h2>
      <form class="form" id="admin-add-form" style="margin-top:12px" novalidate>
        <div class="field"><label for="admin-email">${esc(t('admin.adminsEmail'))}</label>
          <input id="admin-email" name="email" type="email" dir="ltr" autocomplete="off" required value="${esc(state.adminAddEmail || '')}">
          <span class="hint">${esc(t('admin.adminsEmailHint'))}</span></div>
        <div class="perm-list">${PERMISSIONS.map((key) => permissionSwitch(key, key === 'APPROVE_REQUESTS')).join('')}</div>
        <div class="actions" style="margin-top:10px">
          <button class="btn btn-primary btn-block" type="submit">${esc(t('admin.adminsAddAction'))}</button>
        </div>
      </form>
    </section>

    <div class="section-head"><h2>${esc(t('admin.adminsListHeading'))}</h2><span>${esc(num(admins.length))}</span></div>
    ${admins.length ? admins.map(adminCard).join('') : `<p class="sub">${esc(t('admin.adminsEmpty'))}</p>`}
    ${adminActivityCard()}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });
  bindCommon();
  bindAdminEvents();
}

async function addAdmin(form) {
  const button = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const email = String(data.get('email') || '').trim();
  const permissions = [...form.querySelectorAll('input[name="permission"]:checked')].map((input) => input.value);
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) { notice(t('admin.adminsBadEmail'), 'error'); return; }
  if (button) button.disabled = true;
  try {
    if (demo) { notice(t('admin.adminsAdded', { name: email }), 'ok'); return; }
    const { error } = await supabase.rpc('admin_add_admin', { p_email: email, p_permissions: permissions });
    if (error) throw error;
    notice(t('admin.adminsAdded', { name: email }), 'ok');
    state.adminAddEmail = '';
    state.admins = null;
    await loadAdmins();
    await renderAdmins();
  } catch (error) {
    console.error('add administrator failed', error);
    notice(adminError(error), 'error');
    if (button) button.disabled = false;
  }
}

async function saveAdminPermissions(form) {
  const userId = form.dataset.permissions;
  const admin = (state.admins || []).find((row) => row.user_id === userId);
  const name = admin ? (admin.full_name || admin.email || '') : '';
  const permissions = [...form.querySelectorAll('input[name="permission"]:checked')].map((input) => input.value);
  const before = (admin && admin.permissions) || [];
  const unchanged = permissions.length === before.length && permissions.every((key) => before.includes(key));
  if (unchanged) { notice(t('admin.adminsUnchanged'), 'info'); return; }
  const button = form.querySelector('button[type="submit"]');
  if (button) button.disabled = true;
  try {
    if (demo) { notice(t('admin.adminsSaved', { name }), 'ok'); return; }
    const { error } = await supabase.rpc('admin_set_admin_permissions', { p_user_id: userId, p_permissions: permissions });
    if (error) throw error;
    notice(t('admin.adminsSaved', { name }), 'ok');
    state.admins = null;
    await loadAdmins();
    await renderAdmins();
  } catch (error) {
    console.error('save administrator permissions failed', error);
    notice(adminError(error), 'error');
    if (button) button.disabled = false;
  }
}

async function removeAdmin(userId, reason, button) {
  const admin = (state.admins || []).find((row) => row.user_id === userId);
  const name = admin ? (admin.full_name || admin.email || '') : '';
  if (button) button.disabled = true;
  try {
    if (demo) { notice(t('admin.adminsRemoved', { name }), 'ok'); return; }
    const { error } = await supabase.rpc('admin_remove_admin', { p_user_id: userId, p_reason: reason || null });
    if (error) throw error;
    notice(t('admin.adminsRemoved', { name }), 'ok');
    state.adminRemove = null;
    state.admins = null;
    await loadAdmins();
    await renderAdmins();
  } catch (error) {
    console.error('remove administrator failed', error);
    notice(adminError(error), 'error');
    if (button) button.disabled = false;
  }
}

/* --------------------------------------------------------------- reports
   The read-only screen the VIEW_REPORTS permission owns. It reads one function that the
   database refuses to anybody without the permission. */

async function openReports() {
  state.route = 'reports';
  window.scrollTo({ top: 0 });
  await renderReports();
}

async function loadReportSummary() {
  if (demo) {
    state.reportSummary = {
      cards_awaiting_review: 3, requests_awaiting_decision: 5, verified_trainees: 26,
      active_enrollments: 14, doctors_on_the_page: 4, specialties_open: 11,
      entries_last_7_days: 87, generated_at: new Date().toISOString()
    };
    return;
  }
  const { data, error } = await supabase.rpc('admin_report_summary');
  if (error) {
    state.reportSummary = null;
    notice(adminError(error), 'error');
    return;
  }
  state.reportSummary = data || null;
}

async function renderReports() {
  state.route = 'reports';
  if (!state.reportSummary) await loadReportSummary();
  const summary = state.reportSummary;
  const rows = summary ? [
    ['admin.reportsCards', summary.cards_awaiting_review],
    ['admin.reportsRequests', summary.requests_awaiting_decision],
    ['admin.reportsTrainees', summary.verified_trainees],
    ['admin.reportsEnrollments', summary.active_enrollments],
    // The doctors count is gone with the rest of the doctor surfaces.
    ['admin.reportsSpecialties', summary.specialties_open],
    ['admin.reportsEntries', summary.entries_last_7_days]
  ] : [];
  shell(`
    <p class="eyebrow">${esc(t('admin.adminsEyebrow'))}</p>
    <h1 class="page">${esc(t('admin.reportsTitle'))}</h1>
    <p class="lede">${esc(t('admin.reportsLede'))}</p>
    <div class="admin-links" style="margin-top:12px">
      <button class="btn btn-ghost btn-sm" type="button" data-back-admin>${esc(t('admin.mentorsBack'))}</button>
    </div>
    ${rows.length
      ? `<div class="stat-grid">${rows.map(([key, value]) => `<div class="stat">
            <span class="stat-value">${esc(num(value))}</span>
            <span class="stat-label">${esc(t(key))}</span>
          </div>`).join('')}</div>
        <p class="hint" style="margin-top:10px">${esc(t('admin.reportsWhen', { when: relativeTime(summary.generated_at) }))}</p>`
      : `<div class="empty" style="margin-top:16px"><p class="empty-title">${esc(t('admin.reportsEmpty'))}</p></div>`}
    ${noticeMarkup()}
  `, { tabbar: tabbar('admin') });
  bindCommon();
  bindAdminEvents();
}

async function loadSpecialties() {
  if (demo) {
    if (params.get('empty')) { state.specialties = []; return; }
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
    if (params.get('empty')) { state.trainings = []; state.access = []; return; }
    // A new account cannot already be training: the ?account= fixtures are the signup that has
    // not been approved yet, so they carry no training, no request and no documents.
    if (params.get('account')) {
      state.access = [];
      state.myApplications = [];
      state.trainings = [];
      state.documents = [];
      // ?card=pending or ?card=rejected puts a university card on the pending account, which is
      // the state most pending signups are actually in: card sent, waiting on the review.
      const demoCard = params.get('card');
      if (demoCard === 'pending' || demoCard === 'rejected') {
        state.documents = [{
          id: 'demo-doc-1',
          document_type: 'UNIVERSITY_ID',
          status: demoCard === 'rejected' ? 'REJECTED' : 'PENDING',
          object_path: 'demo/university-card.jpg',
          created_at: new Date(Date.now() - 3 * 24 * 3600e3).toISOString()
        }];
      }
      return;
    }
    state.access = [];
    state.myApplications = [{
      id: 'demo-app-1', status: 'WAITING', specialty_id: 'demo-obgyn', specialty_slug: 'obgyn',
      specialty_ar: 'النساء والتوليد', specialty_en: 'Obstetrics & Gynecology',
      submitted_at: new Date(Date.now() - 6 * 3600e3).toISOString(), position: 3, decided_at: null
    }];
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
    supabase.from('trainee_profiles').select('university_name,year_of_study,graduation_year,contact_phone').eq('profile_id', state.user.id).maybeSingle(),
    supabase.from('verification_documents').select('id,document_type,status,object_path,created_at').eq('trainee_profile_id', state.user.id).order('created_at', { ascending: false })
  ]);
  const failed = [accessResult, trainingResult, traineeResult, documentResult].find((result) => result.error);
  if (failed) notice(friendlyError(failed.error, 'msg.network'), 'error');
  state.access = accessResult.data || [];
  // A request is an intake row now, so the screens that say "requested" read their place in
  // the queue from the same row the admin decides.
  const { data: mine, error: mineError } = await supabase.rpc('my_intake_applications');
  if (mineError) notice(friendlyError(mineError, 'msg.network'), 'error');
  state.myApplications = Array.isArray(mine) ? mine : [];
  state.trainings = trainingResult.data || [];
  state.documents = documentResult.data || [];
  if (traineeResult.data) state.profile = { ...state.profile, ...traineeResult.data };
}

// The roadmap total lives in each specialty's content.json next to its logbook. Without
// it the portal had to divide by a hard-coded 68, which understated every specialty that
// has a different number of items. When the file cannot be read the meter shows counts
// only instead of a made-up percentage.
// One small public file, built from every logbook's content.json, outside /logbooks/. The device
// gate answers 403 to /logbooks/<slug>/content.json until the trainee has opened that logbook in
// this browser, which left the meter without a denominator on a first visit and made the card say
// the plan was not loaded. Reading the totals here needs no gate and no cookie.
let roadmapTotalsPromise = null;
function loadRoadmapTotalsIndex() {
  if (!roadmapTotalsPromise) {
    roadmapTotalsPromise = fetch('/curriculum-totals.json', { cache: 'force-cache' })
      .then((response) => (response.ok ? response.json() : {}))
      .catch(() => ({}));
  }
  return roadmapTotalsPromise;
}

function logbookSlugOf(training) {
  const path = htmlPathOf(training);
  const match = /^\/logbooks\/([^/]+)\//.exec(path || '');
  return match ? match[1] : '';
}

async function loadRoadmapTotals(trainings) {
  const totals = {};
  const index = await loadRoadmapTotalsIndex();
  for (const training of trainings) {
    const instance = instanceOf(training);
    const slug = logbookSlugOf(training);
    if (!instance || !slug) continue;
    const total = Number(index[slug]);
    if (Number.isFinite(total) && total > 0) totals[instance.id] = total;
  }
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
    // Demo flags so every empty state can be reviewed on a phone without live rows.
    if (params.get('empty')) { state.queue = []; state.trainees = []; state.cards = []; return; }
    // ?fail=1 renders the failed-read state, so the "nothing is lost, retry" screen can be
    // reviewed on a phone the same way the empty states are.
    if (params.get('fail')) { state.adminError = t('admin.loadFailed'); state.queue = []; state.trainees = []; return; }
    state.catalogue = [
      { id: 'demo-gs', name_ar: 'الجراحة العامة', name_en: 'General Surgery', path: '/logbooks/general-surgery/index.html', versionId: 'v1', status: 'PUBLISHED', isAssignable: true, templateActive: true },
      { id: 'demo-cardio', name_ar: 'القلب والأوعية', name_en: 'Cardiology', path: '/logbooks/cardiology/index.html', versionId: 'v2', status: 'DRAFT', isAssignable: false, templateActive: false },
      { id: 'demo-radiology', name_ar: 'الأشعة التشخيصية', name_en: 'Diagnostic Radiology', path: '', versionId: null, status: null, isAssignable: false, templateActive: null }
    ];
    // Six accounts, one per shape the board has to show: a card waiting on a decision, an
    // account that never uploaded one, an account with no phone to remind, and a profile whose
    // university or year is still empty.
    const card = (id, name, email, trainee, docs) => ({ trainee_profile_id: id, hasRequest: false, trainee_profiles: trainee, profiles: { full_name: name, email, account_status: 'PENDING_VERIFICATION', created_at: new Date(Date.now() - 30 * 3600e3).toISOString() }, documents: docs });
    // The upload date is part of the row now, so the fixture carries one: the oldest card in the
    // lane is the one the reviewer has to reach first.
    const pendingDoc = (id, days = 16) => [{ id: `demo-doc-${id}`, trainee_profile_id: id, document_type: 'UNIVERSITY_ID', status: 'PENDING', object_path: `demo/${id}.png`, created_at: new Date(Date.now() - days * 24 * 3600e3).toISOString() }];
    state.cards = [
      card('demo-w1', 'مصطفى محمد', 'mustvfva17@gmail.com', { university_name: 'طب المنصورة', year_of_study: 5, contact_phone: '01012345678' }, pendingDoc('demo-w1')),
      card('demo-w3', 'أحمد سيد', 'ahmed@example.com', { university_name: 'طب القاهرة', year_of_study: 6, contact_phone: '01198765432' }, pendingDoc('demo-w3', 2)),
      card('demo-w2', 'هبة سامي', 'heba@example.com', { university_name: 'طب عين شمس', year_of_study: 3, contact_phone: '01000000001' }, []),
      card('demo-w4', 'نور الهدى فتحي', 'nour@example.com', { university_name: 'طب طنطا', year_of_study: 7, contact_phone: '01200000002' }, []),
      card('demo-w5', 'منة الله رأفت', 'menna@example.com', { university_name: 'طب الإسكندرية', year_of_study: 4, contact_phone: '' }, []),
      card('demo-w6', 'كريم عبد الله', 'karim@example.com', { university_name: null, year_of_study: null, contact_phone: '01500000003' }, []),
      // Already approved, with an old document row still saying PENDING: production had five of
      // these sitting in the decision lane, so the fixture keeps one to prove the board drops it.
      { trainee_profile_id: 'demo-w7', hasRequest: false, trainee_profiles: { university_name: 'طب عين شمس', year_of_study: 4, contact_phone: '01000000007' }, profiles: { full_name: 'سلمى عبد العال', email: 'salma@example.com', account_status: 'VERIFIED' }, documents: pendingDoc('demo-w7') }
    ];
    // Four trainees, seven access rows: the list has to read as four people, and one of them
    // (محمد) holds two pending specialties so the profile screen has something real to show.
    const mohamed = { full_name: 'محمد عبد الرحمن', email: 'm@example.com', account_status: 'PENDING_VERIFICATION' };
    const mohamedTrainee = { university_name: 'طب المنصورة', year_of_study: 5, contact_phone: '01012345678' };
    const mohamedDocs = [{ id: 'demo-doc-1', document_type: 'UNIVERSITY_ID', status: 'PENDING', object_path: 'demo-trainee/university-id.png' }];
    const sara = { full_name: 'سارة إبراهيم', email: 's@example.com', account_status: 'VERIFIED' };
    const saraTrainee = { university_name: 'طب طنطا', year_of_study: 7 };
    const ahmed = { full_name: 'أحمد سيد', email: 'a@example.com', account_status: 'PENDING_VERIFICATION' };
    const ahmedTrainee = { university_name: 'طب القاهرة', year_of_study: 6, contact_phone: '+201000000000' };
    const mona = { full_name: 'منى فتحي', email: 'mona@example.com', account_status: 'VERIFIED' };
    const monaTrainee = { university_name: 'طب المنصورة', year_of_study: 8, graduation_year: '2024', contact_phone: '01098765432' };
    const row = (id, status, traineeId, specialty, specialtyId, profile, details, documents, extra = {}) => ({
      id, status, specialty_id: specialtyId, specialties: specialty, profiles: profile, trainee_profile_id: traineeId,
      trainee_profiles: details, documents, request_note: null, decision_note: null, enrollment_id: null, ...extra
    });
    const obgyn = { name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' };
    const cardio = { name_ar: 'القلب والأوعية', name_en: 'Cardiology' };
    const pedsurg = { name_ar: 'جراحة الأطفال', name_en: 'Pediatric Surgery' };
    const ortho = { name_ar: 'جراحة العظام', name_en: 'Orthopedics' };
    const gs = { name_ar: 'الجراحة العامة', name_en: 'General Surgery' };
    const ortho2 = { id: 'demo-ortho', slug: 'ortho', name_ar: 'جراحة العظام', name_en: 'Orthopedics' };
    const oph = { id: 'demo-oph', slug: 'oph', name_ar: 'طب العيون', name_en: 'Ophthalmology' };
    state.queue = [
      row('q1', 'REQUESTED', 'demo-tp-1', obgyn, 'demo-obgyn', mohamed, mohamedTrainee, mohamedDocs, { requested_at: new Date(Date.now() - 4 * 3600e3).toISOString() }),
      row('q1b', 'REQUESTED', 'demo-tp-1', cardio, 'demo-cardio', mohamed, mohamedTrainee, mohamedDocs, { requested_at: new Date(Date.now() - 2 * 3600e3).toISOString() }),
      row('q2', 'REQUESTED', 'demo-tp-2', pedsurg, 'demo-pedsurg', sara, saraTrainee, [], { requested_at: new Date(Date.now() - 9 * 3600e3).toISOString() }),
      row('q3', 'APPROVED', 'demo-tp-3', ortho, 'demo-ortho', ahmed, ahmedTrainee, mohamedDocs, { requested_at: new Date(Date.now() - 30 * 3600e3).toISOString(), decided_at: new Date(Date.now() - 26 * 3600e3).toISOString(), enrollment_id: 'demo-enr-3' }),
      row('q4', 'APPROVED', 'demo-tp-4', gs, 'demo-gs', mona, monaTrainee, [], { requested_at: new Date(Date.now() - 80 * 3600e3).toISOString(), decided_at: new Date(Date.now() - 70 * 3600e3).toISOString(), enrollment_id: 'demo-enr-4' }),
      row('q4b', 'APPROVED', 'demo-tp-4', cardio, 'demo-cardio', mona, monaTrainee, [], { requested_at: new Date(Date.now() - 50 * 3600e3).toISOString(), decided_at: new Date(Date.now() - 40 * 3600e3).toISOString(), enrollment_id: 'demo-enr-5' }),
      row('q4c', 'REJECTED', 'demo-tp-4', pedsurg, 'demo-pedsurg', mona, monaTrainee, [], { requested_at: new Date(Date.now() - 44 * 3600e3).toISOString(), decided_at: new Date(Date.now() - 20 * 3600e3).toISOString(), decision_note: 'التخصص ممتلئ حاليًا، ونفتحه لك في الدفعة القادمة.' })
    ];
    // The applicants queue: two specialties, one full mentor with a waiting list, one seat
    // about to be offered. Enough shapes to see every chip and both states of a row.
    const applicant = (id, name, email, phone, status, rank, specialty, submitted, extra = {}) => ({
      profile_id: `demo-profile-${id}`, has_account: true,
      id, full_name: name, email, phone, note: null, status, rank_position: rank, waiting_position: null,
      submitted_at: submitted, offer_expires_at: null, mentor: null,
      account_created_at: submitted, account_status: 'PENDING_VERIFICATION', email_confirmed: true,
      university_name: 'طب المنصورة', year_of_study: 5, graduation_year: null,
      documents: Number(String(id).split('-').pop()) % 3 === 0
        ? []
        : [{ id: `doc-${id}`, document_type: 'UNIVERSITY_ID', status: 'PENDING', object_path: `demo/${id}/card.jpg`, created_at: submitted }],
      specialty_id: specialty.id, specialty_slug: specialty.slug,
      specialty_ar: specialty.name_ar, specialty_en: specialty.name_en, ...extra
    });
    const hoursAgo = (n) => new Date(Date.now() - n * 3600e3).toISOString();
    // 70 rows across five specialties, the shape the live queue has: a couple of accepted
    // seats, one live offer, a waiting tail, and the rest under review.
    // The fixture order is deliberately not the sorted order: the queue sorts by live applicant
    // count, so a page that renders the fixture order fails the harness.
    const demoSpecs = [
      ortho2,
      oph,
      { id: 'demo-obgyn', slug: 'obgyn', name_ar: 'النساء والتوليد', name_en: 'Obstetrics & Gynecology' },
      { id: 'demo-gs', slug: 'gs', name_ar: 'الجراحة العامة', name_en: 'General Surgery' },
      { id: 'demo-cardio', slug: 'cardio', name_ar: 'القلب والأوعية', name_en: 'Cardiology' }
    ];
    const demoFirst = ['ياسمين', 'كريم', 'نورهان', 'عمر', 'سلمى', 'أحمد', 'مريم', 'حسام', 'دينا', 'طارق', 'هبة', 'مصطفى', 'رنا', 'خالد', 'آية', 'شريف', 'ندى', 'بلال', 'سارة', 'محمود'];
    const demoLast = ['محمود', 'السيد', 'علي', 'حسن', 'فؤاد', 'فتحي', 'إبراهيم', 'عبد الله', 'سالم', 'منصور'];
    // Two specialties tie at 14 so the tie-break is exercised: General Surgery comes before
    // Obstetrics & Gynecology by name in both languages, and it sits after it in the fixture.
    const demoCounts = [16, 22, 14, 14, 7];
    const demoUnis = ['طب المنصورة', 'طب القاهرة', 'طب طنطا', 'طب عين شمس', 'طب الإسكندرية'];
    const demoRows = [];
    demoSpecs.forEach((spec, si) => {
      for (let i = 1; i <= demoCounts[si]; i += 1) {
        const name = `${demoFirst[(si * 7 + i) % demoFirst.length]} ${demoLast[(si * 3 + i) % demoLast.length]}`;
        const status = si === 0 && i <= 2 ? 'ACCEPTED'
          : si === 0 && i === 3 ? 'OFFERED'
            : i > demoCounts[si] - 4 ? 'WAITING' : 'UNDER_REVIEW';
        demoRows.push(applicant(`demo-${si}-${i}`, name, `applicant${si}${i}@example.com`,
          `010${String(10000000 + si * 1000 + i).slice(0, 8)}`, status, i, spec, hoursAgo(90 - si * 6 - i * 0.4), {
            waiting_position: status === 'WAITING' ? i - (demoCounts[si] - 4) : null,
            mentor: si === 0 && i <= 3 ? 'د. إبراهيم مندور' : null,
            university_name: demoUnis[(si + i) % demoUnis.length]
          }));
      }
    });
    // Two declined applications, still in the payload the way an older server response would
    // carry them: the queue must not show them, and no count may include them.
    ['ريهام فؤاد', 'وليد سمير'].forEach((name, i) => {
      demoRows.push(applicant(`demo-declined-${i + 1}`, name, `declined${i + 1}@example.com`,
        `0100000000${i}`, 'DECLINED', demoCounts[0] + i + 1, demoSpecs[0], hoursAgo(30 + i)));
    });
    // One person, two attempts on the same specialty: a refusal yesterday and a live repeat today.
    // The queue hides the refused row; his account file must show both.
    const repeatPerson = applicant('demo-w1', 'مصطفى محمد', 'mustvfva17@gmail.com', '01012345678',
      'DECLINED', 1, demoSpecs[1], hoursAgo(26), {
        profile_id: 'demo-w1', trainee_profile_id: 'demo-w1', decided_at: hoursAgo(25),
        account_status: 'VERIFIED', documents: [{ id: 'demo-doc-demo-w1', document_type: 'UNIVERSITY_ID', status: 'PENDING', object_path: 'demo/demo-w1/card.jpg' }]
      });
    demoRows.push(repeatPerson);
    demoRows.push({
      ...applicant('demo-w1-repeat', 'مصطفى محمد', 'mustvfva17@gmail.com', '01012345678', 'WAITING', 2, demoSpecs[1], hoursAgo(1), {
        note: 'REPEAT_REQUEST', waiting_position: 1, profile_id: 'demo-w1', trainee_profile_id: 'demo-w1',
        preferred_places: ['GH:MAHALLA', 'GH:TANTA', 'C'], preferred_place_names: ['المحلة الكبرى — الغربية', 'طنطا — الغربية', 'القاهرة'],
        account_status: 'VERIFIED', documents: [{ id: 'demo-doc-demo-w1', document_type: 'UNIVERSITY_ID', status: 'PENDING', object_path: 'demo/demo-w1/card.jpg' }]
      })
    });
    state.places = DEMO_PLACES;
    state.applications = demoRows;
    // The verified tab: a few accounts he accepted, one of them never having applied.
    state.verifiedDemo = [
      { trainee_profile_id: 'demo-w1', full_name: 'مصطفى محمد', email: 'mustvfva17@gmail.com', contact_phone: '01012345678',
        university_name: 'طب المنصورة', year_of_study: 5, graduation_year: null, live_applications: 1, has_applied: true, missing_fields: [],
        profiles: { full_name: 'مصطفى محمد', email: 'mustvfva17@gmail.com', account_status: 'VERIFIED', created_at: hoursAgo(40) },
        trainee_profiles: { university_name: 'طب المنصورة', year_of_study: 5, contact_phone: '01012345678' }, documents: [] },
      { trainee_profile_id: 'demo-v2', full_name: 'سلمى عبد العال', email: 'salma@example.com', contact_phone: '01122334455',
        university_name: 'طب عين شمس', year_of_study: 4, graduation_year: null, live_applications: 0, has_applied: false, missing_fields: [],
        profiles: { full_name: 'سلمى عبد العال', email: 'salma@example.com', account_status: 'VERIFIED', created_at: hoursAgo(60) },
        trainee_profiles: { university_name: 'طب عين شمس', year_of_study: 4, contact_phone: '01122334455' }, documents: [] },
      { trainee_profile_id: 'demo-v3', full_name: 'كريم عبد الله', email: 'karim@example.com', contact_phone: '',
        university_name: null, year_of_study: null, graduation_year: null, live_applications: 0, has_applied: false, missing_fields: ['university', 'year'],
        profiles: { full_name: 'كريم عبد الله', email: 'karim@example.com', account_status: 'VERIFIED', created_at: hoursAgo(70) },
        trainee_profiles: { university_name: null, year_of_study: null, contact_phone: '' }, documents: [] }
    ];
    state.capacity = [
      { mentor_profile_id: 'demo-m1', mentor: 'د. إبراهيم مندور', specialty_id: 'demo-ortho', specialty_slug: 'ortho', specialty_ar: 'جراحة العظام', specialty_en: 'Orthopedics', seats: 2, taken: 2, free: 0 },
      { mentor_profile_id: 'demo-m2', mentor: 'د. عبد المنعم الحصي', specialty_id: 'demo-oph', specialty_slug: 'oph', specialty_ar: 'طب العيون', specialty_en: 'Ophthalmology', seats: 3, taken: 0, free: 3 }
    ];
    state.trainees = groupTrainees(state.queue);
    return;
  }
  const { data, error } = await supabase
    .from('trainee_specialty_access')
    .select('id,status,requested_at,decided_at,request_note,decision_note,enrollment_id,specialty_id,trainee_profile_id,specialties(name_ar,name_en),profiles!trainee_specialty_access_trainee_profile_id_fkey(full_name,email,account_status)')
    .in('status', ['REQUESTED', 'APPROVED', 'REJECTED', 'REVOKED'])
    .order('requested_at', { ascending: false });
  if (error) {
    // A failed read must never render as an empty queue. An admin who sees "no requests"
    // stops checking, so the failure has to be loud and the retry explicit.
    state.adminError = t('admin.loadFailed');
    state.queue = [];
    state.trainees = [];
    return;
  }
  state.adminError = null;
  const rows = data || [];
  const ids = [...new Set(rows.map((row) => row.trainee_profile_id).filter(Boolean))];
  let traineeMap = {};
  if (ids.length) {
    const { data: trainees, error: traineesError } = await supabase.from('trainee_profiles').select('profile_id,university_name,year_of_study,graduation_year,contact_phone').in('profile_id', ids);
    if (traineesError) state.adminError = t('admin.loadFailed');
    traineeMap = Object.fromEntries((trainees || []).map((row) => [row.profile_id, row]));
  }
  let documents = [];
  if (ids.length) {
    const { data: documentRows, error: documentsError } = await supabase.from('verification_documents').select('id,trainee_profile_id,document_type,status,object_path,created_at').in('trainee_profile_id', ids).order('created_at', { ascending: false });
    if (documentsError) state.adminError = t('admin.loadFailed');
    documents = documentRows || [];
  }
  const { data: catalogueRows, error: catalogueError } = await supabase
    .from('specialties')
    .select('id,slug,name_ar,name_en,is_active,logbook_templates(id,slug,is_active,logbook_template_versions(id,version_number,status,is_assignable,template_definition))')
    .order('name_en');
  if (catalogueError) state.adminError = t('admin.loadFailed');
  // A specialty that is not active has been retired. It must not appear in the admin list at
  // all, so a retired copy cannot be seen or re-opened from the UI by mistake. Active
  // specialties, which is every specialty that is in use, are unaffected.
  state.catalogue = (catalogueRows || []).filter((row) => row.is_active !== false).map((row) => {
    const templates = (Array.isArray(row.logbook_templates) ? row.logbook_templates : [row.logbook_templates]).filter(Boolean);
    let best = null;
    templates.forEach((template) => {
      const versions = (Array.isArray(template.logbook_template_versions) ? template.logbook_template_versions : [template.logbook_template_versions]).filter(Boolean);
      versions.forEach((version) => {
        if (((version.template_definition || {}).renderer || '') !== 'HTML') return;
        if (!best || Number(version.version_number) > Number(best.version.version_number)) best = { version, template };
      });
    });
    return {
      id: row.id,
      name_ar: row.name_ar,
      name_en: row.name_en,
      path: best ? ((best.version.template_definition || {}).html_path || '') : '',
      versionId: best ? best.version.id : null,
      status: best ? best.version.status : null,
      isAssignable: best ? best.version.is_assignable === true : false,
      templateActive: best ? best.template.is_active !== false : null
    };
  });
  // Every trainee with a card waiting for review, with or without a specialty request: the card
  // is its own decision.
  state.cards = [];
  // Oldest card first: a review queue that serves the newest upload leaves the person who has
  // waited longest at the bottom of the lane for good.
  const { data: pendingDocs, error: pendingDocsError } = await supabase.from('verification_documents').select('id,trainee_profile_id,document_type,status,object_path,created_at').eq('status', 'PENDING').order('created_at', { ascending: true });
  if (pendingDocsError) state.adminError = t('admin.loadFailed');
  const cardIds = [...new Set((pendingDocs || []).map((doc) => doc.trainee_profile_id).filter(Boolean))];
  if (cardIds.length) {
    const [cardTrainees, cardProfiles] = await Promise.all([
      supabase.from('trainee_profiles').select('profile_id,university_name,year_of_study,graduation_year,contact_phone').in('profile_id', cardIds),
      supabase.from('profiles').select('id,full_name,email,account_status,created_at').in('id', cardIds)
    ]);
    if (cardTrainees.error || cardProfiles.error) state.adminError = t('admin.loadFailed');
    const traineeByProfile = Object.fromEntries((cardTrainees.data || []).map((row) => [row.profile_id, row]));
    const profileById = Object.fromEntries((cardProfiles.data || []).map((row) => [row.id, row]));
    // A card is only a decision while the account is still waiting for one. Production had five
    // accounts already VERIFIED whose old document row still said PENDING, and they sat in the
    // decision lane forever; the lane now reads the account status, not the document alone.
    const WAITING = ['PENDING_VERIFICATION', 'REJECTED'];
    state.cards = cardIds
      .filter((id) => WAITING.includes((profileById[id] || {}).account_status))
      .map((id) => ({
        trainee_profile_id: id,
        trainee_profiles: traineeByProfile[id] || null,
        profiles: profileById[id] || null,
        hasRequest: ids.includes(id),
        documents: (pendingDocs || []).filter((doc) => doc.trainee_profile_id === id && doc.status === 'PENDING')
      }));
  }
  // An account waiting for review belongs in this list from the moment it signs up, not only
  // once its card lands. The account that never uploaded a card is the one that needs the nudge,
  // and hiding it would leave the list looking empty while people sit in the gate.
  const { data: waitingProfiles, error: waitingProfilesError } = await supabase
    .from('profiles')
    .select('id,full_name,email,account_status,created_at')
    .eq('account_status', 'PENDING_VERIFICATION')
    .order('created_at', { ascending: true })
    .limit(200);
  if (waitingProfilesError) state.adminError = t('admin.loadFailed');
  const withoutCard = (waitingProfiles || []).filter((profile) => !cardIds.includes(profile.id));
  if (withoutCard.length) {
    const { data: waitingTrainees, error: waitingTraineesError } = await supabase
      .from('trainee_profiles')
      .select('profile_id,university_name,faculty_name,year_of_study,graduation_year,contact_phone')
      .in('profile_id', withoutCard.map((profile) => profile.id));
    if (waitingTraineesError) state.adminError = t('admin.loadFailed');
    const traineeByWaiting = Object.fromEntries((waitingTrainees || []).map((row) => [row.profile_id, row]));
    state.cards = state.cards.concat(withoutCard.map((profile) => ({
      trainee_profile_id: profile.id,
      trainee_profiles: traineeByWaiting[profile.id] || null,
      profiles: profile,
      hasRequest: false,
      documents: []
    })));
  }
  state.publishable = await loadPublishableSpecialties();
  state.queue = rows.map((row) => ({
    ...row,
    trainee_profiles: traineeMap[row.trainee_profile_id] || null,
    documents: (documents || []).filter((doc) => doc.trainee_profile_id === row.trainee_profile_id)
  }));
  // The list and the counters work on people, so the rows are grouped once here.
  state.trainees = groupTrainees(state.queue);
}

// Someone who signs in with Google never filled the form, so no pending payload exists and
// nothing has created their trainee row. Without this the account signs in successfully and then
// sits on a screen that says it has no profile.
async function ensureTraineeProfile() {
  if (!supabase || !state.user || state.isAdmin) return;
  const { data, error } = await supabase
    .from('trainee_profiles')
    .select('profile_id')
    .eq('profile_id', state.user.id)
    .maybeSingle();
  // A failed read is not proof the row is missing, so it must not trigger a second provision.
  if (error || data) return;
  const meta = state.user.user_metadata || {};
  await supabase.rpc('provision_current_trainee', { p_full_name: meta.full_name || meta.name || '' });
}

// A confirmed signup lands on the portal with a session and nothing else. This applies the
// payload the form stashed on the user's metadata, once, and leaves it in place if it fails so
// the next boot can try again.
async function finishPendingSignup() {
  const meta = state.user?.user_metadata || {};
  const pending = meta.pending_signup;
  if (!pending || typeof pending !== 'object' || !supabase) return;
  try {
    await supabase.rpc('provision_current_trainee', { p_full_name: meta.full_name || '' });
    const saved = await supabase.rpc('update_current_trainee_profile', {
      p_full_name: meta.full_name || '',
      p_university_name: pending.university_name || '',
      p_year_of_study: pending.year_of_study || null,
      p_graduation_year: pending.graduation_year || null
    });
    if (saved.error) throw saved.error;
    if (pending.contact_phone) {
      await supabase.rpc('set_my_contact_phone', { p_phone: pending.contact_phone });
    }
    // The specialty is a preference, not an application: it comes back pre-selected once the
    // review team confirms the account, and applying is the trainee's own next step.
    const preferredSpecialty = pending.specialty_id || meta.preferred_specialty_id || null;
    await supabase.auth.updateUser({ data: { pending_signup: null, preferred_specialty_id: preferredSpecialty } });
    state.user = { ...state.user, user_metadata: { ...meta, pending_signup: null, preferred_specialty_id: preferredSpecialty } };
  } catch (error) {
    notice(friendlyError(error, 'msg.profileNotSaved'), 'error');
  }
}

async function boot() {
  await loadSpecialties();
  if (demo) {
    if (params.get('as') === 'signup') { state.route = 'signup'; return renderSignup(); }
    state.user = { id: 'demo', email: 'demo@mentoro' };
    state.profile = { full_name: 'مصطفى الوزان', university_name: 'طب المنصورة', year_of_study: 5, contact_phone: '01012345678', account_status: 'VERIFIED' };
    // ?account=pending, ?account=refused or ?account=empty renders the account-before-applying
    // gate, so the screen a new signup sees can be reviewed without a database.
    const demoAccount = params.get('account');
    if (demoAccount === 'pending') state.profile = { ...state.profile, account_status: 'PENDING_VERIFICATION' };
    if (demoAccount === 'refused') state.profile = { ...state.profile, account_status: 'REJECTED' };
    if (demoAccount === 'empty') state.profile = { ...state.profile, account_status: 'PENDING_VERIFICATION', university_name: '', year_of_study: null };
    state.isAdmin = params.get('as') === 'admin';
    if (state.isAdmin) {
      // ?role=admin renders a limited administrator instead of the owner, so the permission
      // switches can be looked at from both sides without a database.
      const demoRole = params.get('role');
      state.adminPermissions = {
        is_admin: true,
        is_owner: demoRole !== 'admin',
        permissions: demoRole === 'admin' ? ['APPROVE_REQUESTS', 'VIEW_REPORTS'] : [...PERMISSIONS]
      };
      await loadAdminData();
      const tab = params.get('tab');
      state.adminTab = tab === 'catalogue' ? 'catalogue' : tab === 'trainees' ? 'approved' : tab === 'applicants' ? 'applicants' : tab === 'cards' ? 'cards' : state.adminTab;
      const openKey = params.get('open');
      if (openKey) state.openApplicants.add(openKey);
      const openProfile = params.get('profile');
      if (openProfile) { state.adminTab = 'applicants'; state.applicantOpen = openProfile; }
      if (parseRoute().segs.length) return applyRoute();
      if (params.has('doc')) state.demoPreviewDoc = true;
      state.demoExpand = params.get('expand') || '';
      if (params.get('page') === 'admins') { state.route = 'admins'; return renderAdmins(); }
      if (params.get('page') === 'reports') { state.route = 'reports'; return renderReports(); }
      state.route = 'admin';
      return renderAdmin();
    }
    await loadTraineeData();
    if (params.get('as') === 'account') { state.route = 'account'; return renderAccount(); }
    state.route = 'home';
    return renderHome();
  }
  if (!supabase) {
    shell(`<div class="empty">${esc(t('msg.connection'))}</div>`);
    return;
  }
  const { data: session } = await supabase.auth.getSession();
  if (!session?.session) {
    state.route = 'signup';
    // An expired or already used reset link used to land here with nothing said.
    const brokenLink = linkFailed || linkIsRecovery;
    renderSignup(brokenLink ? 'login' : 'signup');
    if (brokenLink) {
      notice(t('auth.linkExpired'), 'error');
      if (history.replaceState) history.replaceState(null, '', location.pathname);
    }
    return;
  }

  state.user = session.session.user;
  if (linkIsRecovery || recoverySession) return renderRecovery();
  const [{ data: profile }, { data: roles }] = await Promise.all([
    supabase.from('profiles').select('id,email,full_name,account_status').eq('id', state.user.id).maybeSingle(),
    supabase.from('profile_roles').select('role').eq('user_id', state.user.id).is('revoked_at', null)
  ]);
  state.profile = profile || { full_name: '' };
  state.isAdmin = (roles || []).some((row) => ['ADMIN', 'SUPER_ADMIN'].includes(row.role));

  if (state.isAdmin) {
    // What this administrator may do, read once from the database so the page and the RPCs
    // agree. A failed read leaves the page with no permissions rather than guessing.
    await loadAdminPermissions();
    await loadAdminData();
    // A link straight to a screen, so a profile can be opened in its own tab, survive a
    // refresh, and be pasted into another tab. Only an administrator gets this far.
    if (parseRoute().segs.length) return applyRoute();
    state.route = 'admin';
    return renderAdmin();
  }
  await ensureTraineeProfile();
  await finishPendingSignup();
  // Provisioning writes the trainee's details on the first signed-in boot, which is after the
  // profile row above was read. Without this re-read the account page showed "Not provided" for
  // a name that was already saved, and only a reload showed the truth.
  const { data: provisionedProfile } = await supabase
    .from('profiles')
    .select('id,email,full_name,account_status')
    .eq('id', state.user.id)
    .maybeSingle();
  if (provisionedProfile) state.profile = { ...state.profile, ...provisionedProfile };
  await loadTraineeData();
  // A trainee link keeps its route on a cold load, the way the administrator branch above does.
  // Without this, opening #/logbooks or #/portfolio in a fresh tab (or refreshing on it) dropped
  // the trainee on Home and the link looked broken.
  if (parseRoute().segs.length) return applyRoute();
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
