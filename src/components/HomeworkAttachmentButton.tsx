import React, { useState } from 'react';
import { Paperclip } from 'lucide-react';
import { downloadHomeworkAttachment } from '../lib/homeworkFiles';

interface HomeworkAttachmentButtonProps {
  homeworkId: string;
  attachmentUrl: string;
  label: string;
  className?: string;
}

export const HomeworkAttachmentButton: React.FC<HomeworkAttachmentButtonProps> = ({
  homeworkId,
  attachmentUrl,
  label,
  className = '',
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleDownload = async () => {
    if (loading) return;
    setLoading(true);
    setError('');
    try {
      await downloadHomeworkAttachment(homeworkId, attachmentUrl);
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : 'Unable to download the homework attachment.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <span className="inline-flex flex-col items-start">
      <button
        type="button"
        disabled={loading}
        onClick={() => void handleDownload()}
        className={`inline-flex items-center gap-1.5 text-xs font-medium text-[#2563EB] hover:underline disabled:opacity-60 ${className}`}
      >
        <Paperclip className="w-3.5 h-3.5" />
        <span>{loading ? 'Preparing download…' : label}</span>
      </button>
      {error && <span role="alert" className="mt-1 text-xs text-[#B91C1C]">{error}</span>}
    </span>
  );
};
