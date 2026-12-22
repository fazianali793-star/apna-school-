const fs = require('node:fs');
const path = require('node:path');
const { createRequire } = require('node:module');
const assert = require('node:assert/strict');
const { deleteApp, initializeApp } = require('firebase/app');
const {
  collection,
  connectFirestoreEmulator,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} = require('firebase/firestore');
require('firebase/compat/storage');
const {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
} = require('@firebase/rules-unit-testing');

const PROJECT_ID = 'demo-apnaschool-audit';
const DATABASE_ID = require('../firebase-applet-config.json').firestoreDatabaseId;
const FIRESTORE_HOST = '127.0.0.1';
const FIRESTORE_PORT = 8080;
const RULES_DIRECTORY = path.resolve(__dirname, '..');
const functionsRequire = createRequire(path.resolve(__dirname, '../functions/package.json'));
const { initializeApp: initializeAdminApp } = functionsRequire('firebase-admin/app');
const { getFirestore: getAdminFirestore } = functionsRequire('firebase-admin/firestore');
const adminApp = initializeAdminApp({ projectId: PROJECT_ID }, 'named-database-rules-test-admin');
const adminDb = getAdminFirestore(adminApp, DATABASE_ID);
const userApps = new Map();

function authenticatedUser(env, uid) {
  return env.authenticatedContext(uid, { email_verified: false });
}

function firestoreFor(uid) {
  if (userApps.has(uid)) return userApps.get(uid).firestore;
  const app = initializeApp(
    { apiKey: 'fake-api-key', projectId: PROJECT_ID },
    `named-db-rules-${uid}`
  );
  const firestore = getFirestore(app, DATABASE_ID);
  connectFirestoreEmulator(firestore, FIRESTORE_HOST, FIRESTORE_PORT, {
    mockUserToken: { sub: uid, user_id: uid, email_verified: false },
  });
  userApps.set(uid, { app, firestore });
  return firestore;
}

async function clearNamedFirestore() {
  const response = await fetch(
    `http://${FIRESTORE_HOST}:${FIRESTORE_PORT}/emulator/v1/projects/${PROJECT_ID}/databases/${DATABASE_ID}/documents`,
    { method: 'DELETE' }
  );
  if (!response.ok) {
    throw new Error(`Could not clear the named Firestore Emulator database (${response.status}).`);
  }
}

