const { createHash, randomUUID } = require('node:crypto');
const { once } = require('node:events');
const { getApp, getApps, initializeApp } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const { FieldValue, Timestamp, getFirestore } = require('firebase-admin/firestore');
const { getStorage } = require('firebase-admin/storage');
const { HttpsError, onCall, onRequest } = require('firebase-functions/v2/https');
const { defineSecret } = require('firebase-functions/params');
const { GoogleGenAI } = require('@google/genai');

const REGION = 'us-central1';
const DATABASE_ID = process.env.FIRESTORE_DATABASE_ID || 'ai-studio-apnaschool-0e127bcd-a027-48b1-890c-b173e60fabea';
const APK_CONTENT_TYPE = 'application/vnd.android.package-archive';
const MAX_APK_SIZE_BYTES = 500 * 1024 * 1024;
const MAX_HOMEWORK_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');
const HOMEWORK_FILES_ENDPOINT = '/api/homework-files';
const HOMEWORK_FILE_TYPES = new Map([
  ['pdf', 'application/pdf'],
  ['png', 'image/png'],
  ['jpg', 'image/jpeg'],
  ['jpeg', 'image/jpeg'],
  ['webp', 'image/webp'],
  ['doc', 'application/msword'],
  ['docx', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
]);
const DEFAULT_STORAGE_BUCKET = 'effective-quanta-r91ww.firebasestorage.app';
const BOOTSTRAPPED_SUPER_ADMINS = new Set([
  ...(process.env.SUPER_ADMIN_BOOTSTRAP_EMAILS || '')
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean),
  'fazianali793@gmail.com',
  'adilzafar4166@gmail.com',
  'fa7289480@gmail.com',
]);
const runtimeFirebaseConfig = JSON.parse(process.env.FIREBASE_CONFIG || '{}');
const app = getApps().length
  ? getApp()
  : initializeApp({
      projectId: runtimeFirebaseConfig.projectId || process.env.GCLOUD_PROJECT || 'effective-quanta-r91ww',
      storageBucket: runtimeFirebaseConfig.storageBucket || DEFAULT_STORAGE_BUCKET,
    });
const db = getFirestore(app, DATABASE_ID);
const bucket = getStorage(app).bucket(
  process.env.FIREBASE_STORAGE_BUCKET || app.options.storageBucket || DEFAULT_STORAGE_BUCKET
);

function isValidReleaseId(value) {
  return typeof value === 'string' && /^[a-f0-9-]{36}$/i.test(value);
}

async function requireSuperAdmin(request) {
  if (!request.auth) {
    throw new HttpsError('unauthenticated', 'Sign in with a Super Admin account.');
  }
  const email = String(request.auth.token.email || '').trim().toLowerCase();
  if (request.auth.token.email_verified !== true) {
    throw new HttpsError('permission-denied', 'Verify your Super Admin email before managing releases.');
  }
  if (request.auth.token.superAdmin === true) {
    return;
  }
  const userSnapshot = await db.doc(`users/${request.auth.uid}`).get();
  const profile = userSnapshot.data();
  const profileIsAdmin =
    profile &&
    profile.role === 'SUPER_ADMIN' &&
    profile.status === 'Active' &&
    profile.active !== false;
  if (!profileIsAdmin && !BOOTSTRAPPED_SUPER_ADMINS.has(email)) {
    throw new HttpsError('permission-denied', 'Only active Super Admin accounts can manage APK releases.');
  }
  const auth = getAuth(app);
  const user = await auth.getUser(request.auth.uid);
  await auth.setCustomUserClaims(request.auth.uid, {
    ...(user.customClaims || {}),
    superAdmin: true,
    role: 'SUPER_ADMIN',
  });
}

exports.syncSuperAdminClaim = onCall({ region: REGION }, async (request) => {
  await requireSuperAdmin(request);
  return { ok: true, superAdmin: true };
});

function validateReleaseDetails(data) {
  const versionName = typeof data.versionName === 'string' ? data.versionName.trim() : '';
  const versionCode = data.versionCode;
  const fileName = typeof data.fileName === 'string' ? data.fileName.trim() : '';
  const releaseNotes = typeof data.releaseNotes === 'string' ? data.releaseNotes.trim() : '';

  if (!/^[A-Za-z0-9][A-Za-z0-9._+-]{0,31}$/.test(versionName)) {
    throw new HttpsError('invalid-argument', 'Enter a version name up to 32 letters, numbers, dots, or hyphens.');
  }
  if (!Number.isSafeInteger(versionCode) || versionCode < 1 || versionCode > 2147483647) {
    throw new HttpsError('invalid-argument', 'Version code must be a positive Android version code.');
  }
  if (!/^[A-Za-z0-9._ -]{1,120}\.apk$/i.test(fileName)) {
    throw new HttpsError('invalid-argument', 'The uploaded file must have a valid APK filename.');
  }
  if (releaseNotes.length > 2000) {
    throw new HttpsError('invalid-argument', 'Release notes must be 2,000 characters or fewer.');
  }
  return { versionName, versionCode, fileName, releaseNotes };
}

