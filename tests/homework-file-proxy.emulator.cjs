process.env.GCLOUD_PROJECT = 'demo-apnaschool-audit';
process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:8080';
process.env.STORAGE_EMULATOR_HOST = 'http://127.0.0.1:9199';

const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const path = require('node:path');
const { createRequire } = require('node:module');
const functionsRequire = createRequire(path.resolve(__dirname, '../functions/package.json'));
const { initializeApp } = functionsRequire('firebase-admin/app');
const { getFirestore } = functionsRequire('firebase-admin/firestore');
const { getStorage } = functionsRequire('firebase-admin/storage');

const PROJECT_ID = 'demo-apnaschool-audit';
const DATABASE_ID = 'ai-studio-apnaschool-0e127bcd-a027-48b1-890c-b173e60fabea';
const BUCKET_NAME = 'demo-apnaschool-audit.appspot.com';
const FUNCTIONS_ORIGIN = `http://127.0.0.1:5001/${PROJECT_ID}/us-central1/homeworkFile`;
const APK_RELEASE_ID = '123e4567-e89b-12d3-a456-426614174000';
const APK_CONTENT_TYPE = 'application/vnd.android.package-archive';

async function createAuthUser(uid) {
  const response = await fetch(
    'http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-api-key',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: `${uid}@example.test`,
        password: 'LocalTestPass123!',
        returnSecureToken: true,
      }),
    }
  );
  const result = await response.json();
  assert.equal(response.ok, true, JSON.stringify(result));
  return { uid: result.localId, idToken: result.idToken };
}

