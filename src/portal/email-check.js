// The signup form's email check.
//
// A wrongly written address is the usual reason a trainee never receives the confirmation
// mail: the account exists, the mail went to a stranger or bounced, and the person cannot
// sign in. The form therefore refuses an address it can tell is wrong, and the database
// repeats the same rules on insert (supabase/migrations/20261207020000_guard_signup_email_address.sql)
// so a direct API call cannot skip them.
//
// Kept out of main.js so the rules can be tested without a browser
// (scripts/test-email-validation.mjs).
//
// Two kinds of wrong address are refused:
//   1. malformed - no @, no real top-level domain, a space, a doubled or edge dot, a label
//      that cannot exist in DNS.
//   2. a real-looking domain that is a misspelling of a big provider (gamil.com, gmail.co,
//      gmail.con ...). Those domains either do not exist or belong to somebody else.
// Nothing is corrected on the person's behalf: the form offers the likely domain and they
// choose whether to use it.

// Misspelt provider domains, and the domain the person almost certainly meant.
export const DOMAIN_TYPOS = {
  // gmail.com
  'gamil.com': 'gmail.com',
  'gmai.com': 'gmail.com',
  'gmaill.com': 'gmail.com',
  'gmial.com': 'gmail.com',
  'gmil.com': 'gmail.com',
  'gmail.co': 'gmail.com',
  'gmail.con': 'gmail.com',
  'gmail.cm': 'gmail.com',
  'gmail.cmo': 'gmail.com',
  'gmail.comm': 'gmail.com',
  'gmail.comn': 'gmail.com',
  'gmail.com.eg': 'gmail.com',
  // hotmail.com
  'hotmial.com': 'hotmail.com',
  'hotmai.com': 'hotmail.com',
  'hotmal.com': 'hotmail.com',
  'hotmaill.com': 'hotmail.com',
  'hotmail.co': 'hotmail.com',
  'hotmail.con': 'hotmail.com',
  'hotmail.cm': 'hotmail.com',
  'hotmail.comm': 'hotmail.com',
  // outlook.com
  'outlok.com': 'outlook.com',
  'outloo.com': 'outlook.com',
  'outllook.com': 'outlook.com',
  'outlook.co': 'outlook.com',
  'outlook.con': 'outlook.com',
  'outlook.comm': 'outlook.com',
  // yahoo.com
  'yaho.com': 'yahoo.com',
  'yahooo.com': 'yahoo.com',
  'yhoo.com': 'yahoo.com',
  'yahoo.co': 'yahoo.com',
  'yahoo.con': 'yahoo.com',
  'yahoo.cm': 'yahoo.com',
  'yahoo.comm': 'yahoo.com',
  // icloud.com
  'iclod.com': 'icloud.com',
  'iclou.com': 'icloud.com',
  'icloude.com': 'icloud.com',
  'icloud.co': 'icloud.com',
  'icloud.con': 'icloud.com',
  'icloud.cm': 'icloud.com',
  'icloud.comm': 'icloud.com'
};

// Throwaway-mailbox providers: an address here works for a few minutes and then dies, so an
// account on one can never be reached again. Refused for the same reason a typo is.
export const DISPOSABLE_DOMAINS = [
  'mailinator.com', 'mailinator.net', 'guerrillamail.com', 'guerrillamail.net', 'guerrillamailblock.com',
  'sharklasers.com', '10minutemail.com', '10minutemail.net', 'tempmail.com', 'tempmail.net', 'tempmailo.com',
  'temp-mail.org', 'tempr.email', 'throwawaymail.com', 'yopmail.com', 'yopmail.fr', 'yopmail.net',
  'trashmail.com', 'getnada.com', 'dispostable.com', 'maildrop.cc', 'fakeinbox.com', 'mintemail.com',
  'spam4.me', 'mailnesia.com', 'moakt.com', 'emailondeck.com', 'discard.email', 'mailcatch.com',
  'mytemp.email', 'inboxkitten.com', '1secmail.com', '1secmail.net', '1secmail.org', 'harakirimail.com',
  'mohmal.com', 'mail.tm', 'dropmail.me', 'spamgourmet.com', 'sneakemail.com', 'mailnull.com',
  'burnermail.io', 'mozmail.com', 'temporarymail.com', 'email-fake.com', 'mailpoof.com'
];

// Top-level domains that do not exist, and the one that was meant. These catch the same
// slip on a domain nobody has a list for: something.con, company.cmo, hospital.ner.
export const TLD_TYPOS = {
  con: 'com',
  cmo: 'com',
  comm: 'com',
  comn: 'com',
  coom: 'com',
  ocm: 'com',
  cpm: 'com',
  vom: 'com',
  xom: 'com',
  nte: 'net',
  ner: 'net',
  orgg: 'org',
  ogr: 'org'
};

const LOCAL_PATTERN = /^[a-z0-9!#$%&'*+/=?^_`{|}~.-]+$/i;
const LABEL_PATTERN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i;
const TLD_PATTERN = /^[a-z]{2,24}$/i;

const result = (status, extra = {}) => ({ status, ...extra });

// Returns { status, reason?, suggestion? }.
//   status 'ok'      - a plausible address
//   status 'empty'   - nothing typed (the form's own required rule handles it)
//   status 'format'  - malformed; reason names which rule failed
//   status 'typo'    - looks like a misspelt provider or a non-existent top-level domain;
//                      suggestion is the full address to offer
export function checkEmailAddress(raw) {
  const address = String(raw == null ? '' : raw).trim();
  if (!address) return result('empty');
  if (address.length > 254) return result('format', { reason: 'too_long' });
  if (/\s/.test(address)) return result('format', { reason: 'space' });
  if (address.split('@').length !== 2) return result('format', { reason: 'at_count' });

  const [local, domain] = address.split('@');
  if (!local || local.length > 64) return result('format', { reason: 'local_length' });
  if (local.startsWith('.') || local.endsWith('.') || local.includes('..')) {
    return result('format', { reason: 'local_dots' });
  }
  if (!LOCAL_PATTERN.test(local)) return result('format', { reason: 'local_chars' });

  if (!domain || domain.length > 253) return result('format', { reason: 'domain_length' });
  if (domain.startsWith('.') || domain.endsWith('.') || domain.includes('..')) {
    return result('format', { reason: 'domain_dots' });
  }

  const labels = domain.split('.');
  if (labels.length < 2) return result('format', { reason: 'no_tld' });
  for (const label of labels) {
    if (!LABEL_PATTERN.test(label)) return result('format', { reason: 'label' });
  }
  const tld = labels[labels.length - 1];
  if (!TLD_PATTERN.test(tld)) return result('format', { reason: 'tld' });

  const lowerDomain = domain.toLowerCase();
  const typo = DOMAIN_TYPOS[lowerDomain];
  if (typo) return result('typo', { suggestion: `${local}@${typo}` });

  if (DISPOSABLE_DOMAINS.some((d) => lowerDomain === d || lowerDomain.endsWith(`.${d}`))) {
    return result('disposable');
  }

  const tldTypo = TLD_TYPOS[tld.toLowerCase()];
  if (tldTypo) {
    const fixed = [...labels.slice(0, -1), tldTypo].join('.');
    return result('typo', { suggestion: `${local}@${fixed}` });
  }

  return result('ok');
}

// The same rules in one sentence for a log or a test failure.
export function describeEmailProblem(problem) {
  if (problem.status === 'ok') return 'ok';
  if (problem.status === 'empty') return 'empty';
  if (problem.status === 'typo') return `typo -> ${problem.suggestion}`;
  return `format (${problem.reason})`;
}