async function calculateApkSha256(file) {
  const hash = createHash('sha256');
  let firstBytes = Buffer.alloc(0);
  const stream = file.createReadStream();
  try {
    for await (const chunk of stream) {
      if (firstBytes.length < 4) {
        firstBytes = Buffer.concat([firstBytes, chunk.subarray(0, 4 - firstBytes.length)]);
      }
      hash.update(chunk);
    }
  } catch (error) {
    console.error('Unable to read uploaded APK for validation.', error);
    throw new HttpsError('internal', 'The uploaded APK could not be verified.');
  }
  if (firstBytes.length !== 4 || firstBytes[0] !== 0x50 || firstBytes[1] !== 0x4b) {
    throw new HttpsError('invalid-argument', 'The uploaded file is not a valid APK archive.');
  }
  return hash.digest('hex');
}

exports.registerApkRelease = onCall({ region: REGION, timeoutSeconds: 540, memory: '1GiB' }, async (request) => {
  await requireSuperAdmin(request);
  const data = request.data || {};
  const { versionName, versionCode, fileName, releaseNotes } = validateReleaseDetails(data);
  const releaseId = data.releaseId;
  if (!isValidReleaseId(releaseId)) {
    throw new HttpsError('invalid-argument', 'Release identifier is invalid.');
  }

  const storagePath = `apkReleases/${releaseId}.apk`;
  const file = bucket.file(storagePath);
  const [metadata] = await file.getMetadata().catch((error) => {
    console.error('APK upload metadata lookup failed.', error);
    throw new HttpsError('not-found', 'Upload the APK before registering this release.');
  });
  const sizeBytes = Number(metadata.size);
  if (
    !Number.isSafeInteger(sizeBytes) ||
    sizeBytes <= 0 ||
    sizeBytes > MAX_APK_SIZE_BYTES ||
    metadata.contentType !== APK_CONTENT_TYPE ||
    metadata.metadata?.uploadedByUid !== request.auth.uid
  ) {
    throw new HttpsError('failed-precondition', 'The uploaded APK failed file size, MIME type, or ownership validation.');
  }

  const sha256 = await calculateApkSha256(file);
  const uploadedDate = metadata.timeCreated ? new Date(metadata.timeCreated) : new Date();
  const uploadedAt = Number.isNaN(uploadedDate.getTime()) ? Timestamp.now() : Timestamp.fromDate(uploadedDate);
  const releaseRef = db.collection('appReleases').doc(releaseId);
  const releaseFileRef = db.collection('appReleaseFiles').doc(releaseId);
  const duplicateVersionQuery = db
    .collection('appReleases')
    .where('versionCode', '==', versionCode)
    .limit(1);
  await db.runTransaction(async (transaction) => {
    const [duplicateVersion, existingRelease, existingFile] = await Promise.all([
      transaction.get(duplicateVersionQuery),
      transaction.get(releaseRef),
      transaction.get(releaseFileRef),
    ]);
    if (!duplicateVersion.empty) {
      throw new HttpsError('already-exists', 'That Android version code already belongs to a release.');
    }
    if (existingRelease.exists || existingFile.exists) {
      throw new HttpsError('already-exists', 'This release was already registered.');
    }
    transaction.create(releaseRef, {
      versionName,
      versionCode,
      sizeBytes,
      sha256,
      releaseNotes,
      status: 'draft',
      downloadCount: 0,
      uploadedAt,
      publishedAt: null,
    });
    transaction.create(releaseFileRef, {
      fileName,
      uploadedByUid: request.auth.uid,
      storagePath,
    });
  }).catch((error) => {
    if (error instanceof HttpsError) throw error;
    if (error.code === 6 || error.code === 'already-exists') {
      throw new HttpsError('already-exists', 'This release was already registered.');
    }
    console.error('APK release metadata could not be saved.', error);
    throw new HttpsError('internal', 'The release metadata could not be saved.');
  });

  return { releaseId, sha256, sizeBytes };
});

