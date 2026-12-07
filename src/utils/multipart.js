/**
 * Builds a multipart/form-data upload body by hand.
 *
 * Expo's fetch (the global fetch on iOS/Android since SDK 52+) only accepts
 * real Blob/File parts in FormData and throws "Unsupported FormDataPart
 * implementation" for React Native's { uri, name, type } objects. Sending the
 * bytes ourselves works with every fetch and needs no FormData at all.
 *
 * @param {{ field: string, filename: string, type: string, bytes: Uint8Array }[]} files
 * @returns {{ body: Uint8Array, contentType: string }}
 */
export function buildMultipartBody(files) {
  const boundary = `----PrescriptionReader${Date.now().toString(16)}${Math.random().toString(16).slice(2, 10)}`;
  const chunks = [];
  for (const file of files) {
    const filename = String(file.filename).replace(/["\r\n\\]/g, '_');
    chunks.push(
      ascii(
        `--${boundary}\r\n` +
          `Content-Disposition: form-data; name="${file.field}"; filename="${filename}"\r\n` +
          `Content-Type: ${file.type}\r\n\r\n`
      ),
      file.bytes,
      ascii('\r\n')
    );
  }
  chunks.push(ascii(`--${boundary}--\r\n`));

  const body = new Uint8Array(chunks.reduce((total, chunk) => total + chunk.length, 0));
  let offset = 0;
  for (const chunk of chunks) {
    body.set(chunk, offset);
    offset += chunk.length;
  }
  return { body, contentType: `multipart/form-data; boundary=${boundary}` };
}

/** Header text is plain ASCII, so no TextEncoder is needed. */
function ascii(text) {
  const bytes = new Uint8Array(text.length);
  for (let i = 0; i < text.length; i += 1) bytes[i] = text.charCodeAt(i) & 0x7f;
  return bytes;
}
