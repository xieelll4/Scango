import { buildMultipartBody } from '../../src/utils/multipart';

const { findMultipartFiles, sniffImageType } = require('../../server/index');

// A tiny "JPEG": the real JPEG start bytes, then some data including bytes
// that look like CR/LF and a dash, to be sure nothing is cut or changed.
const jpeg = (fill) => Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 13, 10, 45, 45, 0, 255, fill, fill, 0xff, 0xd9]);

describe('photo upload body built on the phone', () => {
  test('the server finds every page, byte for byte, and sees a JPEG', () => {
    const pages = [jpeg(1), jpeg(2)];
    const { body, contentType } = buildMultipartBody(
      pages.map((bytes, i) => ({ field: 'image', filename: `prescription-page-${i + 1}.jpg`, type: 'image/jpeg', bytes }))
    );

    expect(contentType).toMatch(/^multipart\/form-data; boundary=----PrescriptionReader/);
    const files = findMultipartFiles(Buffer.from(body), contentType, 'image');
    expect(files).toHaveLength(2);
    files.forEach((file, i) => {
      expect(Uint8Array.from(file.data)).toEqual(pages[i]);
      expect(sniffImageType(file.data)).toBe('image/jpeg');
    });
  });

  test('a strange file name cannot break the headers', () => {
    const { body, contentType } = buildMultipartBody([
      { field: 'image', filename: 'a"b\r\nc.jpg', type: 'image/jpeg', bytes: jpeg(3) },
    ]);
    const text = Buffer.from(body).toString('latin1');
    expect(text).toContain('filename="a_b__c.jpg"');
    expect(findMultipartFiles(Buffer.from(body), contentType, 'image')).toHaveLength(1);
  });
});
