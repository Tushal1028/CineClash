'use client';
import { useState } from 'react';
import { useGame } from '@/lib/store';
import { Icon } from '@/components/ui/Icon';

export function RoomCode({ code }: { code: string }) {
  const [copied, setCopied] = useState(false);
  const setNotice = useGame((s) => s.setNotice);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setNotice(`Room code: ${code}`);
    }
  };
  return (
    <button onClick={copy} className="sticker group flex items-center gap-3 px-4 py-2 transition hover:-translate-y-0.5" title="Copy room code">
      <span className="text-[10px] font-bold uppercase leading-tight tracking-widest text-ink/60">Room<br />code</span>
      <span className="text-3xl font-bold tracking-[.25em] text-ink">{code}</span>
      <span className="inline-flex items-center gap-1 rounded-lg bg-ink px-2 py-1 text-xs font-bold text-white"><Icon name={copied ? 'check' : 'copy'} size={13} strokeWidth={3} />{copied ? 'Copied' : 'Copy'}</span>
    </button>
  );
}