exports.setApkReleasePublished = onCall({ region: REGION }, async (request) => {
  await requireSuperAdmin(request);
  const { releaseId, published } = request.data || {};
  if (!isValidReleaseId(releaseId) || typeof published !== 'boolean') {
    throw new HttpsError('invalid-argument', 'Release identifier or publication state is invalid.');
  }

  const releaseRef = db.collection('appReleases').doc(releaseId);
  const releaseFileRef = db.collection('appReleaseFiles').doc(releaseId);
  const currentRef = db.doc('appDistribution/current');
  let verifiedStoragePath;
  if (published) {
    const [releaseSnapshot, releaseFileSnapshot] = await Promise.all([
      releaseRef.get(),
      releaseFileRef.get(),
    ]);
    if (!releaseSnapshot.exists) throw new HttpsError('not-found', 'APK release was not found.');
    const release = releaseSnapshot.data();
    const releaseFile = releaseFileSnapshot.data();
    if (
      !releaseFileSnapshot.exists ||
      typeof releaseFile.storagePath !== 'string' ||
      typeof release.sizeBytes !== 'number' ||
      typeof release.sha256 !== 'string'
    ) {
      throw new HttpsError('failed-precondition', 'This release is missing verified APK metadata.');
    }
    verifiedStoragePath = releaseFile.storagePath;
    const [metadata] = await bucket.file(verifiedStoragePath).getMetadata().catch((error) => {
      console.error(`Unable to verify APK storage for release ${releaseId}.`, error);
      throw new HttpsError('failed-precondition', 'The APK file is unavailable and cannot be published.');
    });
    if (
      Number(metadata.size) !== release.sizeBytes ||
      metadata.contentType !== APK_CONTENT_TYPE
    ) {
      throw new HttpsError('failed-precondition', 'The APK file no longer matches its verified release metadata.');
    }
  }
  const publishedQuery = db.collection('appReleases').where('status', '==', 'published');
  await db.runTransaction(async (transaction) => {
    const [releaseSnapshot, currentSnapshot, publishedSnapshot, releaseFileSnapshot] = await Promise.all([
      transaction.get(releaseRef),
      transaction.get(currentRef),
      transaction.get(publishedQuery),
      transaction.get(releaseFileRef),
    ]);
    if (!releaseSnapshot.exists) throw new HttpsError('not-found', 'APK release was not found.');
    const currentReleaseId = currentSnapshot.exists ? currentSnapshot.data().releaseId : null;

    if (published) {
      if (
        !releaseFileSnapshot.exists ||
        releaseFileSnapshot.data().storagePath !== verifiedStoragePath ||
        !releaseSnapshot.data().sha256 ||
        !releaseSnapshot.data().sizeBytes
      ) {
        throw new HttpsError('failed-precondition', 'This release is missing verified APK metadata.');
      }
      transaction.update(releaseRef, {
        status: 'published',
        publishedAt: FieldValue.serverTimestamp(),
      });
      transaction.set(currentRef, {
        releaseId,
        updatedAt: FieldValue.serverTimestamp(),
      });
      return;
    }

    if (releaseSnapshot.data().status !== 'published') {
      throw new HttpsError('failed-precondition', 'Only a published release can be unpublished.');
    }
    transaction.update(releaseRef, { status: 'unpublished' });
    if (currentReleaseId === releaseId) {
      const candidates = publishedSnapshot.docs
        .filter((snapshot) => snapshot.id !== releaseId)
        .sort((left, right) => {
          const leftDate = left.data().publishedAt?.toMillis?.() || 0;
          const rightDate = right.data().publishedAt?.toMillis?.() || 0;
          return rightDate - leftDate;
        });
      const latest = candidates[0];
      if (latest) {
        transaction.set(currentRef, {
          releaseId: latest.id,
          updatedAt: FieldValue.serverTimestamp(),
        });
      } else {
        transaction.delete(currentRef);
      }
    }
  });
  return { ok: true };
});

exports.deleteApkRelease = onCall({ region: REGION }, async (request) => {
  await requireSuperAdmin(request);
  const { releaseId } = request.data || {};
  if (!isValidReleaseId(releaseId)) {
    throw new HttpsError('invalid-argument', 'Release identifier is invalid.');
  }
  const releaseRef = db.collection('appReleases').doc(releaseId);
  const releaseFileRef = db.collection('appReleaseFiles').doc(releaseId);
  const currentRef = db.doc('appDistribution/current');
  let storagePath;
  await db.runTransaction(async (transaction) => {
    const [releaseSnapshot, currentSnapshot, releaseFileSnapshot] = await Promise.all([
      transaction.get(releaseRef),
      transaction.get(currentRef),
      transaction.get(releaseFileRef),
    ]);
    if (!releaseSnapshot.exists) throw new HttpsError('not-found', 'APK release was not found.');
    if (currentSnapshot.exists && currentSnapshot.data().releaseId === releaseId) {
      throw new HttpsError('failed-precondition', 'Unpublish the current APK before removing it.');
    }
    if (!releaseFileSnapshot.exists) {
      throw new HttpsError('failed-precondition', 'Private APK file metadata is missing.');
    }
    storagePath = releaseFileSnapshot.data().storagePath;
    transaction.delete(releaseRef);
    transaction.delete(releaseFileRef);
  });
  if (storagePath) {
    await bucket.file(storagePath).delete({ ignoreNotFound: true }).catch((error) => {
      console.error(`Unable to remove APK storage object for release ${releaseId}.`, error);
      throw new HttpsError('internal', 'Release metadata was removed, but the APK file could not be removed.');
    });
  }
  return { ok: true };
});

function validHomeworkId(value) {
  return typeof value === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(value);
}

function isStudentAssignedToHomework(profile, homework) {
  return Boolean(
    profile &&
    profile.role === 'STUDENT' &&
    typeof profile.schoolId === 'string' &&
    profile.schoolId.length > 0 &&
    profile.schoolId === homework?.schoolId &&
    typeof profile.className === 'string' &&
    profile.className.trim().length > 0 &&
    typeof homework?.className === 'string' &&
    homework.className.trim().length > 0 &&
    profile.className === homework.className
  );
}

function isHomeworkSuperAdmin(decodedToken, profile) {
  const email = String(decodedToken.email || '').trim().toLowerCase();
  if (decodedToken.email_verified === true && BOOTSTRAPPED_SUPER_ADMINS.has(email)) return true;
  return Boolean(
    profile &&
    profile.status === 'Active' &&
    profile.active !== false &&
    (decodedToken.superAdmin === true || profile.role === 'SUPER_ADMIN')
  );
}

