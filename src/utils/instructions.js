/**
 * Plain-language directions for the patient, in English or Filipino.
 * Built from the reviewed fields; if the directions can't be read with
 * confidence, the sheet shows them exactly as written instead of guessing.
 */
import { BRAND_CSS, PATIENT_PRIVACY_NOTE, brandHeaderHtml } from './pdfBranding';
import { parseDosesPerDay, parseUnitsPerDose } from './safetyChecks';
import { recordField } from './patients';

const FORMS = {
  en: { tablet: ['tablet', 'tablets'], capsule: ['capsule', 'capsules'], syrup: ['dose', 'doses'], default: ['dose', 'doses'] },
  fil: { tablet: ['tableta', 'tableta'], capsule: ['kapsula', 'kapsula'], syrup: ['dosis', 'dosis'], default: ['dosis', 'dosis'] },
};

// When to take each dose, by doses per day.
const SCHEDULES = {
  1: ['morning'],
  2: ['morning', 'evening'],
  3: ['morning', 'noon', 'evening'],
  4: ['morning', 'noon', 'evening', 'bedtime'],
};

const TEXT = {
  en: {
    title: 'How to take your medicine',
    take: (units, form, times) => `Take ${units} ${form} ${times === 1 ? 'once a day' : `${times} times a day`}`,
    every: (units, form, hours) => `Take ${units} ${form} every ${hours} hours`,
    duration: (days) => ` for ${days} days`,
    asWritten: 'Follow these directions:',
    withFood: 'Take with food.',
    beforeMeal: 'Take before meals.',
    bedtime: 'Take at bedtime.',
    finish: 'Finish all of it, even if you feel better.',
    slots: { morning: 'Morning', noon: 'Noon', evening: 'Evening', bedtime: 'Bedtime' },
    medicine: 'Medicine',
    patient: 'For',
    doctor: 'Prescribed by',
    questions: 'Questions? Ask your pharmacist.',
    pharmacist: 'Pharmacist',
    when: 'When to take it',
  },
  fil: {
    title: 'Paano inumin ang iyong gamot',
    take: (units, form, times) => `Uminom ng ${units} ${form}, ${times === 1 ? 'isang beses sa isang araw' : `${times} beses sa isang araw`}`,
    every: (units, form, hours) => `Uminom ng ${units} ${form} tuwing ${hours} oras`,
    duration: (days) => `, sa loob ng ${days} araw`,
    asWritten: 'Sundin ang mga direksyong ito:',
    withFood: 'Inumin kasabay ng pagkain.',
    beforeMeal: 'Inumin bago kumain.',
    bedtime: 'Inumin bago matulog.',
    finish: 'Ubusin ang lahat, kahit bumuti na ang pakiramdam.',
    slots: { morning: 'Umaga', noon: 'Tanghali', evening: 'Gabi', bedtime: 'Bago matulog' },
    medicine: 'Gamot',
    patient: 'Para kay',
    doctor: 'Inireseta ni',
    questions: 'May tanong? Magtanong sa inyong parmasyutiko.',
    pharmacist: 'Parmasyutiko',
    when: 'Kailan iinumin',
  },
};

const formKey = (form) => {
  const value = String(form || '').toLowerCase();
  if (value.includes('tab') || value.includes('caplet')) return 'tablet';
  if (value.includes('cap')) return 'capsule';
  if (value.includes('syrup') || value.includes('suspension')) return 'syrup';
  return 'default';
};

/** @returns {{ lines: string[], schedule: string[]|null, parsed: boolean }} */
export function buildDirections(record, language = 'en') {
  const lang = TEXT[language] ? language : 'en';
  const words = TEXT[lang];
  const frequency = String(recordField(record, 'frequency') || '');
  const lower = frequency.toLowerCase();
  const doses = parseDosesPerDay(frequency);
  const units = parseUnitsPerDose(frequency);
  const [one, many] = FORMS[lang][formKey(recordField(record, 'dosageForm'))];
  const form = units === 1 ? one : many;
  const every = /(?:every|q)\s*(\d+)\s*(?:h|hr|hrs|hour|hours)\b/.exec(lower);
  const duration = /(?:x|for)\s*(\d+)\s*days?/.exec(lower);

  const lines = [];
  let parsed = false;
  if (every) {
    lines.push(words.every(units, form, Number(every[1])) + (duration ? words.duration(duration[1]) : '') + '.');
    parsed = true;
  } else if (doses) {
    lines.push(words.take(units, form, doses) + (duration ? words.duration(duration[1]) : '') + '.');
    parsed = true;
  }
  if (/with (food|meals?)|after (food|meals?)/.test(lower)) lines.push(words.withFood);
  if (/before (food|meals?|breakfast)/.test(lower)) lines.push(words.beforeMeal);
  if (/bedtime|\bhs\b|at night/.test(lower) && doses === 1) lines.push(words.bedtime);
  if (duration) lines.push(words.finish);

  let schedule = parsed && doses && SCHEDULES[doses] && !every ? SCHEDULES[doses] : null;
  if (schedule && doses === 1 && /bedtime|\bhs\b|at night/.test(lower)) schedule = ['bedtime'];
  return { lines, schedule, parsed, asWritten: frequency };
}

const escapeHtml = (value) =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

/** A large-print, one-page sheet to hand to the patient. */
/**
 * The record for one medicine: the prescription's patient/prescriber with that
 * medicine's fields, so buildDirections() can read it. Duration ("x 7 days") is
 * added to the directions so the sheet can say "for 7 days".
 */
