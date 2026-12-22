import React, { useState } from 'react';
import { Upload } from 'lucide-react';
import { HomeworkAttachmentButton } from './HomeworkAttachmentButton';

interface HomeworkSubmissionUploadProps {
  homeworkId: string;
  submissionUrl?: string;
  feedback?: string;
  onUpload: (file: File) => Promise<void>;
}

export const HomeworkSubmissionUpload: React.FC<HomeworkSubmissionUploadProps> = ({
  homeworkId,
  submissionUrl,
  feedback,
  onUpload,
}) => {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const handleUpload = async () => {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      await onUpload(file);
      setFile(null);
    } catch (uploadError) {
      setError(uploadError instanceof Error ? uploadError.message : 'Unable to submit this homework file.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mt-3 rounded-lg border border-[#0F2A44]/[0.08] bg-[#F8FAFC] p-3">
      {submissionUrl && (
        <HomeworkAttachmentButton
          homeworkId={homeworkId}
          attachmentUrl={submissionUrl}
          label="Download your submitted file"
        />
      )}
      {feedback && (
        <p className="mt-2 rounded-md border border-[#BFDBFE] bg-[#EFF6FF] p-2 text-xs text-[#1E3A8A]">
          Teacher feedback: {feedback}
        </p>
      )}
      <label className="block text-xs font-medium text-[#334155]" htmlFor={`submission-${homeworkId}`}>
        Submit work (PDF, image, or Office document; max 5 MB)
      </label>
      <input
        id={`submission-${homeworkId}`}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp,.doc,.docx"
        onChange={(event) => {
          setFile(event.target.files?.[0] || null);
          setError('');
        }}
        className="mt-2 block w-full cursor-pointer text-xs text-[#475569] file:mr-2 file:rounded-lg file:border file:border-[#0F2A44]/[0.08] file:bg-white file:px-3 file:py-2 file:text-xs file:font-medium file:text-[#0F2A44]"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-xs text-[#64748B]">{file?.name || 'No file selected'}</span>
        <button
          type="button"
          disabled={!file || busy}
          onClick={() => void handleUpload()}
          className="inline-flex min-h-9 shrink-0 items-center gap-1.5 rounded-lg bg-[#2563EB] px-3 text-xs font-semibold text-white hover:bg-[#1D4ED8] disabled:cursor-not-allowed disabled:opacity-50"
        >
          <Upload className="h-3.5 w-3.5" />
          {busy ? 'Uploading…' : submissionUrl ? 'Replace submission' : 'Submit file'}
        </button>
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-[#B91C1C]">{error}</p>}
    </div>
  );
};