async function authenticateHomeworkRequest(request, response) {
  const authorization = request.get('authorization') || '';
  const match = authorization.match(/^Bearer ([^\s]+)$/i);
  if (!match) {
    response.status(401).json({ error: 'Sign in to access homework files.' });
    return null;
  }

  let decodedToken;
  try {
    decodedToken = await getAuth(app).verifyIdToken(match[1]);
  } catch {
    response.status(401).json({ error: 'Your session is invalid or expired. Sign in again.' });
    return null;
  }

  const profileSnapshot = await db.doc(`users/${decodedToken.uid}`).get();
  const profile = profileSnapshot.exists ? profileSnapshot.data() : null;
  const isSuperAdmin = isHomeworkSuperAdmin(decodedToken, profile);
  if (!profile && !isSuperAdmin) {
    response.status(403).json({ error: 'An active school profile is required to access homework files.' });
    return null;
  }
  if (
    profile &&
    (profile.status !== 'Active' || profile.active === false) &&
    !isSuperAdmin
  ) {
    response.status(403).json({ error: 'This account is not active.' });
    return null;
  }

  return { uid: decodedToken.uid, profile, isSuperAdmin };
}

function extractLegacyHomeworkStoragePath(downloadUrl) {
  if (typeof downloadUrl !== 'string') return null;
  let parsed;
  try {
    parsed = new URL(downloadUrl);
  } catch {
    return null;
  }

  if (parsed.hostname === 'firebasestorage.googleapis.com' || parsed.hostname === '127.0.0.1') {
    const objectMatch = parsed.pathname.match(/\/o\/([^/]+)$/);
    if (!objectMatch) return null;
    try {
      return decodeURIComponent(objectMatch[1]);
    } catch {
      return null;
    }
  }

  if (parsed.hostname === 'storage.googleapis.com') {
    const segments = parsed.pathname.split('/').filter(Boolean);
    if (segments.length < 2 || segments[0] !== bucket.name) return null;
    return segments.slice(1).map(decodeURIComponent).join('/');
  }

  return null;
}