function recordForMedicine(record, med) {
  const directions = [med.frequency, med.duration].filter(Boolean).join(' ');
  const value = (v) => ({ value: v || '', confidence: 100, edited: true });
  return {
    ...record,
    extracted: {
      ...(record?.extracted || {}),
      drugName: value(med.drugName),
      strength: value(med.strength),
      dosageForm: value(med.dosageForm),
      frequency: value(directions),
      quantity: value(med.quantity),
    },
  };
}

/** A large-print sheet to hand to the patient: one section per medicine. */
export function buildInstructionsHtml(record, language = 'en') {
  const lang = TEXT[language] ? language : 'en';
  const words = TEXT[lang];
  const slots = ['morning', 'noon', 'evening', 'bedtime'];
  const icons = { morning: '☀️', noon: '🌤️', evening: '🌙', bedtime: '🛏️' };
  const medicines =
    Array.isArray(record?.medications) && record.medications.length
      ? record.medications.map((med) => recordForMedicine(record, med))
      : [record];

  const medicineHtml = (medRecord, index) => {
    const { lines, schedule, parsed, asWritten } = buildDirections(medRecord, lang);
    const drug = [recordField(medRecord, 'drugName'), recordField(medRecord, 'strength')].filter(Boolean).join(' ');
    return `<section class="medicine">
    <p class="drug">${medicines.length > 1 ? `<span class="num">${index + 1}</span>` : ''}${escapeHtml(drug || '—')}</p>
    ${
      parsed
        ? lines.map((line, i) => `<div class="${i === 0 ? 'direction' : 'extra'}">${escapeHtml(line)}</div>`).join('')
        : `<div class="extra">${escapeHtml(words.asWritten)}</div><div class="asWritten">${escapeHtml(asWritten || '—')}</div>`
    }
    ${
      schedule
        ? `<h2>${escapeHtml(words.when)}</h2><div class="slots">${slots
            .map(
              (slot) =>
                `<div class="slot ${schedule.includes(slot) ? 'on' : ''}"><span class="icon">${icons[slot]}</span>${escapeHtml(words.slots[slot])}</div>`
            )
            .join('')}</div>`
        : ''
    }
  </section>`;
  };

  return `<!DOCTYPE html>
<html lang="${lang === 'fil' ? 'fil' : 'en'}">
<head>
<meta charset="utf-8" />
<title>${escapeHtml(words.title)}</title>
<style>
  @page { size: A5; margin: 12mm; }
  body { font-family: -apple-system, 'Segoe UI', Inter, Roboto, Arial, sans-serif; color: #111; margin: 0; }
  h1 { font-size: 22px; margin: 0 0 14px; color: #1F5BD8; }
  .drug { font-size: 30px; font-weight: 800; margin: 0 0 10px; }
  .num { display: inline-block; min-width: 34px; height: 34px; line-height: 34px; text-align: center; border-radius: 17px; background: #1F5BD8; color: #fff; font-size: 20px; margin-right: 10px; vertical-align: middle; }
  .meta { font-size: 16px; color: #444; margin: 6px 0 18px; }
  .medicine { break-inside: avoid; page-break-inside: avoid; padding-bottom: 18px; margin-bottom: 18px; border-bottom: 1px dashed #ccc; }
  .medicine:last-of-type { border-bottom: 0; }
  .direction { font-size: 24px; font-weight: 700; line-height: 1.35; background: #EEF3FE; border-radius: 14px; padding: 16px 18px; margin-bottom: 10px; }
  .extra { font-size: 19px; margin: 8px 0; }
  .asWritten { font-size: 22px; font-weight: 700; background: #FFF8EB; border-radius: 14px; padding: 14px 16px; }
  h2 { font-size: 16px; text-transform: uppercase; letter-spacing: 1px; color: #555; margin: 18px 0 8px; }
  .slots { display: flex; gap: 8px; }
  .slot { flex: 1; text-align: center; border: 2px solid #E3E6EC; border-radius: 14px; padding: 10px 4px; font-size: 16px; color: #999; }
  .slot.on { border-color: #1F5BD8; background: #1F5BD8; color: #fff; font-weight: 700; }
  .slot .icon { font-size: 26px; display: block; }
  .footer { margin-top: 8px; font-size: 15px; color: #555; border-top: 1px solid #ddd; padding-top: 10px; }
  .sheet-brand { border-bottom: 2px solid #34D07A; padding-bottom: 8px; margin-bottom: 14px; }
  .privacy { margin-top: 10px; font-size: 13px; color: #555; }
  ${BRAND_CSS}
</style>
</head>
<body>
  <div class="sheet-brand">${brandHeaderHtml(lang === 'fil' ? 'Gabay sa pag-inom ng gamot' : 'Medicine instructions', 34)}</div>
  <h1>${escapeHtml(words.title)}</h1>
  <p class="meta">${escapeHtml(words.patient)}: <b>${escapeHtml(recordField(record, 'patientName'))}</b>${
    recordField(record, 'prescriber') ? ` · ${escapeHtml(words.doctor)} ${escapeHtml(recordField(record, 'prescriber'))}` : ''
  }</p>
  ${medicines.map(medicineHtml).join('')}
  <div class="footer">${escapeHtml(words.questions)}${
    record?.confirmedBy ? ` · ${escapeHtml(words.pharmacist)}: ${escapeHtml(record.confirmedBy)}` : ''
  }</div>
  <div class="privacy">🔒 ${escapeHtml(PATIENT_PRIVACY_NOTE[lang] || PATIENT_PRIVACY_NOTE.en)}</div>
</body>
</html>`;
}
