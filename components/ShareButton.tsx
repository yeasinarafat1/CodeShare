'use client';

// The project bar's Share button: creates the folder's share token on first
// use, copies /share/<token>, and offers Revoke while the link is live.
import React from 'react';
import { Check, Link2, Loader2, Unlink } from 'lucide-react';

import { createFolderShare, getFolderShare, revokeFolderShare } from '@/lib/actions/folders';
import { absoluteUrl, copyText } from '@/lib/clipboard';

interface ShareButtonProps {
  projectId: string;
  projectName: string;
}

const ShareButton: React.FC<ShareButtonProps> = ({ projectId, projectName }) => {
  const [token, setToken] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);

  // Already shared? Show Revoke right away.
  React.useEffect(() => {
    let alive = true;
    void getFolderShare(projectId).then((result) => {
      if (alive && result.success) {
        setToken(result.data.token);
      }
    });
    return () => {
      alive = false;
    };
  }, [projectId]);

  const share = async () => {
    setPending(true);
    setMessage(null);

    const result = await createFolderShare(projectId);
    setPending(false);

    if (!result.success) {
      setMessage(result.error);
      return;
    }

    setToken(result.data.token);
    const url = absoluteUrl(`/share/${result.data.token}`);
    if (await copyText(url)) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    }
  };

  const revoke = async () => {
    setPending(true);
    setMessage(null);

    const result = await revokeFolderShare(projectId);
    setPending(false);

    if (!result.success) {
      setMessage(result.error);
      return;
    }
    setToken(null);
  };

  return (
    <div className="flex items-center gap-2">
      {message ? (
        <span className="max-w-[18rem] truncate text-xs text-red-300" title={message}>
          {message}
        </span>
      ) : null}

      {token ? (
        <button
          type="button"
          onClick={revoke}
          disabled={pending}
          title="Remove the share link"
          className="inline-flex items-center gap-1 rounded-lg border border-white/10 px-2.5 py-1.5 text-xs text-gray-300 transition-colors hover:border-red-500/30 hover:text-red-300 disabled:opacity-40"
        >
          <Unlink size={13} /> Revoke link
        </button>
      ) : null}

      <button
        type="button"
        onClick={share}
        disabled={pending}
        title={`Copy a read-only link that lets anyone read the files in ${projectName}`}
        className="inline-flex items-center gap-1.5 rounded-lg bg-white/10 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-white/20 disabled:opacity-40"
      >
        {pending ? (
          <Loader2 size={13} className="animate-spin" />
        ) : copied ? (
          <Check size={13} className="text-green-400" />
        ) : (
          <Link2 size={13} />
        )}
        {copied ? 'Copied' : 'Share'}
      </button>
    </div>
  );
};

export default ShareButton;