exports.homeworkFile = onRequest(
  { region: REGION, maxInstances: 20, memory: '512MiB', timeoutSeconds: 120, cors: true },
  async (request, response) => {
    response.set('Cache-Control', 'private, no-store');
    response.set('X-Content-Type-Options', 'nosniff');
    response.set('Referrer-Policy', 'no-referrer');

    const route = request.path.match(
      /^\/api\/(homework-files|homework-submissions)\/([^/]+)(?:\/([^/]+)(?:\/([^/]+))?)?\/?$/
    );
    if (!route) {
      response.status(404).json({ error: 'Homework file endpoint not found.' });
      return;
    }

    const isSubmissionEndpoint = route[1] === 'homework-submissions';
    let homeworkId;
    let routePart;
    let fileName;
    let submissionUid;
    try {
      homeworkId = decodeURIComponent(route[2]);
      routePart = route[3] ? decodeURIComponent(route[3]) : '';
      fileName = route[4] ? decodeURIComponent(route[4]) : '';
      submissionUid = isSubmissionEndpoint ? routePart : '';
    } catch {
      response.status(400).json({ error: 'The homework file path is invalid.' });
      return;
    }
    if (!validHomeworkId(homeworkId)) {
      response.status(400).json({ error: 'The homework identifier is invalid.' });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'POST') {
      response.set('Allow', 'GET, POST');
      response.status(405).json({ error: 'Method not allowed.' });
      return;
    }

    try {
      const actor = await authenticateHomeworkRequest(request, response);
      if (!actor) return;

      if (request.method === 'POST') {
        if (routePart || fileName) {
          response.status(400).json({ error: 'The homework upload path is invalid.' });
          return;
        }
        const contentLength = Number(request.get('content-length') || 0);
        if (contentLength > MAX_HOMEWORK_FILE_SIZE_BYTES) {
          response.status(413).json({ error: 'Homework attachments must be 5 MB or smaller.' });
          return;
        }

        const schoolId = actor.profile && actor.profile.schoolId;
        const canUpload = typeof schoolId === 'string' && schoolId.length > 0 && (
          isSubmissionEndpoint
            ? actor.profile.role === 'STUDENT'
            : ['PRINCIPAL', 'TEACHER'].includes(actor.profile.role)
        );
        if (!canUpload) {
          response.status(403).json({
            error: isSubmissionEndpoint
              ? 'Only active students can submit homework files.'
              : 'Only an active school educator can upload homework attachments.',
          });
          return;
        }

        let submissionHomework;
        if (isSubmissionEndpoint) {
          if (typeof actor.profile.id !== 'string' || typeof actor.profile.className !== 'string') {
            response.status(403).json({ error: 'The student class assignment could not be verified.' });
            return;
          }
          const submissionHomeworkSnapshot = await db.doc(`homework/${homeworkId}`).get();
          submissionHomework = submissionHomeworkSnapshot.data();
          if (
            !submissionHomeworkSnapshot.exists ||
            !isStudentAssignedToHomework(actor.profile, submissionHomework)
          ) {
            response.status(403).json({ error: 'This homework is not assigned to your class.' });
            return;
          }
        }

        const schoolSnapshot = await db.doc(`schools/${schoolId}`).get();
        if (!schoolSnapshot.exists) {
          response.status(403).json({ error: 'The educator school could not be verified.' });
          return;
        }

        let originalName;
        try {
          originalName = decodeURIComponent(request.get('x-file-name') || '');
        } catch {
          response.status(400).json({ error: 'The file name is invalid.' });
          return;
        }
        const safeOriginalName = originalName
          .split(/[\\/]/)
          .pop()
          .replace(/[^A-Za-z0-9._-]/g, '_')
          .slice(0, 100);
        const extension = safeOriginalName.split('.').pop().toLowerCase();
        const expectedType = HOMEWORK_FILE_TYPES.get(extension);
        const declaredType = String(request.get('content-type') || '').split(';')[0].trim().toLowerCase();
        const normalizedType = declaredType === 'application/octet-stream' ? expectedType : declaredType;
        if (!expectedType || normalizedType !== expectedType) {
          response.status(415).json({ error: 'Supported attachment types are PDF, PNG, JPG, WEBP, DOC, and DOCX.' });
          return;
        }

        const fileBytes = request.rawBody;
        if (!Buffer.isBuffer(fileBytes) || fileBytes.length === 0) {
          response.status(400).json({ error: 'Choose a non-empty homework attachment.' });
          return;
        }
        if (fileBytes.length > MAX_HOMEWORK_FILE_SIZE_BYTES) {
          response.status(413).json({ error: 'Homework attachments must be 5 MB or smaller.' });
          return;
        }

        const storedName = `${randomUUID()}-${safeOriginalName}`;
        const storagePath = isSubmissionEndpoint
          ? `schools/${schoolId}/homework/${homeworkId}/submissions/${actor.uid}/${storedName}`
          : `schools/${schoolId}/homework/${homeworkId}/${storedName}`;
        await bucket.file(storagePath).save(fileBytes, {
          resumable: false,
          metadata: {
            contentType: expectedType,
            metadata: {
              schoolId,
              homeworkId,
              uploadedByUid: actor.uid,
              originalName: safeOriginalName,
            },
          },
        });

        if (isSubmissionEndpoint) {
          const submissionUrl = `/api/homework-submissions/${encodeURIComponent(homeworkId)}/${encodeURIComponent(actor.uid)}/${encodeURIComponent(storedName)}`;
          try {
            await db.doc(`homework/${homeworkId}/submissions/${actor.uid}`).set(
              {
                studentUid: actor.uid,
                studentId: actor.profile.id,
                schoolId,
                completed: true,
                submittedAt: FieldValue.serverTimestamp(),
                attachmentUrl: submissionUrl,
                feedback: FieldValue.delete(),
                reviewedByUid: FieldValue.delete(),
                reviewedAt: FieldValue.delete(),
              },
              { merge: true }
            );
          } catch (error) {
            try {
              await bucket.file(storagePath).delete();
            } catch (cleanupError) {
              console.error(`Unable to remove orphaned homework submission file for ${homeworkId}.`, cleanupError);
            }
            throw error;
          }
          response.status(201).json({ submissionUrl });
          return;
        }

        response.status(201).json({
          attachmentUrl: `${HOMEWORK_FILES_ENDPOINT}/${encodeURIComponent(homeworkId)}/${encodeURIComponent(storedName)}`,
        });
        return;
      }

      if (isSubmissionEndpoint && (
        !submissionUid ||
        !/^[A-Za-z0-9_-]{1,128}$/.test(submissionUid) ||
        !fileName ||
        !/^[A-Za-z0-9._-]{1,180}$/.test(fileName)
      )) {
        response.status(400).json({ error: 'The homework submission reference is invalid.' });
        return;
      }
      if (!isSubmissionEndpoint && (!routePart || (routePart !== 'legacy' && !/^[A-Za-z0-9._-]{1,180}$/.test(routePart)))) {
        response.status(400).json({ error: 'The homework attachment reference is invalid.' });
        return;
      }

      const homeworkSnapshot = await db.doc(`homework/${homeworkId}`).get();
      if (!homeworkSnapshot.exists) {
        response.status(404).json({ error: 'Homework assignment was not found.' });
        return;
      }
      const homework = homeworkSnapshot.data();
      const schoolId = homework.schoolId;
      if (
        typeof schoolId !== 'string' ||
        (!actor.isSuperAdmin && actor.profile.schoolId !== schoolId)
      ) {
        response.status(403).json({ error: 'You do not have access to this school homework.' });
        return;
      }
      if (
        !actor.isSuperAdmin &&
        actor.profile?.role === 'STUDENT' &&
        !isStudentAssignedToHomework(actor.profile, homework)
      ) {
        response.status(403).json({ error: 'This homework is not assigned to your class.' });
        return;
      }

      let storagePath;
      if (isSubmissionEndpoint) {
        const submissionSnapshot = await db.doc(`homework/${homeworkId}/submissions/${submissionUid}`).get();
        const expectedUrl = `/api/homework-submissions/${encodeURIComponent(homeworkId)}/${encodeURIComponent(submissionUid)}/${encodeURIComponent(fileName)}`;
        const isStudentOwner = actor.uid === submissionUid && actor.profile?.role === 'STUDENT';
        const isSchoolEducator =
          actor.profile &&
          ['PRINCIPAL', 'TEACHER'].includes(actor.profile.role) &&
          actor.profile.schoolId === schoolId;
        if (
          !submissionSnapshot.exists ||
          submissionSnapshot.data().attachmentUrl !== expectedUrl ||
          (!actor.isSuperAdmin && !isStudentOwner && !isSchoolEducator)
        ) {
          response.status(403).json({ error: 'You do not have access to this homework submission.' });
          return;
        }
        storagePath = `schools/${schoolId}/homework/${homeworkId}/submissions/${submissionUid}/${fileName}`;
      } else if (routePart === 'legacy') {
        if (typeof homework.attachmentUrl !== 'string' || !homework.attachmentUrl) {
          response.status(404).json({ error: 'This homework has no attachment.' });
          return;
        }
        storagePath = extractLegacyHomeworkStoragePath(homework.attachmentUrl);
        if (!storagePath || !storagePath.startsWith(`schools/${schoolId}/homework/${homeworkId}/`)) {
          response.status(404).json({ error: 'The stored homework attachment reference is invalid.' });
          return;
        }
      } else {
        const expectedUrl = `${HOMEWORK_FILES_ENDPOINT}/${encodeURIComponent(homeworkId)}/${encodeURIComponent(routePart)}`;
        if (homework.attachmentUrl !== expectedUrl) {
          response.status(404).json({ error: 'This file is not attached to the homework assignment.' });
          return;
        }
        storagePath = `schools/${schoolId}/homework/${homeworkId}/${routePart}`;
      }

      const file = bucket.file(storagePath);
      let metadata;
      try {
        [metadata] = await file.getMetadata();
      } catch (error) {
        if (error.code === 404 || error.code === 'storage/object-not-found') {
          response.status(404).json({ error: 'The homework attachment is no longer available.' });
          return;
        }
        throw error;
      }

      if (metadata.size && Number(metadata.size) > MAX_HOMEWORK_FILE_SIZE_BYTES) {
        response.status(413).json({ error: 'The homework attachment exceeds the supported download size.' });
        return;
      }
      response.set('Content-Type', metadata.contentType || 'application/octet-stream');
      response.set('Content-Disposition', `attachment; filename="${storagePath.split('/').pop().replace(/[^A-Za-z0-9._-]/g, '_')}"`);
      if (metadata.size) response.set('Content-Length', String(metadata.size));
      const stream = file.createReadStream();
      stream.on('error', (error) => {
        console.error(`Homework attachment stream failed for ${homeworkId}.`, error);
        if (!response.headersSent) response.status(503).json({ error: 'The homework attachment is temporarily unavailable.' });
        else response.destroy(error);
      });
      stream.pipe(response);
    } catch (error) {
      console.error('Homework file request failed.', error);
      if (!response.headersSent) response.status(500).json({ error: 'The homework file request could not be completed.' });
      else if (!response.writableEnded) response.destroy(error);
    }
  }
);

