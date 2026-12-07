import { buildPrescriptionHtml } from '../../src/utils/prescriptionPdf';
import { buildInstructionsHtml } from '../../src/utils/instructions';
import { dataSecurityItems } from '../../src/utils/pdfBranding';

const record = {
  extracted: {
    patientName: { value: 'Juan Dela Cruz', confidence: 90 },
    drugName: { value: 'Amoxicillin', confidence: 90 },
    strength: { value: '500 mg', confidence: 90 },
    dosageForm: { value: 'Capsule', confidence: 90 },
    frequency: { value: '1 cap three times a day', confidence: 90 },
  },
};

test('summary PDF has the logo, the app name and a data security section', async () => {
  const html = await buildPrescriptionHtml(record, { includeImages: false });
  expect(html).toContain('<svg');
  expect(html).toContain('aria-label="Prescription Reader logo"');
  expect(html).toContain('class="pr-name">Prescription Reader<');
  expect(html).toContain('Data security');
  expect(html).toContain('How this information is protected');
});

test('patient sheet has the logo and a privacy line in the chosen language', () => {
  expect(buildInstructionsHtml(record, 'en')).toContain('Your health information is private');
  const fil = buildInstructionsHtml(record, 'fil');
  expect(fil).toContain('Pribado ang iyong impormasyong pangkalusugan');
  expect(fil).toContain('Prescription Reader');
});

test('security text is honest about the platform and who read the photo', () => {
  const text = (options) => dataSecurityItems(options).map((item) => item.text).join(' ');
  expect(text({ platform: 'web' })).toMatch(/NOT encrypted/);
  expect(text({ platform: 'android' })).toMatch(/encrypted \(XChaCha20-Poly1305\)/);
  expect(text({ platform: 'ios' })).not.toMatch(/NOT encrypted/);
  expect(text({ platform: 'android' })).toMatch(/not uploaded anywhere/);
  expect(text({ platform: 'android', provider: 'gemini' })).toMatch(/read by Google Gemini AI.*free tier/);
});
