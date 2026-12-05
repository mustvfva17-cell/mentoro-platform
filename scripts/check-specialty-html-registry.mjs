import assert from 'node:assert/strict';
import { listSpecialtyModules } from '../src/logbooks/module-registry.js';

const modules = listSpecialtyModules();
const ids = modules.map((module) => module.id);
assert.equal(modules.length, 28, 'The central registry must contain twenty-eight specialty modules.');
assert.equal(new Set(ids).size, ids.length, 'Specialty IDs must be unique.');

const htmlModules = modules.filter((module) => module.renderer === 'HTML');
const htmlPaths = htmlModules.map((module) => module.htmlPath);
assert.equal(new Set(htmlPaths).size, htmlPaths.length, 'HTML runtime paths must be unique.');

assert.deepEqual(
  new Set(htmlPaths),
  new Set([
    '/logbooks/general-surgery/index.html',
    '/logbooks/medical-oncology/index.html',
    '/logbooks/cardiology/index.html',
    '/logbooks/neurology/index.html',
    '/logbooks/pediatrics/index.html',
    '/logbooks/anesthesia-icu/index.html',
    '/logbooks/ophthalmology/index.html',
    '/logbooks/orthopedics/index.html',
    '/logbooks/gastroenterology/index.html',
    '/logbooks/obgyn/index.html',
    '/logbooks/ent/index.html',
    '/logbooks/ophthalmology-student/index.html',
    '/logbooks/ophthalmology-clinical/index.html',
    '/logbooks/pediatric-surgery/index.html',
    '/logbooks/dermatology/index.html',
    '/logbooks/urology/index.html',
    '/logbooks/psychiatry/index.html',
    '/logbooks/radiology/index.html',
    '/logbooks/nephrology/index.html',
    '/logbooks/pulmonology/index.html',
    '/logbooks/endocrinology-and-diabetes/index.html',
    '/logbooks/rheumatology/index.html',
    '/logbooks/hematology/index.html',
    '/logbooks/infectious-diseases/index.html',
    '/logbooks/emergency-medicine/index.html',
    '/logbooks/neurosurgery/index.html',
    '/logbooks/cardiothoracic-surgery/index.html',
    '/logbooks/vascular-surgery/index.html'
  ]),
  'Only currently integrated HTML runtime pages may be registered.'
);

for (const module of htmlModules) {
  const routeSlug = module.id === 'anaesthesia-critical-care' ? 'anesthesia-icu' : module.id;
  assert.ok(module.htmlPath.startsWith(`/logbooks/${routeSlug}/`),
    `${module.id} HTML runtime must remain inside its registered public logbook path.`);
  assert.equal(module.supportsMentorReview, true,
    `${module.id} must declare mentor review support explicitly.`);
  assert.equal(module.readOnlyMentorReview, true,
    `${module.id} mentor review must remain read-only.`);
}

const anesthesia = modules.find((module) => module.id === 'anaesthesia-critical-care');
const orthopedics = modules.find((module) => module.id === 'orthopedics');
const gastroenterology = modules.find((module) => module.id === 'gastroenterology');
const obgyn = modules.find((module) => module.id === 'obgyn');
const ent = modules.find((module) => module.id === 'ent');
const ophthalmologyStudent = modules.find((module) => module.id === 'ophthalmology-student');
const neurosurgery = modules.find((module) => module.id === 'neurosurgery');
const cardiothoracicSurgery = modules.find((module) => module.id === 'cardiothoracic-surgery');
const vascularSurgery = modules.find((module) => module.id === 'vascular-surgery');
const ophthalmology = modules.find((module) => module.id === 'ophthalmology');
const ophthalmologyClinical = modules.find((module) => module.id === 'ophthalmology-clinical');
assert.ok(anesthesia, 'Anesthesia & Critical Care must be registered.');
assert.equal(anesthesia.lifecycle, 'draft',
  'Anesthesia & Critical Care must remain draft pending clinical review.');
assert.equal(anesthesia.renderer, 'HTML');
assert.equal(anesthesia.htmlPath, '/logbooks/anesthesia-icu/index.html');
assert.ok(ophthalmology, 'Ophthalmology must be registered.');
assert.equal(ophthalmology.lifecycle, 'draft', 'Ophthalmology must remain draft pending clinical review.');
assert.equal(ophthalmology.renderer, 'HTML');
assert.equal(ophthalmology.htmlPath, '/logbooks/ophthalmology/index.html');
assert.equal(ophthalmology.supportsMentorReview, true);
assert.equal(ophthalmology.readOnlyMentorReview, true);

