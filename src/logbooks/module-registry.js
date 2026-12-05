/**
 * Central specialty module catalogue.
 * Registration does not grant trainee access; a module appears only through
 * a logbook instance linked to that trainee's specific training enrollment.
 */
import generalSurgery from "../specialties/general-surgery/manifest.js";
import medicalOncology from "../specialties/medical-oncology/manifest.js";
import cardiology from "../specialties/cardiology/manifest.js";
import neurology from "../specialties/neurology/manifest.js";
import pediatrics from "../specialties/pediatrics/manifest.js";
import anesthesiaIcu from "../specialties/anesthesia-icu/manifest.js";
import ophthalmology from "../specialties/ophthalmology/manifest.js";
import orthopedics from "../specialties/orthopedics/manifest.js";
import gastroenterology from "../specialties/gastroenterology/manifest.js";
import obgyn from "../specialties/obgyn/manifest.js";
import ent from "../specialties/ent/manifest.js";
import ophthalmologyStudent from "../specialties/ophthalmology-student/manifest.js";
import ophthalmologyClinical from "../specialties/ophthalmology-clinical/manifest.js";
import infectiousDiseases from "../specialties/infectious-diseases/manifest.js";
import hematology from "../specialties/hematology/manifest.js";
import rheumatology from "../specialties/rheumatology/manifest.js";
import endocrinologyAndDiabetes from "../specialties/endocrinology-and-diabetes/manifest.js";
import pulmonology from "../specialties/pulmonology/manifest.js";
import nephrology from "../specialties/nephrology/manifest.js";
import radiology from "../specialties/radiology/manifest.js";
import psychiatry from "../specialties/psychiatry/manifest.js";
import urology from "../specialties/urology/manifest.js";
import dermatology from "../specialties/dermatology/manifest.js";
import emergencyMedicine from "../specialties/emergency-medicine/manifest.js";
import pediatricSurgery from "../specialties/pediatric-surgery/manifest.js";
import neurosurgery from "../specialties/neurosurgery/manifest.js";
import cardiothoracicSurgery from "../specialties/cardiothoracic-surgery/manifest.js";
import vascularSurgery from "../specialties/vascular-surgery/manifest.js";

const modules = [
  generalSurgery,
  medicalOncology,
  cardiology,
  neurology,
  pediatrics,
  anesthesiaIcu,
  ophthalmology,
  orthopedics,
  gastroenterology,
  obgyn,
  ent,
  ophthalmologyStudent,
  ophthalmologyClinical,
  pediatricSurgery,
  dermatology,
  urology,
  psychiatry,
  radiology,
  nephrology,
  pulmonology,
  endocrinologyAndDiabetes,
  rheumatology,
  hematology,
  infectiousDiseases,
  emergencyMedicine,
  neurosurgery,
  cardiothoracicSurgery,
  vascularSurgery,
];

const byId = new Map(modules.map((module) => [module.id, module]));

if (byId.size !== modules.length) {
  throw new Error("Duplicate specialty module id in central registry.");
}

export function listSpecialtyModules() {
  return [...modules];
}

export function getSpecialtyModule(specialtyId) {
  const module = byId.get(specialtyId);
  if (!module) throw new Error(`Unknown specialty module: ${specialtyId}`);
  return module;
}

export function listAssignableSpecialtyModules() {
  return modules.filter((module) => module.lifecycle === "published");
}