function readPaperText(value, field, maxLength) {
  if (typeof value !== 'string') {
    throw new HttpsError('invalid-argument', `${field} is required.`);
  }
  const text = value.trim();
  if (text.length < 2 || text.length > maxLength) {
    throw new HttpsError('invalid-argument', `${field} must be between 2 and ${maxLength} characters.`);
  }
  return text;
}

function validateGeneratedQuestions(value, requestedCount, totalMarks) {
  if (!Array.isArray(value) || value.length !== requestedCount) {
    throw new HttpsError('failed-precondition', 'The generated paper did not contain the requested number of questions.');
  }
  const questions = value.map((question, index) => {
    if (!question || typeof question !== 'object') {
      throw new HttpsError('failed-precondition', 'The generated paper contains an invalid question.');
    }
    const prompt = typeof question.prompt === 'string' ? question.prompt.trim() : '';
    const answer = typeof question.answer === 'string' ? question.answer.trim() : '';
    const marks = question.marks;
    if (!prompt || prompt.length > 1000 || !answer || answer.length > 1000) {
      throw new HttpsError('failed-precondition', 'A generated question or answer is missing or too long.');
    }
    if (!Number.isSafeInteger(marks) || marks < 1 || marks > totalMarks) {
      throw new HttpsError('failed-precondition', 'A generated question has invalid marks.');
    }
    return { number: index + 1, prompt, answer, marks };
  });
  if (questions.reduce((sum, question) => sum + question.marks, 0) !== totalMarks) {
    throw new HttpsError('failed-precondition', 'Generated question marks do not add up to the requested total.');
  }
  return questions;
}