async function run() {
  const app = initializeApp(
    { projectId: PROJECT_ID, storageBucket: BUCKET_NAME },
    'homework-proxy-emulator-test'
  );
  const db = getFirestore(app, DATABASE_ID);
  const bucket = getStorage(app).bucket(BUCKET_NAME);
  const teacher = await createAuthUser('teacher-A');
  const student = await createAuthUser('student-B');
  const studentA = await createAuthUser('student-A');
  const studentClass2 = await createAuthUser('student-class2');
  const studentWithoutClass = await createAuthUser('student-no-class');
  const anotherStudentA = await createAuthUser('student-A2');
  const principal = await createAuthUser('principal-A');

  await db.collection('users').doc(teacher.uid).set({
    uid: teacher.uid,
    role: 'TEACHER',
    schoolId: 'SCH-A',
    className: 'Class 1',
    name: 'Test Teacher',
    assignedClasses: ['Class 1'],
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(student.uid).set({
    uid: student.uid,
    role: 'STUDENT',
    schoolId: 'SCH-B',
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(studentA.uid).set({
    uid: studentA.uid,
    id: 'STD-001',
    role: 'STUDENT',
    schoolId: 'SCH-A',
    className: 'Class 1',
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(studentClass2.uid).set({
    uid: studentClass2.uid,
    id: 'STD-003',
    role: 'STUDENT',
    schoolId: 'SCH-A',
    className: 'Class 2',
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(studentWithoutClass.uid).set({
    uid: studentWithoutClass.uid,
    id: 'STD-004',
    role: 'STUDENT',
    schoolId: 'SCH-A',
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(anotherStudentA.uid).set({
    uid: anotherStudentA.uid,
    id: 'STD-002',
    role: 'STUDENT',
    schoolId: 'SCH-A',
    className: 'Class 1',
    status: 'Active',
    active: true,
  });
  await db.collection('users').doc(principal.uid).set({
    uid: principal.uid,
    role: 'PRINCIPAL',
    schoolId: 'SCH-A',
    status: 'Active',
    active: true,
  });
  await db.collection('schools').doc('SCH-A').set({ id: 'SCH-A', principalUid: principal.uid });
  await db.collection('schools').doc('SCH-B').set({ id: 'SCH-B' });
  await db.collection('homework').doc('HW-A').set({
    id: 'HW-A',
    schoolId: 'SCH-A',
    className: 'Class 1',
    attachmentUrl: '',
  });

  const uploadResponse = await fetch(`${FUNCTIONS_ORIGIN}/api/homework-files/HW-A`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacher.idToken}`,
      'Content-Type': 'application/pdf',
      'X-File-Name': 'worksheet.pdf',
    },
    body: Buffer.from('%PDF-emulator-test'),
  });
  const uploadResult = await uploadResponse.json();
  assert.equal(uploadResponse.status, 201, JSON.stringify(uploadResult));
  assert.equal(typeof uploadResult.attachmentUrl, 'string');
  await db.collection('homework').doc('HW-A').update({ attachmentUrl: uploadResult.attachmentUrl });

  const attachmentPath = uploadResult.attachmentUrl;
  const teacherDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`, {
    headers: { Authorization: `Bearer ${teacher.idToken}` },
  });
  assert.equal(teacherDownload.status, 200);
  assert.equal(await teacherDownload.text(), '%PDF-emulator-test');

  const assignedClassDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`, {
    headers: { Authorization: `Bearer ${studentA.idToken}` },
  });
  assert.equal(assignedClassDownload.status, 200);
  assert.equal(await assignedClassDownload.text(), '%PDF-emulator-test');

  const differentClassDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`, {
    headers: { Authorization: `Bearer ${studentClass2.idToken}` },
  });
  assert.equal(differentClassDownload.status, 403);

  const missingClassDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`, {
    headers: { Authorization: `Bearer ${studentWithoutClass.idToken}` },
  });
  assert.equal(missingClassDownload.status, 403);

  const crossSchoolDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`, {
    headers: { Authorization: `Bearer ${student.idToken}` },
  });
  assert.equal(crossSchoolDownload.status, 403);

  const unauthenticatedDownload = await fetch(`${FUNCTIONS_ORIGIN}${attachmentPath}`);
  assert.equal(unauthenticatedDownload.status, 401);

  const submissionUrl = `${FUNCTIONS_ORIGIN}/api/homework-submissions/HW-A`;
  const submissionResponse = await fetch(submissionUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${studentA.idToken}`,
      'Content-Type': 'application/pdf',
      'X-File-Name': 'student-work.pdf',
    },
    body: Buffer.from('%PDF-student-work'),
  });
  const submissionResult = await submissionResponse.json();
  assert.equal(submissionResponse.status, 201, JSON.stringify(submissionResult));
  assert.match(submissionResult.submissionUrl, /^\/api\/homework-submissions\/HW-A\//);
  const submission = await db.doc(`homework/HW-A/submissions/${studentA.uid}`).get();
  assert.equal(submission.data().attachmentUrl, submissionResult.submissionUrl);
  assert.equal(submission.data().completed, true);

  const studentSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${studentA.idToken}` },
  });
  assert.equal(studentSubmissionDownload.status, 200);
  assert.equal(await studentSubmissionDownload.text(), '%PDF-student-work');

  const differentClassSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${studentClass2.idToken}` },
  });
  assert.equal(differentClassSubmissionDownload.status, 403);

  const missingClassSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${studentWithoutClass.idToken}` },
  });
  assert.equal(missingClassSubmissionDownload.status, 403);

  const teacherSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${teacher.idToken}` },
  });
  assert.equal(teacherSubmissionDownload.status, 200);

  const peerSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${anotherStudentA.idToken}` },
  });
  assert.equal(peerSubmissionDownload.status, 403);

  const crossSchoolSubmissionDownload = await fetch(`${FUNCTIONS_ORIGIN}${submissionResult.submissionUrl}`, {
    headers: { Authorization: `Bearer ${student.idToken}` },
  });
  assert.equal(crossSchoolSubmissionDownload.status, 403);

  const educatorSubmissionUpload = await fetch(submissionUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacher.idToken}`,
      'Content-Type': 'application/pdf',
      'X-File-Name': 'not-student-work.pdf',
    },
    body: Buffer.from('%PDF-not-student-work'),
  });
  assert.equal(educatorSubmissionUpload.status, 403);

  const generationUrl = `http://127.0.0.1:5001/${PROJECT_ID}/us-central1/generateQuestionPaper`;
  const generationPayload = {
    className: 'Class 1',
    subject: 'Science',
    topics: 'Plants and habitats',
    difficulty: 'Moderate',
    questionCount: 1,
    totalMarks: 5,
    durationMinutes: 30,
  };
  const unauthorizedGeneration = await fetch(generationUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${student.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: generationPayload }),
  });
  const unauthorizedGenerationResult = await unauthorizedGeneration.json();
  assert.equal(unauthorizedGenerationResult.error?.status, 'PERMISSION_DENIED');

  const unconfiguredGeneration = await fetch(generationUrl, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${teacher.idToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ data: generationPayload }),
  });
  const unconfiguredGenerationResult = await unconfiguredGeneration.json();
  assert.equal(unconfiguredGenerationResult.error?.status, 'FAILED_PRECONDITION');
  assert.match(unconfiguredGenerationResult.error.message, /GEMINI_API_KEY/);

  const apkBytes = Buffer.from('PK\x03\x04apnaschool-emulator-test');
  await bucket.file(`apkReleases/${APK_RELEASE_ID}.apk`).save(apkBytes, {
    metadata: { contentType: APK_CONTENT_TYPE },
  });
  await db.doc('appDistribution/current').set({ releaseId: APK_RELEASE_ID });
  await db.collection('appReleases').doc(APK_RELEASE_ID).set({
    versionName: '2.0.0',
    versionCode: 2,
    sizeBytes: apkBytes.length,
    sha256: createHash('sha256').update(apkBytes).digest('hex'),
    releaseNotes: 'Emulator release test',
    status: 'published',
    downloadCount: 0,
    publishedAt: new Date(),
  });
  await db.collection('appReleaseFiles').doc(APK_RELEASE_ID).set({
    storagePath: `apkReleases/${APK_RELEASE_ID}.apk`,
  });

  const apkApiBase = `http://127.0.0.1:5001/${PROJECT_ID}/us-central1`;
  const releaseResponse = await fetch(`${apkApiBase}/getApkRelease`, {
    headers: { Origin: 'https://apnaschool.example' },
  });
  const release = await releaseResponse.json();
  assert.equal(releaseResponse.status, 200, JSON.stringify(release));
  assert.equal(release.releaseId, APK_RELEASE_ID);
  assert.equal(release.downloadUrl, `/api/apk-download?release=${APK_RELEASE_ID}`);
  assert.equal(
    releaseResponse.headers.get('access-control-allow-origin'),
    'https://apnaschool.example'
  );

  const apkResponse = await fetch(`${apkApiBase}/downloadApk?release=${APK_RELEASE_ID}`);
  assert.equal(apkResponse.status, 200);
  assert.equal(apkResponse.headers.get('content-type'), APK_CONTENT_TYPE);
  assert.match(apkResponse.headers.get('content-disposition') || '', /ApnaSchool-2\.0\.0\.apk/);
  assert.deepEqual(Buffer.from(await apkResponse.arrayBuffer()), apkBytes);

  console.log('Passed homework file proxy upload, assigned-class download, and class/school/anonymous denial tests.');
  console.log('Passed student homework upload, student/teacher download, and peer/class/school denial tests.');
  console.log('Passed question-paper generation authorization and missing-secret checks.');
  console.log('Passed APK release metadata and file-download endpoint tests.');
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
