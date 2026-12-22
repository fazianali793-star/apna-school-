import { getFunctions, httpsCallable } from 'firebase/functions';
import {
  collection,
  doc,
  onSnapshot,
  orderBy,
  query,
} from 'firebase/firestore';
import {
  ref,
  uploadBytesResumable,
  type UploadTaskSnapshot,
} from 'firebase/storage';
import { auth, db, FIREBASE_PROJECT_ID, storage } from './firebase';
import { getHttpFunctionUrl } from './functionsApi';

export const MAX_APK_SIZE_BYTES = 500 * 1024 * 1024;
export const APK_CONTENT_TYPE = 'application/vnd.android.package-archive';

export type ApkReleaseStatus = 'draft' | 'published' | 'unpublished';

export interface ApkRelease {
  id: string;
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  sha256: string;
  releaseNotes: string;
  status: ApkReleaseStatus;
  downloadCount: number;
  uploadedAt: Date | null;
  publishedAt: Date | null;
}

export interface PublicApkRelease {
  releaseId: string;
  versionName: string;
  versionCode: number;
  sizeBytes: number;
  sha256: string;
  releaseNotes: string;
  downloadCount: number;
  publishedAt: string | null;
  downloadUrl: string;
  supportEmail: string | null;
  isLatest: boolean;
  wasUnavailable: boolean;
}

const functions = getFunctions(undefined, 'us-central1');

function toDate(value: unknown): Date | null {
  if (value instanceof Date) return value;
  if (
    value &&
    typeof value === 'object' &&
    'toDate' in value &&
    typeof value.toDate === 'function'
  ) {
    return value.toDate();
  }
  return null;
}

function mapRelease(id: string, value: Record<string, unknown>): ApkRelease {
  const status = value.status;
  return {
    id,
    versionName: typeof value.versionName === 'string' ? value.versionName : '',
    versionCode: typeof value.versionCode === 'number' ? value.versionCode : 0,
    sizeBytes: typeof value.sizeBytes === 'number' ? value.sizeBytes : 0,
    sha256: typeof value.sha256 === 'string' ? value.sha256 : '',
    releaseNotes: typeof value.releaseNotes === 'string' ? value.releaseNotes : '',
    status: status === 'published' || status === 'unpublished' ? status : 'draft',
    downloadCount: typeof value.downloadCount === 'number' ? value.downloadCount : 0,
    uploadedAt: toDate(value.uploadedAt),
    publishedAt: toDate(value.publishedAt),
  };
}

export function subscribeToApkReleases(
  onChange: (releases: ApkRelease[]) => void,
  onError: (error: Error) => void
): () => void {
  return onSnapshot(
    query(collection(db, 'appReleases'), orderBy('uploadedAt', 'desc')),
    (snapshot) => onChange(snapshot.docs.map((item) => mapRelease(item.id, item.data()))),
    (error) => onError(error)
  );
}

export function subscribeToCurrentApkRelease(
  onChange: (releaseId: string | null) => void,
  onError: (error: Error) => void
): () => void {
  return onSnapshot(
    doc(db, 'appDistribution', 'current'),
    (snapshot) => {
      const releaseId = snapshot.exists() ? snapshot.data().releaseId : null;
      onChange(typeof releaseId === 'string' ? releaseId : null);
    },
    (error) => onError(error)
  );
}

export function getOfficialAppOrigin(): string {
  const configuredOrigin = import.meta.env.VITE_PUBLIC_APP_URL?.trim();
  const origin = configuredOrigin || `https://${FIREBASE_PROJECT_ID}.web.app`;
  const parsed = new URL(origin);
  if (
    parsed.protocol !== 'https:' ||
    parsed.username ||
    parsed.password ||
    parsed.search ||
    parsed.hash ||
    parsed.pathname !== '/'
  ) {
    throw new Error('VITE_PUBLIC_APP_URL must be an HTTPS origin without a path or credentials.');
  }
  return parsed.origin;
}

export function getApkDownloadPageUrl(releaseId: string): string {
  const url = new URL('/download', getOfficialAppOrigin());
  url.searchParams.set('release', releaseId);
  return url.toString();
}

export function getApkDownloadApiUrl(releaseId: string): string {
  const functionUrl = getHttpFunctionUrl('downloadApk');
  const url = functionUrl
    ? new URL(functionUrl)
    : new URL('/api/apk-download', getOfficialAppOrigin());
  url.searchParams.set('release', releaseId);
  return url.toString();
}

export function getApkReleaseApiUrl(releaseId?: string): string {
  const functionPath = '/api/apk-release';
  const url = new URL(getHttpFunctionUrl('getApkRelease', functionPath), window.location.origin);
  if (releaseId) url.searchParams.set('release', releaseId);
  return url.toString();
}

export async function uploadApkRelease(
  file: File,
  versionName: string,
  versionCode: number,
  releaseNotes: string,
  onProgress: (progress: number) => void
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in with a Super Admin account before uploading an APK.');
  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(versionName.trim())) {
    throw new Error('Enter a version name using up to 32 letters, numbers, dots, underscores, plus signs, or hyphens.');
  }
  if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2147483647) {
    throw new Error('Version code must be a positive Android version code.');
  }
  if (releaseNotes.length > 2000) {
    throw new Error('Release notes must be 2,000 characters or fewer.');
  }
  if (!file.name.toLowerCase().endsWith('.apk')) {
    throw new Error('Choose a file with the .apk extension.');
  }
  if (file.size === 0 || file.size > MAX_APK_SIZE_BYTES) {
    throw new Error('APK files must be larger than 0 bytes and no larger than 500 MB.');
  }
  if (
    file.type &&
    file.type !== APK_CONTENT_TYPE &&
    file.type !== 'application/zip' &&
    file.type !== 'application/octet-stream'
  ) {
    throw new Error('The selected file does not have a supported APK MIME type.');
  }
  const header = new Uint8Array(await file.slice(0, 4).arrayBuffer());
  if (header.length !== 4 || header[0] !== 0x50 || header[1] !== 0x4b) {
    throw new Error('The selected file is not a valid APK archive.');
  }

  const releaseId = crypto.randomUUID();
  const storageRef = ref(storage, `apkReleases/${releaseId}.apk`);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: APK_CONTENT_TYPE,
    customMetadata: { uploadedByUid: user.uid },
  });
  await new Promise<void>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snapshot: UploadTaskSnapshot) => {
        onProgress(Math.round((snapshot.bytesTransferred / snapshot.totalBytes) * 100));
      },
      reject,
      resolve
    );
  });

  const registerRelease = httpsCallable(functions, 'registerApkRelease');
  await registerRelease({
    releaseId,
    fileName: file.name,
    versionName,
    versionCode,
    releaseNotes,
  });
}

export async function setApkReleasePublished(
  releaseId: string,
  published: boolean
): Promise<void> {
  const updatePublication = httpsCallable(functions, 'setApkReleasePublished');
  await updatePublication({ releaseId, published });
}

export async function deleteApkRelease(releaseId: string): Promise<void> {
  const removeRelease = httpsCallable(functions, 'deleteApkRelease');
  await removeRelease({ releaseId });
}

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  return `${value.toFixed(unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`;
}

export function formatReleaseDate(value: Date | string | null): string {
  if (!value) return 'Not published';
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'Not published';
  return new Intl.DateTimeFormat(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  }).format(date);
}
