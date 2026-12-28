'use client';

import type { InputHTMLAttributes } from 'react';

import { useLanguage } from '../../lib/i18n/language-context';
import { TextInput } from './Field';
import { phoneInputStyle } from './field.styles';

/**
 * A telephone box.
 *
 * ⚠️ «+962-7-...» begins with a sign and digits, which have no direction of their own, so on an
 * Arabic screen both the hint and what is typed were drawn backwards. The value reads left to right
 * here and the box still starts at the reader's side.
 */
export function PhoneInput({
  style,
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  const { language } = useLanguage();
  return (
    <TextInput
      placeholder="+962-7-..."
      {...rest}
      type="tel"
      dir="ltr"
      style={phoneInputStyle(language === 'AR', style)}
    />
  );
}
