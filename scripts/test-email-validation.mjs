// The signup email check, exercised without a browser.
// Run with: node scripts/test-email-validation.mjs
//
// The five addresses at the top are the ones production actually collected before the check
// existed; each one must be refused, and the first three must come back with the address the
// person meant. The addresses below them must all pass: the check must never turn away a
// real trainee, whatever domain they use.

import { checkEmailAddress, describeEmailProblem } from '../src/portal/email-check.js';

let failures = 0;
const check = (label, condition, detail = '') => {
  if (condition) {
    console.log(`ok   ${label}`);
  } else {
    failures += 1;
    console.log(`FAIL ${label}${detail ? ` - ${detail}` : ''}`);
  }
};

// 1. Addresses production collected that are not real addresses.
const realProductionTypos = [
  ['zahraabdelfattah26@gamil.com', 'zahraabdelfattah26@gmail.com'],
  ['shamsaly401@gmai.com', 'shamsaly401@gmail.com'],
  ['amr.esam881@gmail.co', 'amr.esam881@gmail.com'],
  ['ihonnz@3phphjik', null]
];
for (const [address, suggestion] of realProductionTypos) {
  const problem = checkEmailAddress(address);
  check(`refuses ${address}`, problem.status !== 'ok' && problem.status !== 'empty', describeEmailProblem(problem));
  if (suggestion) {
    check(`suggests ${suggestion} for ${address}`, problem.suggestion === suggestion, problem.suggestion || 'no suggestion');
  }
}

// 2. Provider misspellings that must be refused with the right suggestion.
const providerTypos = [
  ['someone@gmail.con', 'someone@gmail.com'],
  ['someone@hotmail.con', 'someone@hotmail.com'],
  ['someone@yahoo.con', 'someone@yahoo.com'],
  ['someone@icloud.con', 'someone@icloud.com'],
  ['someone@gmail.cm', 'someone@gmail.com'],
  ['someone@gmial.com', 'someone@gmail.com'],
  ['someone@hotmail.co', 'someone@hotmail.com'],
  ['someone@yahooo.com', 'someone@yahoo.com'],
  ['someone@outlok.com', 'someone@outlook.com'],
  ['someone@company.con', 'someone@company.com'],
  ['someone@hospital.ner', 'someone@hospital.net']
];
for (const [address, suggestion] of providerTypos) {
  const problem = checkEmailAddress(address);
  check(`refuses ${address}`, problem.status === 'typo', describeEmailProblem(problem));
  check(`suggests ${suggestion} for ${address}`, problem.suggestion === suggestion, problem.suggestion || 'no suggestion');
}

// 2b. Throwaway mailboxes. The address works for minutes and then dies, so an account on one
// can never be reached again. A normal domain that merely ends in the same letters must pass.
const throwaway = [
  'someone@mailinator.com',
  'someone@sub.yopmail.com',
  'someone@10minutemail.com',
  'someone@guerrillamail.com',
  'someone@temp-mail.org'
];
for (const address of throwaway) {
  const problem = checkEmailAddress(address);
  check(`refuses throwaway ${address}`, problem.status === 'disposable', describeEmailProblem(problem));
}
check('accepts notmailinator.com', checkEmailAddress('someone@notmailinator.com').status === 'ok');

// 3. Malformed addresses.
const malformed = [
  ['no-at-sign.example.com', 'at_count'],
  ['two@@example.com', 'at_count'],
  ['a b@gmail.com', 'space'],
  ['.start@gmail.com', 'local_dots'],
  ['end.@gmail.com', 'local_dots'],
  ['double..dot@gmail.com', 'local_dots'],
  ['user@-leading-hyphen.com', 'label'],
  ['user@trailing-hyphen-.com', 'label'],
  ['user@gmail', 'no_tld'],
  ['user@localhost', 'no_tld'],
  ['user@gmail..com', 'domain_dots'],
  ['user@gmail.com.', 'domain_dots'],
  ['user@.gmail.com', 'domain_dots'],
  ['user@123', 'no_tld'],
  ['user@gmail.c', 'tld'],
  ['user@gmail.c0m', 'tld'],
  ['user@sub_domain.com', 'label']
];
for (const [address, reason] of malformed) {
  const problem = checkEmailAddress(address);
  check(`refuses ${address} as ${reason}`, problem.status === 'format' && problem.reason === reason, describeEmailProblem(problem));
}

// 4. Real addresses that must pass, including the domains this platform's own users have.
const legitimate = [
  'saleemlamees6@gmail.com',
  'mustvfva17@gmail.com',
  'mustvfva17+mentorotest1@gmail.com',
  'mustafaelwazan@std.mans.edu.eg',
  'mentoro.eg@gmail.com',
  'user@mail.com',
  'user@proton.me',
  'user@hotmail.co.uk',
  'user@yahoo.co.jp',
  'user@yahoo.fr',
  'user@outlook.com',
  'user@icloud.com',
  'user@sub.domain.co.uk',
  'user@my-clinic.com',
  'first.last@company.tech',
  'o.brien@example.org',
  'user@company.eg',
  'USER@GMAIL.COM',
  'user@example.dev'
];
for (const address of legitimate) {
  const problem = checkEmailAddress(address);
  check(`accepts ${address}`, problem.status === 'ok', describeEmailProblem(problem));
}

// 5. The shape the form relies on.
check('empty input is reported as empty, not malformed', checkEmailAddress('   ').status === 'empty');
check('a value that is not a string does not throw', checkEmailAddress(null).status === 'empty');
check('an address longer than 254 characters is refused', checkEmailAddress(`${'a'.repeat(250)}@gmail.com`).status === 'format');

if (failures) {
  console.log(`\n${failures} check(s) failed.`);
  process.exit(1);
}
console.log('\nAll signup email checks passed.');
