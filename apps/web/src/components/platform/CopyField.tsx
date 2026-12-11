'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { toast } from '@/lib/toast';

/** Read-only value with a Copy button (temp passwords, URLs). */
export function CopyField({
  label,
  value,
  mono = true,
}: {
  label: string;
  value: string;
  mono?: boolean;
}) {
  const [copied, setCopied] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      toast.success(`${label} copied`);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error('Couldn’t copy. Select the text and copy it yourself.');
    }
  };
  return (
    <div>
      <p className="mb-1.5 text-sm font-medium text-ink">{label}</p>
      <div className="flex items-stretch gap-2">
        <output
          className={`flex min-h-10 flex-1 items-center break-all rounded-lg border border-line bg-surface px-3 text-sm text-ink select-all ${mono ? 'font-mono' : ''}`}
        >
          {value}
        </output>
        <Button
          variant="outline"
          onClick={copy}
          leftIcon={copied ? <Check /> : <Copy />}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          {copied ? 'Copied' : 'Copy'}
        </Button>
      </div>
    </div>
  );
}
