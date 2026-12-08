// The one hard policy line in this pipeline: clinical content never reaches a free model.
//
// Standing rule from Mustafa: keep medical content off free models. Code work on medical
// features is fine (a logbook button is not clinical content). What must not go out is patient
// information and clinical decision-making: symptoms, doses, diagnoses, treatment plans,
// case write-ups, exam answers.
//
// The guard is deliberately narrow and boring. It blocks on clear signals and says why. It is a
// floor, not a proof: a run that is medical but phrased as code will pass it, so the caller
// still has to think. `--allow-clinical` exists for the case where the caller is certain the
// content is code, but it is not the default and every use is written into the run log.

const CLINICAL_PATTERNS = [
  { id: 'patient-data', re: /\b(patient|patients|case report|presentation of|history of present)\b/i, why: 'patient information' },
  { id: 'patient-data-ar', re: /(مريض|مرضى|حالة مريض)/, why: 'patient information (Arabic)' },
  { id: 'dosing', re: /\b(dose|doses|dosing|mg\/kg|milligram|prescrib\w*|dosage)\b/i, why: 'dosing or prescribing' },
  { id: 'dosing-ar', re: /(جرعة|جرعات|وصفة دواء)/, why: 'dosing or prescribing (Arabic)' },
  { id: 'diagnosis', re: /\b(diagnos\w+|differential diagnosis|ddx|clinical picture|workup|management plan for)\b/i, why: 'clinical decision-making' },
  { id: 'diagnosis-ar', re: /(تشخيص|خطة علاج|علاج المريض)/, why: 'clinical decision-making (Arabic)' },
  { id: 'treatment', re: /\b(treat(ment)? (plan|options|protocol) for|what (drug|antibiotic|dose)|first-line (drug|therapy))\b/i, why: 'treatment decisions' },
  { id: 'exam-content', re: /\b(exam question|mcq|past paper|answer key)\b/i, why: 'exam material' },
];

// A few phrases that look clinical but are ordinary engineering vocabulary in this repo.
const ALLOW_PHRASES = [
  'patient-identifying information notice',
  'patient data notice',
  'do not enter patient-identifying',
];

export function scanForClinical(text) {
  const haystack = String(text || '');
  const hits = [];
  for (const pattern of CLINICAL_PATTERNS) {
    const match = pattern.re.exec(haystack);
    if (!match) continue;
    const context = String(text).slice(Math.max(0, match.index - 40), match.index + match[0].length + 40);
    if (ALLOW_PHRASES.some((phrase) => context.toLowerCase().includes(phrase))) continue;
    hits.push({ id: pattern.id, why: pattern.why, sample: match[0] });
  }
  return hits;
}

export function assertNoClinicalContent({ task, contexts = [], allowClinical = false }) {
  if (allowClinical) {
    return { allowed: true, override: true, hits: [] };
  }
  const hits = [
    ...scanForClinical(task).map((hit) => ({ ...hit, where: 'task' })),
    ...contexts.flatMap((context) => scanForClinical(context.text).map((hit) => ({ ...hit, where: context.path || 'context' }))),
  ];
  if (hits.length) {
    const detail = hits.map((hit) => `${hit.where}: ${hit.why} ("${hit.sample}")`).join('; ');
    throw new Error(
      `Refused: clinical content stays off free models. Matched ${detail}. `
      + 'Rewrite the task as code work, remove the clinical text, or run it without the orchestrator.',
    );
  }
  return { allowed: true, override: false, hits: [] };
}