assert.ok(ophthalmologyClinical, 'Ophthalmology (clinical curriculum) must be registered.');
assert.equal(ophthalmologyClinical.lifecycle, 'draft', 'Ophthalmology (clinical curriculum) must remain draft pending clinical review.');
assert.equal(ophthalmologyClinical.renderer, 'HTML');
assert.equal(ophthalmologyClinical.htmlPath, '/logbooks/ophthalmology-clinical/index.html');
assert.equal(ophthalmologyClinical.supportsMentorReview, true);
assert.equal(ophthalmologyClinical.readOnlyMentorReview, true);

assert.ok(orthopedics, 'Orthopedics must be registered.');
assert.ok(gastroenterology, 'Gastroenterology must be registered.');
assert.ok(obgyn, 'Obstetrics & Gynecology must be registered.');
assert.ok(ent, 'Ear, Nose & Throat must be registered.');
assert.ok(ophthalmologyStudent, 'Ophthalmology (student) must be registered.');
assert.equal(orthopedics.lifecycle, 'draft', 'Orthopedics must remain draft pending clinical review.');
assert.equal(gastroenterology.lifecycle, 'draft', 'Gastroenterology must remain draft pending clinical review.');
assert.equal(obgyn.lifecycle, 'draft', 'Obstetrics & Gynecology must remain draft pending clinical review.');
assert.equal(ent.lifecycle, 'draft', 'Ear, Nose & Throat must remain draft pending clinical review.');
assert.equal(ophthalmologyStudent.lifecycle, 'published', 'Ophthalmology is the single published ophthalmology specialty since the 2026-12-05 merge.');
assert.ok(neurosurgery, 'Neurosurgery must be registered.');
assert.equal(neurosurgery.lifecycle, 'draft', 'Neurosurgery must remain draft pending clinical review.');
assert.equal(neurosurgery.htmlPath, '/logbooks/neurosurgery/index.html');
assert.ok(cardiothoracicSurgery, 'Cardiothoracic Surgery must be registered.');
assert.equal(cardiothoracicSurgery.lifecycle, 'draft', 'Cardiothoracic Surgery must remain draft pending clinical review.');
assert.equal(cardiothoracicSurgery.htmlPath, '/logbooks/cardiothoracic-surgery/index.html');
assert.ok(vascularSurgery, 'Vascular Surgery must be registered.');
assert.equal(vascularSurgery.lifecycle, 'draft', 'Vascular Surgery must remain draft pending clinical review.');
assert.equal(vascularSurgery.htmlPath, '/logbooks/vascular-surgery/index.html');
assert.equal(orthopedics.renderer, 'HTML');
assert.equal(gastroenterology.renderer, 'HTML');
assert.equal(obgyn.renderer, 'HTML');
assert.equal(ent.renderer, 'HTML');
assert.equal(ophthalmologyStudent.renderer, 'HTML');
assert.equal(orthopedics.htmlPath, '/logbooks/orthopedics/index.html');
assert.equal(gastroenterology.htmlPath, '/logbooks/gastroenterology/index.html');
assert.equal(obgyn.htmlPath, '/logbooks/obgyn/index.html');
assert.equal(ent.htmlPath, '/logbooks/ent/index.html');
assert.equal(ophthalmologyStudent.htmlPath, '/logbooks/ophthalmology-student/index.html');
assert.notEqual(ophthalmologyStudent.htmlPath, modules.find((module) => module.id === 'ophthalmology').htmlPath, 'The student logbook must not share the college ophthalmology route.');
assert.equal(orthopedics.supportsMentorReview, true);
assert.equal(gastroenterology.supportsMentorReview, true);
assert.equal(obgyn.supportsMentorReview, true);
assert.equal(ent.supportsMentorReview, true);
assert.equal(ophthalmologyStudent.supportsMentorReview, true);
assert.equal(orthopedics.readOnlyMentorReview, true);
assert.equal(gastroenterology.readOnlyMentorReview, true);
assert.equal(obgyn.readOnlyMentorReview, true);
assert.equal(ent.readOnlyMentorReview, true);
assert.equal(ophthalmologyStudent.readOnlyMentorReview, true);

for (const module of modules.filter((candidate) => candidate.renderer !== 'HTML')) {
  assert.equal(module.htmlPath, undefined,
    `${module.id} must not claim an HTML runtime before one is ported.`);
}

console.log('Specialty registry contract passed: twenty-eight modules, twenty-eight registered HTML runtimes.');
