import { auth } from './firebase';
import { getHttpFunctionUrl } from './functionsApi';

const HOMEWORK_FILES_ENDPOINT = '/api/homework-files';
const HOMEWORK_SUBMISSIONS_ENDPOINT = '/api/homework-submissions';

async function getAuthorizationHeader(): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to access this homework file.');
  return `Bearer ${await user.getIdToken()}`;
}

function getHomeworkFileEndpoint(homeworkId: string, attachmentUrl: string): string {
  const prefix = `${HOMEWORK_FILES_ENDPOINT}/${encodeURIComponent(homeworkId)}/`;
  const submissionPrefix = `${HOMEWORK_SUBMISSIONS_ENDPOINT}/${encodeURIComponent(homeworkId)}/`;
  if (attachmentUrl.startsWith(submissionPrefix)) {
    return getHttpFunctionUrl('homeworkFile', attachmentUrl);
  }
  const functionPath = attachmentUrl.startsWith(prefix)
    ? attachmentUrl
    : `${prefix}legacy`;
  return getHttpFunctionUrl('homeworkFile', functionPath);
}

async function getResponseMessage(response: Response): Promise<string> {
  const text = await response.text();
  if (!text) return `Homework file request failed (${response.status}).`;

  try {
    const body = JSON.parse(text) as { error?: unknown };
    if (typeof body.error === 'string') return body.error;
  } catch {
    return text.slice(0, 240);
  }

  return text.slice(0, 240);
}

export async function uploadHomeworkAttachment(homeworkId: string, file: File): Promise<string> {
  const endpoint = getHttpFunctionUrl(
    'homeworkFile',
    `${HOMEWORK_FILES_ENDPOINT}/${encodeURIComponent(homeworkId)}`
  );
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: await getAuthorizationHeader(),
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });

  if (!response.ok) throw new Error(await getResponseMessage(response));
  const body = (await response.json()) as { attachmentUrl?: unknown };
  if (typeof body.attachmentUrl !== 'string' || !body.attachmentUrl.startsWith(`${HOMEWORK_FILES_ENDPOINT}/`)) {
    throw new Error('The homework file service returned an invalid attachment reference.');
  }
  return body.attachmentUrl;
}

export async function uploadHomeworkSubmission(homeworkId: string, file: File): Promise<string> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sign in to submit a homework file.');
  const endpoint = getHttpFunctionUrl(
    'homeworkFile',
    `${HOMEWORK_SUBMISSIONS_ENDPOINT}/${encodeURIComponent(homeworkId)}`
  );
  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: await getAuthorizationHeader(),
      'Content-Type': file.type || 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
    },
    body: file,
  });

  if (!response.ok) throw new Error(await getResponseMessage(response));
  const body = (await response.json()) as { submissionUrl?: unknown };
  const expectedPrefix = `${HOMEWORK_SUBMISSIONS_ENDPOINT}/${encodeURIComponent(homeworkId)}/${encodeURIComponent(user.uid)}/`;
  if (typeof body.submissionUrl !== 'string' || !body.submissionUrl.startsWith(expectedPrefix)) {
    throw new Error('The homework submission service returned an invalid file reference.');
  }
  return body.submissionUrl;
}

export async function downloadHomeworkAttachment(homeworkId: string, attachmentUrl: string): Promise<void> {
  const response = await fetch(getHomeworkFileEndpoint(homeworkId, attachmentUrl), {
    headers: { Authorization: await getAuthorizationHeader() },
  });
  if (!response.ok) throw new Error(await getResponseMessage(response));

  const blob = await response.blob();
  const objectUrl = URL.createObjectURL(blob);
  const disposition = response.headers.get('Content-Disposition') || '';
  const fileName = disposition.match(/filename="([^"]+)"/i)?.[1] || 'homework-attachment';
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = fileName;
  anchor.hidden = true;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}
