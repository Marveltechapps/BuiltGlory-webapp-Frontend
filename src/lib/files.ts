/** Client-side checks that match storage.service.js `validateUpload` (25 MB cap). */

const MAX_BYTES = 25 * 1024 * 1024;
const DOCUMENTS = ['application/pdf', 'image/jpeg', 'image/jpg', 'image/png'];
const IMAGES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const MEDIA = [...IMAGES, 'video/mp4'];

export type UploadKind = 'document' | 'image' | 'media';

const ALLOWED: Record<UploadKind, string[]> = { document: DOCUMENTS, image: IMAGES, media: MEDIA };
const HINT: Record<UploadKind, string> = {
  document: 'Use a PDF, JPG, or PNG.',
  image: 'Use a JPG, PNG, or WEBP image.',
  media: 'Use a JPG, PNG, or WEBP photo, or an MP4 video.',
};

export function fileError(file: File, kind: UploadKind): string | null {
  if (!file.type || !ALLOWED[kind].includes(file.type)) return HINT[kind];
  if (file.size <= 0) return 'That file is empty.';
  if (file.size > MAX_BYTES) return 'File is larger than 25 MB.';
  return null;
}
