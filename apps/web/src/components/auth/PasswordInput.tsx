'use client';

import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input, type InputProps } from '@/components/ui/Input';

/** <Input type="password"> with a show/hide toggle. Works with react-hook-form's register(). */
export function PasswordInput(props: Omit<InputProps, 'type' | 'trailing'>) {
  const [visible, setVisible] = useState(false);
  return (
    <Input
      {...props}
      type={visible ? 'text' : 'password'}
      className="pr-11"
      trailing={
        <Button
          type="button"
          variant="ghost"
          size="icon"
          className="-mr-2 size-8 [&_svg]:size-4"
          aria-label={visible ? 'Hide password' : 'Show password'}
          aria-pressed={visible}
          onClick={() => setVisible((v) => !v)}
        >
          {visible ? <EyeOff /> : <Eye />}
        </Button>
      }
    />
  );
}
