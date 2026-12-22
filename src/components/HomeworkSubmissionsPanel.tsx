import React, { useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import {
  collection,
  doc,
  getDocs,
  query,
  serverTimestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, formatFirestoreErrorMessage } from '../lib/firebase';
import { HomeworkAttachmentButton } from './HomeworkAttachmentButton';
import { HomeworkSubmission, UserAccount } from '../types';

interface HomeworkSubmissionsPanelProps {
  homeworkId: string;
  schoolId: string;
  students: UserAccount[];
}

interface SubmissionEntry {
  uid: string;
  submission: HomeworkSubmission;
}

export const HomeworkSubmissionsPanel: React.FC<HomeworkSubmissionsPanelProps> = ({
  homeworkId,
  schoolId,
  students,
}) => {
  const [open, setOpen] = useState(false);
  const [submissions, setSubmissions] = useState<SubmissionEntry[]>([]);
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [savingUid, setSavingUid] = useState('');
  const [error, setError] = useState('');

  const loadSubmissions = async () => {
    setLoading(true);
    setError('');
    try {
      const snapshot = await getDocs(query(
        collection(db, 'homework', homeworkId, 'submissions'),
        where('schoolId', '==', schoolId)
      ));
      const entries = snapshot.docs.map((submissionDoc) => ({
        uid: submissionDoc.id,
        submission: submissionDoc.data() as HomeworkSubmission,
      }));
      setSubmissions(entries);
      setFeedbackDrafts((previous) => {
        const next = { ...previous };
        entries.forEach(({ uid, submission }) => {
          if (!(uid in next)) next[uid] = submission.feedback || '';
        });
        return next;
      });
    } catch (requestError) {
      setError(formatFirestoreErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  };

  const saveFeedback = async (entry: SubmissionEntry) => {
    const user = auth.currentUser;
    if (!user || savingUid) return;
    setSavingUid(entry.uid);
    setError('');
    try {
      const feedback = (feedbackDrafts[entry.uid] || '').trim();
      await updateDoc(doc(db, 'homework', homeworkId, 'submissions', entry.uid), {
        feedback,
        reviewedByUid: user.uid,
        reviewedAt: serverTimestamp(),
      });
      setSubmissions((previous) => previous.map((item) => item.uid === entry.uid
        ? { ...item, submission: { ...item.submission, feedback } }
        : item));
    } catch (requestError) {
      setError(formatFirestoreErrorMessage(requestError));
    } finally {
      setSavingUid('');
    }
  };

  const toggleOpen = async () => {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) await loadSubmissions();
  };

  return (
    <div className="mt-3 border-t border-[#0F2A44]/[0.08] pt-3">
      <button
        type="button"
        onClick={() => void toggleOpen()}
        className="text-xs font-semibold text-[#2563EB] hover:underline"
      >
        {open ? 'Hide submissions' : 'Review student submissions'}
      </button>
      {open && (
        <div className="mt-3 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#64748B]">{submissions.length} submission{submissions.length === 1 ? '' : 's'}</p>
            <button
              type="button"
              onClick={() => void loadSubmissions()}
              disabled={loading}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#475569] disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
          {loading && <p className="text-xs text-[#64748B]">Loading submissions…</p>}
          {!loading && submissions.length === 0 && (
            <p className="rounded-lg bg-[#F8FAFC] p-3 text-xs text-[#64748B]">No students have submitted work yet.</p>
          )}
          {submissions.map((entry) => {
            const student = students.find((item) => item.id === entry.submission.studentId);
            return (
              <div key={entry.uid} className="rounded-lg border border-[#0F2A44]/[0.08] bg-[#F8FAFC] p-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-[#0F2A44]">{student?.name || entry.submission.studentId}</p>
                    <p className="text-xs text-[#64748B]">{entry.submission.studentId}</p>
                  </div>
                  <span className="rounded-full bg-[#ECFDF5] px-2 py-1 text-[11px] font-medium text-[#15803D]">
                    {entry.submission.completed ? 'Submitted' : 'In progress'}
                  </span>
                </div>
                {entry.submission.attachmentUrl && (
                  <HomeworkAttachmentButton
                    homeworkId={homeworkId}
                    attachmentUrl={entry.submission.attachmentUrl}
                    label="Download submitted file"
                    className="mt-2"
                  />
                )}
                <label className="mt-3 block text-xs font-medium text-[#334155]" htmlFor={`feedback-${homeworkId}-${entry.uid}`}>
                  Feedback
                </label>
                <textarea
                  id={`feedback-${homeworkId}-${entry.uid}`}
                  value={feedbackDrafts[entry.uid] || ''}
                  maxLength={1000}
                  rows={2}
                  onChange={(event) => setFeedbackDrafts((previous) => ({
                    ...previous,
                    [entry.uid]: event.target.value,
                  }))}
                  className="mt-1 w-full resize-y rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-[#0F2A44] focus:border-[#2563EB] focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
                <button
                  type="button"
                  disabled={savingUid !== '' || feedbackDrafts[entry.uid] === undefined}
                  onClick={() => void saveFeedback(entry)}
                  className="mt-2 inline-flex min-h-9 items-center gap-1.5 rounded-lg border border-[#2563EB]/30 px-3 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {savingUid === entry.uid ? 'Saving…' : 'Save feedback'}
                </button>
              </div>
            );
          })}
          {error && <p role="alert" className="text-xs text-[#B91C1C]">{error}</p>}
        </div>
      )}
    </div>
  );
};
