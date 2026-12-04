/** Client-side checks that match storage.service.js `validateUpload` (25 MB cap). */

const MAX_BYTES = 25 * 1024 * 1024;
const DOCUMENTS = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const IMAGES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];

export type UploadKind = 'document' | 'image';

export function fileError(file: File, kind: UploadKind): string | null {
  const allowed = kind === 'document' ? DOCUMENTS : IMAGES;
  if (!file.type || !allowed.includes(file.type)) {
    return kind === 'document'
      ? 'Use a PDF, JPG, or PNG.'
      : 'Use a JPG, PNG, or WEBP image.';
  }
  if (file.size <= 0) return 'That file is empty.';
  if (file.size > MAX_BYTES) return 'File is larger than 25 MB.';
  return null;
}