exports.generateQuestionPaper = onCall(
  { region: REGION, timeoutSeconds: 120, memory: '512MiB', secrets: [GEMINI_API_KEY] },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError('unauthenticated', 'Sign in as a teacher to generate a question paper.');
    }

    const profileSnapshot = await db.doc(`users/${request.auth.uid}`).get();
    const profile = profileSnapshot.data();
    if (
      !profileSnapshot.exists ||
      profile.role !== 'TEACHER' ||
      profile.status !== 'Active' ||
      profile.active === false ||
      typeof profile.schoolId !== 'string'
    ) {
      throw new HttpsError('permission-denied', 'Only active teachers can generate question papers.');
    }

    const input = request.data || {};
    const className = readPaperText(input.className, 'Class', 64);
    const subject = readPaperText(input.subject, 'Subject', 80);
    const topics = readPaperText(input.topics, 'Topics', 500);
    const difficulty = input.difficulty;
    const questionCount = input.questionCount;
    const totalMarks = input.totalMarks;
    const durationMinutes = input.durationMinutes;
    if (!['Easy', 'Moderate', 'Challenging'].includes(difficulty)) {
      throw new HttpsError('invalid-argument', 'Choose Easy, Moderate, or Challenging difficulty.');
    }
    if (!Number.isSafeInteger(questionCount) || questionCount < 1 || questionCount > 30) {
      throw new HttpsError('invalid-argument', 'Question count must be between 1 and 30.');
    }
    if (!Number.isSafeInteger(totalMarks) || totalMarks < questionCount || totalMarks > 300) {
      throw new HttpsError('invalid-argument', 'Total marks must be between the question count and 300.');
    }
    if (!Number.isSafeInteger(durationMinutes) || durationMinutes < 15 || durationMinutes > 300) {
      throw new HttpsError('invalid-argument', 'Duration must be between 15 and 300 minutes.');
    }
    if (
      Array.isArray(profile.assignedClasses) &&
      profile.assignedClasses.length > 0 &&
      !profile.assignedClasses.includes(className)
    ) {
      throw new HttpsError('permission-denied', 'You are not assigned to this class.');
    }

    const schoolSnapshot = await db.doc(`schools/${profile.schoolId}`).get();
    if (!schoolSnapshot.exists) {
      throw new HttpsError('failed-precondition', 'The teacher school could not be verified.');
    }
    const principalUid = schoolSnapshot.data().principalUid || profile.principalUid;
    if (typeof principalUid !== 'string' || !principalUid) {
      throw new HttpsError('failed-precondition', 'The school does not have a configured principal account.');
    }
    const principalSnapshot = await db.doc(`users/${principalUid}`).get();
    const principalProfile = principalSnapshot.data();
    if (
      !principalSnapshot.exists ||
      principalProfile.role !== 'PRINCIPAL' ||
      principalProfile.schoolId !== profile.schoolId ||
      principalProfile.status !== 'Active' ||
      principalProfile.active === false
    ) {
      throw new HttpsError('failed-precondition', 'The active school Principal could not be verified.');
    }

    let apiKey;
    try {
      apiKey = GEMINI_API_KEY.value();
    } catch {
      apiKey = '';
    }
    if (typeof apiKey !== 'string' || apiKey.trim().length === 0) {
      throw new HttpsError('failed-precondition', 'Question paper generation is not configured. Set the GEMINI_API_KEY Firebase secret.');
    }

    const prompt = [
      'Create an original, age-appropriate school examination paper.',
      'Return only valid JSON with this shape: {"questions":[{"prompt":"...","answer":"...","marks":1}]}.',
      `Class: ${className}`,
      `Subject: ${subject}`,
      `Topics: ${topics}`,
      `Difficulty: ${difficulty}`,
      `Question count: exactly ${questionCount}`,
      `Total marks: exactly ${totalMarks}; question marks must be positive integers that sum to this total.`,
      'Questions must be clear, non-duplicative, and appropriate for the class level. Include concise answer guidance.',
    ].join('\n');

    let generated;
    try {
      const ai = new GoogleGenAI({ apiKey });
      const result = await ai.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: { responseMimeType: 'application/json', temperature: 0.4 },
      });
      generated = JSON.parse(result.text || '');
    } catch (error) {
      if (error instanceof HttpsError) throw error;
      console.error('Gemini question paper generation failed.', error);
      throw new HttpsError('unavailable', 'Question paper generation failed. Please try again later.');
    }

    if (!generated || typeof generated !== 'object') {
      throw new HttpsError('failed-precondition', 'Gemini returned an invalid question paper.');
    }
    const questions = validateGeneratedQuestions(generated.questions, questionCount, totalMarks);
    const paperId = `PAPER-${randomUUID()}`;
    await db.collection('questionPapers').doc(paperId).set({
      id: paperId,
      schoolId: profile.schoolId,
      principalUid,
      teacherUid: request.auth.uid,
      teacherName: typeof profile.name === 'string' ? profile.name : 'Teacher',
      className,
      subject,
      topics,
      difficulty,
      questionCount,
      totalMarks,
      durationMinutes,
      questions,
      status: 'Draft',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    return { paperId };
  }
);

function toPublicRelease(releaseId, data, options = {}) {
  return {
    releaseId,
    versionName: data.versionName,
    versionCode: data.versionCode,
    sizeBytes: data.sizeBytes,
    sha256: data.sha256,
    releaseNotes: data.releaseNotes || '',
    downloadCount: Number(data.downloadCount || 0),
    publishedAt: data.publishedAt?.toDate?.().toISOString() || null,
    downloadUrl: `/api/apk-download?release=${encodeURIComponent(releaseId)}`,
    supportEmail: options.supportEmail || null,
    isLatest: options.isLatest === true,
    wasUnavailable: options.wasUnavailable === true,
  };
}