async function seedData(env) {
  const db = adminDb;
  await Promise.all([
    db.collection('users').doc('student-A').set({
      uid: 'student-A',
      id: 'STD-001',
      role: 'STUDENT',
      schoolId: 'SCH-A',
      className: 'Class 1',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('student-class-B').set({
      uid: 'student-class-B',
      id: 'STD-003',
      role: 'STUDENT',
      schoolId: 'SCH-A',
      className: 'Class 2',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('student-no-class').set({
      uid: 'student-no-class',
      id: 'STD-004',
      role: 'STUDENT',
      schoolId: 'SCH-A',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('principal-A').set({
      uid: 'principal-A',
      id: 'PRI-001',
      role: 'PRINCIPAL',
      schoolId: 'SCH-A',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('principal-B').set({
      uid: 'principal-B',
      id: 'PRI-002',
      role: 'PRINCIPAL',
      schoolId: 'SCH-B',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('teacher-A').set({
      uid: 'teacher-A',
      id: 'TCH-001',
      role: 'TEACHER',
      schoolId: 'SCH-A',
      status: 'Active',
      active: true,
    }),
    db.collection('users').doc('teacher-suspended').set({
      uid: 'teacher-suspended',
      id: 'TCH-002',
      role: 'TEACHER',
      schoolId: 'SCH-A',
      status: 'Suspended',
      active: false,
    }),
    db.collection('users').doc('student-B').set({
      uid: 'student-B',
      id: 'STD-002',
      role: 'STUDENT',
      schoolId: 'SCH-B',
      className: 'Class 1',
      status: 'Active',
      active: true,
    }),
    db.collection('schools').doc('SCH-A').set({ id: 'SCH-A', principalUid: 'principal-A' }),
    db.collection('schools').doc('SCH-B').set({ id: 'SCH-B', principalUid: 'principal-B' }),
    db.collection('fees').doc('FEE-A').set({
      id: 'FEE-A',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      invoiceNo: 'INV-1001',
      studentId: 'STD-001',
      studentUid: 'student-A',
      parentUids: [],
      studentName: 'Test Student',
      className: 'Class 1',
      month: 'December',
      amount: 100,
      dueDate: '2026-12-31',
      status: 'Pending',
      createdByUid: 'principal-A',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    db.collection('questionPapers').doc('PAPER-001').set({
      id: 'PAPER-001',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      teacherUid: 'teacher-A',
      teacherName: 'Test Teacher',
      className: 'Class 1',
      subject: 'Science',
      topics: 'Plants and habitats',
      difficulty: 'Moderate',
      questionCount: 1,
      totalMarks: 5,
      durationMinutes: 30,
      questions: [{ number: 1, prompt: 'Name a plant part.', answer: 'Root', marks: 5 }],
      status: 'Draft',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    db.collection('questionPapers').doc('PAPER-SUSPENDED').set({
      id: 'PAPER-SUSPENDED',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      teacherUid: 'teacher-suspended',
      teacherName: 'Suspended Teacher',
      className: 'Class 1',
      subject: 'Science',
      topics: 'Plants and habitats',
      difficulty: 'Moderate',
      questionCount: 1,
      totalMarks: 5,
      durationMinutes: 30,
      questions: [{ number: 1, prompt: 'Name a plant part.', answer: 'Root', marks: 5 }],
      status: 'Draft',
      createdAt: new Date(),
      updatedAt: new Date(),
    }),
    db.collection('homework').doc('HW-A').set({
      id: 'HW-A',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      className: 'Class 1',
      title: 'Test homework',
    }),
    db.collection('homework').doc('HW-OTHER-CLASS').set({
      id: 'HW-OTHER-CLASS',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      className: 'Class 2',
      title: 'Other class homework',
    }),
    db.collection('homework').doc('HW-MISSING-CLASS').set({
      id: 'HW-MISSING-CLASS',
      schoolId: 'SCH-A',
      principalUid: 'principal-A',
      title: 'Homework without a class',
    }),
  ]);
  await env.withSecurityRulesDisabled(async (admin) => {
    await admin.storage().ref('schools/SCH-A/homework/HW-A/worksheet.pdf').put(
      new Uint8Array([37, 80, 68, 70]),
      { contentType: 'application/pdf' }
    );
  });
}

async function testFeePaymentRules(env) {
  const studentDb = firestoreFor('student-A');
  const feeUpdate = writeBatch(studentDb);
  feeUpdate.update(doc(studentDb, 'fees', 'FEE-A'), {
    status: 'Paid',
    paidAt: '2026-12-22',
    updatedAt: serverTimestamp(),
  });
  await assertFails(feeUpdate.commit());

  const batch = writeBatch(studentDb);
  batch.update(doc(studentDb, 'fees', 'FEE-A'), {
    status: 'Paid',
    paidAt: '2026-12-22',
    updatedAt: serverTimestamp(),
  });
  batch.set(doc(studentDb, 'payments', 'PAY-FORGED'), {
    id: 'PAY-FORGED',
    schoolId: 'SCH-B',
    principalUid: 'principal-B',
    feeId: 'FEE-A',
    invoiceNo: 'INV-1001',
    studentId: 'STD-001',
    studentUid: 'student-A',
    parentUids: [],
    amount: 999999,
    method: 'Online',
    paidByUid: 'student-A',
    status: 'Completed',
    paidAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  await assertFails(batch.commit());

  const principalBDb = firestoreFor('principal-B');
  const forgedPayments = await assertSucceeds(
    getDocs(query(collection(principalBDb, 'payments'), where('principalUid', '==', 'principal-B')))
  );
  assert.equal(forgedPayments.size, 0);

  const principalDb = firestoreFor('principal-A');
  const legitimateBatch = writeBatch(principalDb);
  legitimateBatch.update(doc(principalDb, 'fees', 'FEE-A'), {
    status: 'Paid',
    paidAt: '2026-12-22',
    updatedAt: serverTimestamp(),
  });
  legitimateBatch.set(doc(principalDb, 'payments', 'PAY-CASH'), {
    id: 'PAY-CASH',
    schoolId: 'SCH-A',
    principalUid: 'principal-A',
    feeId: 'FEE-A',
    invoiceNo: 'INV-1001',
    studentId: 'STD-001',
    studentUid: 'student-A',
    parentUids: [],
    amount: 100,
    method: 'Cash',
    paidByUid: 'principal-A',
    status: 'Completed',
    paidAt: serverTimestamp(),
    createdAt: serverTimestamp(),
  });
  await assertSucceeds(legitimateBatch.commit());
  await assertFails(updateDoc(doc(principalDb, 'fees', 'FEE-A'), {
    paidAt: '2026-12-23',
    updatedAt: serverTimestamp(),
  }));
}

async function testHomeworkStorageRules(env) {
  const crossSchoolStorage = authenticatedUser(env, 'student-B').storage();
  const reference = crossSchoolStorage.ref('schools/SCH-A/homework/HW-A/worksheet.pdf');
  await assertFails(reference.getMetadata());
  await assertFails(reference.put(new Uint8Array([37, 80, 68, 70]), { contentType: 'application/pdf' }));
  await assertFails(
    env.unauthenticatedContext().storage().ref('schools/SCH-A/homework/HW-A/worksheet.pdf').getMetadata()
  );
}

async function testHomeworkSubmissionRules(env) {
  const studentDb = firestoreFor('student-A');
  const submissionRef = doc(studentDb, 'homework', 'HW-A', 'submissions', 'student-A');
  await assertSucceeds(setDoc(submissionRef, {
    studentUid: 'student-A',
    studentId: 'STD-001',
    schoolId: 'SCH-A',
    completed: true,
    submittedAt: serverTimestamp(),
    attachmentUrl: '/api/homework-submissions/HW-A/student-A/file.pdf',
  }));
  await assertFails(updateDoc(submissionRef, {
    feedback: 'Self-approved',
    reviewedByUid: 'student-A',
    reviewedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(submissionRef, {
    completed: false,
    submittedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(studentDb, 'homework', 'HW-A', 'submissions', 'student-other'), {
      studentUid: 'student-other',
      studentId: 'STD-002',
      schoolId: 'SCH-A',
      completed: true,
      submittedAt: serverTimestamp(),
      attachmentUrl: '/api/homework-submissions/HW-A/student-A/file.pdf',
    }));

  await assertFails(setDoc(doc(firestoreFor('student-class-B'), 'homework', 'HW-A', 'submissions', 'student-class-B'), {
    studentUid: 'student-class-B',
    studentId: 'STD-003',
    schoolId: 'SCH-A',
    completed: true,
    submittedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(firestoreFor('student-B'), 'homework', 'HW-A', 'submissions', 'student-B'), {
    studentUid: 'student-B',
    studentId: 'STD-002',
    schoolId: 'SCH-B',
    completed: true,
    submittedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(firestoreFor('student-no-class'), 'homework', 'HW-A', 'submissions', 'student-no-class'), {
    studentUid: 'student-no-class',
    studentId: 'STD-004',
    schoolId: 'SCH-A',
    completed: true,
    submittedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(studentDb, 'homework', 'HW-MISSING-CLASS', 'submissions', 'student-A'), {
    studentUid: 'student-A',
    studentId: 'STD-001',
    schoolId: 'SCH-A',
    completed: true,
    submittedAt: serverTimestamp(),
  }));
  await assertFails(setDoc(doc(firestoreFor('student-no-profile'), 'homework', 'HW-A', 'submissions', 'student-no-profile'), {
    studentUid: 'student-no-profile',
    studentId: 'STD-005',
    schoolId: 'SCH-A',
    completed: true,
    submittedAt: serverTimestamp(),
  }));

  const teacherDb = firestoreFor('teacher-A');
  const submissions = await assertSucceeds(
    getDocs(query(collection(teacherDb, 'homework', 'HW-A', 'submissions'), where('schoolId', '==', 'SCH-A')))
  );
  assert.equal(submissions.size, 1);
  await assertSucceeds(updateDoc(doc(teacherDb, 'homework', 'HW-A', 'submissions', 'student-A'), {
      feedback: 'Good work.',
      reviewedByUid: 'teacher-A',
      reviewedAt: serverTimestamp(),
    }));
  await assertFails(
    updateDoc(doc(firestoreFor('principal-B'), 'homework', 'HW-A', 'submissions', 'student-A'), {
        feedback: 'Other school review.',
        reviewedByUid: 'principal-B',
        reviewedAt: serverTimestamp(),
      })
  );
  await assertFails(
    getDoc(doc(firestoreFor('student-B'), 'homework', 'HW-A', 'submissions', 'student-A'))
  );
}

async function testQuestionPaperApprovalRules(env) {
  const teacherDb = firestoreFor('teacher-A');
  await assertFails(
    setDoc(doc(teacherDb, 'questionPapers', 'PAPER-NEW'), { id: 'PAPER-NEW' })
  );
  await assertSucceeds(
    getDocs(query(
      collection(teacherDb, 'questionPapers'),
      where('schoolId', '==', 'SCH-A'),
      where('teacherUid', '==', 'teacher-A')
    ))
  );
  await assertFails(
    getDocs(query(
      collection(firestoreFor('teacher-suspended'), 'questionPapers'),
      where('schoolId', '==', 'SCH-A'),
      where('teacherUid', '==', 'teacher-suspended')
    ))
  );
  await assertFails(
    getDoc(doc(firestoreFor('student-B'), 'questionPapers', 'PAPER-001'))
  );

  await assertSucceeds(updateDoc(doc(teacherDb, 'questionPapers', 'PAPER-001'), {
      status: 'Submitted',
      submittedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    }));

  const principalDb = firestoreFor('principal-A');
  const paperRef = doc(principalDb, 'questionPapers', 'PAPER-001');
  await assertSucceeds(updateDoc(paperRef, {
    status: 'RevisionRequested',
    feedback: 'Clarify the expected answer.',
    reviewedByUid: 'principal-A',
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(doc(teacherDb, 'questionPapers', 'PAPER-001'), {
    questions: [{ number: 1, prompt: 'Name one plant part and its function.', answer: 'Root absorbs water.', marks: 5 }],
    status: 'Submitted',
    submittedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));
  await assertSucceeds(updateDoc(paperRef, {
    status: 'PrintReady',
    feedback: '',
    reviewedByUid: 'principal-A',
    reviewedAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }));

  await assertFails(
    getDoc(doc(firestoreFor('principal-B'), 'questionPapers', 'PAPER-001'))
  );
}

async function run() {
  const env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    storage: {
      host: '127.0.0.1',
      port: 9199,
      rules: fs.readFileSync(path.join(RULES_DIRECTORY, 'storage.rules'), 'utf8'),
    },
  });

  try {
    if (!DATABASE_ID || DATABASE_ID === '(default)') {
      throw new Error('The rules emulator test requires the configured named Firestore database ID.');
    }
    await clearNamedFirestore();
    await env.clearStorage();
    await seedData(env);
    console.log(`Testing Firestore rules against named database "${DATABASE_ID}"...`);
    console.log('Testing fee payment rules...');
    await testFeePaymentRules(env);
    console.log('Testing homework submission rules...');
    await testHomeworkSubmissionRules(env);
    console.log('Testing homework Storage rules...');
    await testHomeworkStorageRules(env);
    console.log('Testing question-paper approval rules...');
    await testQuestionPaperApprovalRules(env);
    console.log(`Passed Firebase Emulator security rules tests on "${DATABASE_ID}".`);
  } finally {
    await Promise.all([...userApps.values()].map(({ app }) => deleteApp(app)));
    await deleteApp(adminApp);
    await env.cleanup();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
