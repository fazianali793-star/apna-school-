import React, { useEffect, useMemo, useState } from 'react';
import { getFunctions, httpsCallable, connectFunctionsEmulator } from 'firebase/functions';
import {
  collection,
  doc,
  onSnapshot,
  query,
  serverTimestamp,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { AlertCircle, Check, ClipboardList, LoaderCircle, Printer, Sparkles } from 'lucide-react';
import { auth, db } from '../../lib/firebase';
import { useSchool } from '../../context/SchoolContext';
import { BUTTON_VARIANTS, CONTROLS, SURFACES, TYPE } from '../../theme/designTokens';

type PaperStatus = 'Draft' | 'Submitted' | 'RevisionRequested' | 'PrintReady';

interface PaperQuestion {
  number: number;
  prompt: string;
  answer: string;
  marks: number;
}

interface QuestionPaper {
  id: string;
  schoolId: string;
  teacherUid: string;
  teacherName: string;
  className: string;
  subject: string;
  topics: string;
  difficulty: 'Easy' | 'Moderate' | 'Challenging';
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
  questions: PaperQuestion[];
  status: PaperStatus;
  feedback?: string;
  updatedAt?: Timestamp;
}

interface GenerateQuestionPaperInput {
  className: string;
  subject: string;
  topics: string;
  difficulty: QuestionPaper['difficulty'];
  questionCount: number;
  totalMarks: number;
  durationMinutes: number;
}

const functions = getFunctions(undefined, 'us-central1');
if (import.meta.env.DEV && import.meta.env.VITE_USE_FIREBASE_EMULATORS === 'true') {
  connectFunctionsEmulator(functions, '127.0.0.1', 5001);
}
const generateQuestionPaper = httpsCallable<GenerateQuestionPaperInput, { paperId: string }>(
  functions,
  'generateQuestionPaper'
);

function statusLabel(status: PaperStatus): string {
  return status === 'RevisionRequested' ? 'Revision requested' : status;
}

function sortPapers(papers: QuestionPaper[]): QuestionPaper[] {
  return papers.sort((left, right) => (right.updatedAt?.toMillis() || 0) - (left.updatedAt?.toMillis() || 0));
}

const QuestionPaperList: React.FC<{
  papers: QuestionPaper[];
  emptyMessage: string;
}> = ({ papers, emptyMessage }) => (
  papers.length === 0 ? (
    <div className={`${SURFACES.subCard} p-5 text-center text-sm text-[#64748B]`}>{emptyMessage}</div>
  ) : (
    <div className="space-y-3">
      {papers.map((paper) => (
        <article key={paper.id} className={`${SURFACES.subCard} p-4`}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-[#0F2A44]">{paper.subject} · {paper.className}</h3>
              <p className="mt-1 text-xs text-[#64748B]">
                {paper.questionCount} questions · {paper.totalMarks} marks · {paper.durationMinutes} minutes · {paper.difficulty}
              </p>
            </div>
            <span className="rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8]">
              {statusLabel(paper.status)}
            </span>
          </div>
          <p className="mt-2 text-xs leading-5 text-[#475569]">{paper.topics}</p>
          {paper.feedback && (
            <p className="mt-3 rounded-lg border border-[#FDE68A] bg-[#FFFBEB] p-3 text-xs leading-5 text-[#92400E]">
              Principal feedback: {paper.feedback}
            </p>
          )}
        </article>
      ))}
    </div>
  )
);

export const TeacherQuestionPapers: React.FC = () => {
  const { currentUser, classes } = useSchool();
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [savingPaperId, setSavingPaperId] = useState('');
  const [error, setError] = useState('');
  const [editedQuestions, setEditedQuestions] = useState<Record<string, PaperQuestion[]>>({});
  const [form, setForm] = useState<GenerateQuestionPaperInput>({
    className: currentUser?.assignedClasses?.[0] || classes[0]?.name || '',
    subject: currentUser?.subject || '',
    topics: '',
    difficulty: 'Moderate',
    questionCount: 10,
    totalMarks: 50,
    durationMinutes: 60,
  });

  useEffect(() => {
    const suggestedClass = currentUser?.assignedClasses?.[0] || classes[0]?.name || '';
    if (suggestedClass) {
      setForm((previous) => previous.className ? previous : { ...previous, className: suggestedClass });
    }
  }, [currentUser?.assignedClasses, classes]);

  useEffect(() => {
    const uid = auth.currentUser?.uid;
    const schoolId = currentUser?.schoolId;
    if (!uid || !schoolId) {
      setLoading(false);
      setPapers([]);
      return;
    }

    return onSnapshot(
      query(
        collection(db, 'questionPapers'),
        where('schoolId', '==', schoolId),
        where('teacherUid', '==', uid)
      ),
      (snapshot) => {
        setPapers(sortPapers(snapshot.docs.map((paper) => paper.data() as QuestionPaper)));
        setLoading(false);
      },
      (snapshotError) => {
        setError(snapshotError.message);
        setLoading(false);
      }
    );
  }, [currentUser?.schoolId]);

  const updateForm = <K extends keyof GenerateQuestionPaperInput>(
    key: K,
    value: GenerateQuestionPaperInput[K]
  ) => setForm((previous) => ({ ...previous, [key]: value }));

  const handleGenerate = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!form.className || !form.subject.trim() || !form.topics.trim() || generating) return;
    setError('');
    setGenerating(true);
    try {
      await generateQuestionPaper(form);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Question paper generation failed.');
    } finally {
      setGenerating(false);
    }
  };

  const handleSubmit = async (paper: QuestionPaper) => {
    const questions = editedQuestions[paper.id] || paper.questions;
    setError('');
    setSavingPaperId(paper.id);
    try {
      await updateDoc(doc(db, 'questionPapers', paper.id), {
        questions,
        status: 'Submitted',
        submittedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setEditedQuestions((previous) => {
        const next = { ...previous };
        delete next[paper.id];
        return next;
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The paper could not be submitted for review.');
    } finally {
      setSavingPaperId('');
    }
  };

  const sortedPapers = useMemo(() => sortPapers([...papers]), [papers]);
  const classesForTeacher = currentUser?.assignedClasses?.length
    ? currentUser.assignedClasses
    : classes.map((item) => item.name);

  return (
    <div className="space-y-4">
      <header className={`${SURFACES.card} p-5 sm:p-6`}>
        <div className="flex items-start gap-3">
          <div className="rounded-xl bg-[#EFF6FF] p-2.5 text-[#2563EB]"><Sparkles className="h-5 w-5" /></div>
          <div>
            <h1 className={TYPE.sectionTitle}>AI Question Paper Maker</h1>
            <p className="mt-1 text-sm leading-5 text-[#64748B]">
              Generate a draft with Gemini, check the questions, then submit it to your Principal.
            </p>
          </div>
        </div>
      </header>

      <section className={`${SURFACES.card} p-5 sm:p-6`}>
        <form onSubmit={handleGenerate} className="grid gap-4 sm:grid-cols-2">
          <label className={TYPE.label}>
            Class
            <select value={form.className} onChange={(event) => updateForm('className', event.target.value)} className={`${CONTROLS.select} mt-1`}>
              <option value="">Select a class</option>
              {classesForTeacher.map((className) => <option key={className} value={className}>{className}</option>)}
            </select>
          </label>
          <label className={TYPE.label}>
            Subject
            <input value={form.subject} onChange={(event) => updateForm('subject', event.target.value)} maxLength={80} required className={`${CONTROLS.input} mt-1`} />
          </label>
          <label className={`${TYPE.label} sm:col-span-2`}>
            Topics or learning outcomes
            <textarea value={form.topics} onChange={(event) => updateForm('topics', event.target.value)} maxLength={500} required rows={3} className={`${CONTROLS.input} mt-1 resize-y`} placeholder="List the chapters, skills, or outcomes to assess" />
          </label>
          <label className={TYPE.label}>
            Difficulty
            <select value={form.difficulty} onChange={(event) => updateForm('difficulty', event.target.value as GenerateQuestionPaperInput['difficulty'])} className={`${CONTROLS.select} mt-1`}>
              <option>Easy</option><option>Moderate</option><option>Challenging</option>
            </select>
          </label>
          <label className={TYPE.label}>
            Questions
            <input type="number" min={1} max={30} value={form.questionCount} onChange={(event) => updateForm('questionCount', Number(event.target.value))} className={`${CONTROLS.input} mt-1`} />
          </label>
          <label className={TYPE.label}>
            Total marks
            <input type="number" min={1} max={300} value={form.totalMarks} onChange={(event) => updateForm('totalMarks', Number(event.target.value))} className={`${CONTROLS.input} mt-1`} />
          </label>
          <label className={TYPE.label}>
            Duration (minutes)
            <input type="number" min={15} max={300} value={form.durationMinutes} onChange={(event) => updateForm('durationMinutes', Number(event.target.value))} className={`${CONTROLS.input} mt-1`} />
          </label>
          <div className="sm:col-span-2">
            <button type="submit" disabled={generating || !classesForTeacher.length} className={`${BUTTON_VARIANTS.primary} w-full sm:w-auto`}>
              {generating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              <span>{generating ? 'Generating draft…' : 'Generate paper draft'}</span>
            </button>
            {!classesForTeacher.length && <p className="mt-2 text-xs text-[#64748B]">Ask your Principal to assign a class before creating a paper.</p>}
          </div>
        </form>
      </section>

      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}

      <section className={`${SURFACES.card} space-y-3 p-5 sm:p-6`}>
        <div className="flex items-center gap-2"><ClipboardList className="h-4 w-4 text-[#2563EB]" /><h2 className={TYPE.sectionTitle}>Your papers</h2></div>
        {loading ? (
          <p role="status" className="text-sm text-[#64748B]">Loading your papers…</p>
        ) : sortedPapers.length === 0 ? (
          <div className={`${SURFACES.subCard} p-5 text-center text-sm text-[#64748B]`}>Generated drafts and review status will appear here.</div>
        ) : (
          <div className="space-y-3">
            {sortedPapers.map((paper) => {
              const questions = editedQuestions[paper.id] || paper.questions;
              const canSubmit = paper.status === 'Draft' || paper.status === 'RevisionRequested';
              return (
                <article key={paper.id} className={`${SURFACES.subCard} p-4`}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h3 className="text-sm font-semibold text-[#0F2A44]">{paper.subject} · {paper.className}</h3>
                      <p className="mt-1 text-xs text-[#64748B]">{paper.questionCount} questions · {paper.totalMarks} marks · {paper.durationMinutes} minutes</p>
                    </div>
                    <span className="rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8]">{statusLabel(paper.status)}</span>
                  </div>
                  {paper.feedback && <p className="mt-3 rounded-lg bg-[#FFFBEB] p-3 text-xs leading-5 text-[#92400E]">Principal feedback: {paper.feedback}</p>}
                  <div className="mt-3 space-y-3">
                    {questions.map((question, index) => (
                      <div key={`${paper.id}-${question.number}`} className="rounded-lg border border-slate-200 p-3">
                        {canSubmit ? (
                          <>
                            <label className="text-xs font-medium text-[#475569]">Question {question.number} · {question.marks} marks
                              <textarea
                                value={question.prompt}
                                onChange={(event) => setEditedQuestions((previous) => {
                                  const next = [...(previous[paper.id] || paper.questions)];
                                  next[index] = { ...next[index], prompt: event.target.value };
                                  return { ...previous, [paper.id]: next };
                                })}
                                maxLength={1000}
                                rows={2}
                                className={`${CONTROLS.input} mt-1 resize-y`}
                              />
                            </label>
                            <p className="mt-2 text-xs text-[#64748B]">Answer guidance: {question.answer}</p>
                          </>
                        ) : (
                          <>
                            <p className="text-sm font-medium text-[#0F2A44]">{question.number}. {question.prompt} <span className="text-xs text-[#64748B]">({question.marks} marks)</span></p>
                            <p className="mt-2 text-xs text-[#64748B]">Answer guidance: {question.answer}</p>
                          </>
                        )}
                      </div>
                    ))}
                  </div>
                  {canSubmit && (
                    <button
                      type="button"
                      disabled={savingPaperId === paper.id}
                      onClick={() => void handleSubmit(paper)}
                      className={`${BUTTON_VARIANTS.primary} mt-4`}
                    >
                      <Check className="h-4 w-4" />
                      <span>{savingPaperId === paper.id ? 'Submitting…' : 'Submit for Principal review'}</span>
                    </button>
                  )}
                  {paper.status === 'PrintReady' && <p className="mt-3 text-xs font-medium text-[#15803D]">Approved for printing.</p>}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

export const PrincipalQuestionPapers: React.FC = () => {
  const { currentUser } = useSchool();
  const [papers, setPapers] = useState<QuestionPaper[]>([]);
  const [loading, setLoading] = useState(true);
  const [savingPaperId, setSavingPaperId] = useState('');
  const [error, setError] = useState('');
  const [feedback, setFeedback] = useState<Record<string, string>>({});

  useEffect(() => {
    const schoolId = currentUser?.schoolId;
    if (!schoolId) {
      setLoading(false);
      setPapers([]);
      return;
    }
    return onSnapshot(
      query(collection(db, 'questionPapers'), where('schoolId', '==', schoolId)),
      (snapshot) => {
        setPapers(sortPapers(snapshot.docs.map((paper) => paper.data() as QuestionPaper)));
        setLoading(false);
      },
      (snapshotError) => {
        setError(snapshotError.message);
        setLoading(false);
      }
    );
  }, [currentUser?.schoolId]);

  const review = async (paper: QuestionPaper, status: 'RevisionRequested' | 'PrintReady') => {
    const message = (feedback[paper.id] || '').trim();
    if (status === 'RevisionRequested' && !message) {
      setError('Add feedback before requesting a revision.');
      return;
    }
    if (!auth.currentUser) {
      setError('Sign in again before reviewing papers.');
      return;
    }
    setError('');
    setSavingPaperId(paper.id);
    try {
      await updateDoc(doc(db, 'questionPapers', paper.id), {
        status,
        feedback: message,
        reviewedByUid: auth.currentUser.uid,
        reviewedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'The paper review could not be saved.');
    } finally {
      setSavingPaperId('');
    }
  };

  const schoolPapers = useMemo(() => sortPapers([...papers]), [papers]);
  const reviewablePapers = schoolPapers.filter((paper) => paper.status === 'Submitted' || paper.status === 'PrintReady');

  return (
    <div className="space-y-4">
      <header className={`${SURFACES.card} p-5 sm:p-6`}>
        <h1 className={TYPE.sectionTitle}>Question paper approval</h1>
        <p className="mt-1 text-sm text-[#64748B]">Review teacher submissions, request revisions, or approve a paper for printing.</p>
      </header>
      {error && <div role="alert" className="flex items-start gap-2 rounded-lg border border-[#FECACA] bg-[#FEF2F2] p-3 text-sm text-[#B91C1C]"><AlertCircle className="h-4 w-4 shrink-0" />{error}</div>}
      {loading ? (
        <div role="status" className={`${SURFACES.card} p-5 text-sm text-[#64748B]`}>Loading school papers…</div>
      ) : reviewablePapers.length === 0 ? (
        <div className={`${SURFACES.card} p-5`}><QuestionPaperList papers={[]} emptyMessage="No papers are awaiting review." /></div>
      ) : (
        reviewablePapers.map((paper) => (
          <article key={paper.id} className={`${SURFACES.card} p-5 sm:p-6 print:border-0 print:p-0 print:shadow-none`}>
            <div className="print:hidden">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#0F2A44]">{paper.subject} · {paper.className}</h2>
                <p className="mt-1 text-xs text-[#64748B]">Submitted by {paper.teacherName} · {paper.totalMarks} marks · {paper.durationMinutes} minutes</p>
                <p className="mt-2 text-xs text-[#475569]">{paper.topics}</p>
              </div>
              <span className="rounded-full bg-[#EFF6FF] px-2.5 py-1 text-xs font-medium text-[#1D4ED8]">{statusLabel(paper.status)}</span>
            </div>
            <div className="mt-4 space-y-2">
              {paper.questions.map((question) => (
                <div key={`${paper.id}-${question.number}`} className="rounded-lg border border-slate-200 p-3">
                  <p className="text-sm font-medium text-[#0F2A44]">{question.number}. {question.prompt} <span className="text-xs text-[#64748B]">({question.marks} marks)</span></p>
                  <p className="mt-2 text-xs text-[#64748B]">Answer guidance: {question.answer}</p>
                </div>
              ))}
            </div>
            {paper.status === 'Submitted' ? (
              <div className="mt-4 space-y-3">
                <label className={TYPE.label}>
                  Feedback for teacher
                  <textarea
                    value={feedback[paper.id] || ''}
                    onChange={(event) => setFeedback((previous) => ({ ...previous, [paper.id]: event.target.value }))}
                    maxLength={2000}
                    rows={2}
                    className={`${CONTROLS.input} mt-1 resize-y`}
                    placeholder="Required only when requesting a revision"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={savingPaperId === paper.id} onClick={() => void review(paper, 'RevisionRequested')} className={BUTTON_VARIANTS.outline}>Request revision</button>
                  <button type="button" disabled={savingPaperId === paper.id} onClick={() => void review(paper, 'PrintReady')} className={BUTTON_VARIANTS.primary}>
                    <Check className="h-4 w-4" /><span>{savingPaperId === paper.id ? 'Saving…' : 'Approve for printing'}</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm font-semibold text-[#15803D]">Approved · PrintReady</p>
                <button type="button" onClick={() => window.print()} className={BUTTON_VARIANTS.outline}>
                  <Printer className="h-4 w-4" /><span>Print paper</span>
                </button>
              </div>
            )}
            </div>
            {paper.status === 'PrintReady' && (
              <div className="hidden print:block">
                <h1 className="mb-1 text-xl font-bold">{paper.className} · {paper.subject}</h1>
                <p className="mb-6 text-sm">{paper.durationMinutes} minutes · {paper.totalMarks} marks</p>
                <ol className="space-y-8">
                  {paper.questions.map((question) => (
                    <li key={`${paper.id}-print-${question.number}`} className="text-base">
                      <div>{question.prompt} <span>({question.marks} marks)</span></div>
                      <div className="mt-6 border-b border-black" />
                      <div className="mt-6 border-b border-black" />
                    </li>
                  ))}
                </ol>
              </div>
            )}
          </article>
        ))
      )}
    </div>
  );
};