exports.getApkRelease = onRequest({ region: REGION, maxInstances: 10, cors: true }, async (request, response) => {
  response.set('Cache-Control', 'no-store');
  if (request.method !== 'GET') {
    response.status(405).send('Method not allowed.');
    return;
  }
  const pointer = await db.doc('appDistribution/current').get();
  const currentReleaseId = pointer.exists ? pointer.data().releaseId : null;
  if (!isValidReleaseId(currentReleaseId)) {
    response.status(404).json({ error: 'No APK release is currently published.' });
    return;
  }
  const requestedReleaseId = request.query.release;
  const releaseSnapshot = await db.collection('appReleases').doc(currentReleaseId).get();
  if (!releaseSnapshot.exists || releaseSnapshot.data().status !== 'published') {
    response.status(404).json({ error: 'No APK release is currently published.' });
    return;
  }
  const settings = await db.doc('settings/global').get();
  const candidateEmail = settings.exists ? settings.data().supportEmail : null;
  const supportEmail =
    typeof candidateEmail === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(candidateEmail)
      ? candidateEmail
      : null;
  response.json(
    toPublicRelease(releaseSnapshot.id, releaseSnapshot.data(), {
      supportEmail,
      isLatest: true,
      wasUnavailable:
        typeof requestedReleaseId === 'string' &&
        isValidReleaseId(requestedReleaseId) &&
        requestedReleaseId !== currentReleaseId,
    })
  );
});

exports.downloadApk = onRequest(
  { region: REGION, maxInstances: 10, timeoutSeconds: 540, memory: '1GiB' },
  async (request, response) => {
    response.set('Cache-Control', 'no-store');
    response.set('X-Content-Type-Options', 'nosniff');
    if (request.method !== 'GET') {
      response.status(405).send('Method not allowed.');
      return;
    }

    const releaseId = request.query.release;
    if (!isValidReleaseId(releaseId)) {
      response.status(400).send('A valid release identifier is required.');
      return;
    }
    const releaseRef = db.collection('appReleases').doc(releaseId);
    const releaseFileRef = db.collection('appReleaseFiles').doc(releaseId);
    const [releaseSnapshot, releaseFileSnapshot] = await Promise.all([
      releaseRef.get(),
      releaseFileRef.get(),
    ]);
    if (!releaseSnapshot.exists || releaseSnapshot.data().status !== 'published') {
      response.redirect(302, `/download?release=${encodeURIComponent(releaseId)}`);
      return;
    }
    if (!releaseFileSnapshot.exists || typeof releaseFileSnapshot.data().storagePath !== 'string') {
      response.status(503).send('The published APK is temporarily unavailable. Please try again later.');
      return;
    }

    const release = releaseSnapshot.data();
    const file = bucket.file(releaseFileSnapshot.data().storagePath);
    const [metadata] = await file.getMetadata().catch((error) => {
      console.error(`Published APK is unavailable for release ${releaseId}.`, error);
      return [null];
    });
    if (!metadata || Number(metadata.size) !== release.sizeBytes || metadata.contentType !== APK_CONTENT_TYPE) {
      response.status(503).send('The published APK is temporarily unavailable. Please try again later.');
      return;
    }

    const safeVersion = String(release.versionName).replace(/[^A-Za-z0-9._+-]/g, '_');
    response.set('Content-Type', APK_CONTENT_TYPE);
    response.set('Content-Length', String(release.sizeBytes));
    response.set('Content-Disposition', `attachment; filename="ApnaSchool-${safeVersion}.apk"`);
    const stream = file.createReadStream();
    response.on('close', () => {
      if (!response.writableEnded) stream.destroy();
    });

    try {
      for await (const chunk of stream) {
        if (!response.write(chunk)) {
          await Promise.race([
            once(response, 'drain'),
            once(response, 'close').then(() => {
              throw new Error('Client disconnected before the APK response finished.');
            }),
          ]);
        }
      }
      const finished = new Promise((resolve, reject) => {
        const onFinish = () => {
          cleanup();
          resolve();
        };
        const onClose = () => {
          cleanup();
          reject(new Error('Client disconnected before the APK response finished.'));
        };
        const cleanup = () => {
          response.off('finish', onFinish);
          response.off('close', onClose);
        };
        response.once('finish', onFinish);
        response.once('close', onClose);
      });
      response.end();
      await finished;
      const eventRef = db.collection('appDownloadRequests').doc();
      await db.runTransaction(async (transaction) => {
        const latestRelease = await transaction.get(releaseRef);
        if (latestRelease.exists) {
          transaction.update(releaseRef, {
            downloadCount: FieldValue.increment(1),
            lastDownloadedAt: FieldValue.serverTimestamp(),
          });
        }
        transaction.create(eventRef, {
          releaseId,
          versionName: release.versionName,
          status: 'complete',
          requestedAt: FieldValue.serverTimestamp(),
        });
      });
      console.info(`Completed APK download for release ${releaseId}.`);
    } catch (error) {
      console.error(`APK download failed for release ${releaseId}.`, error);
      if (!response.headersSent) response.status(502).send('The APK download failed. Please try again.');
      else if (!response.writableEnded) response.destroy();
    }
  }
);
