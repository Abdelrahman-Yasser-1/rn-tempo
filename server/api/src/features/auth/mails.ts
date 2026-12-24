import type { Request } from 'express';

import type { CodePurpose } from '../../contract/auth.ts';
import type { Mail } from '../../shared/mailer.ts';

type Texts = Readonly<Record<CodePurpose, string> & { body: (code: string) => string }>;

/** The app's five languages. */
const TEXTS: Readonly<Record<string, Texts>> = {
  en: {
    register: 'Your code to confirm your email',
    'reset-password': 'Your code to reset the password',
    body: (code) =>
      `Your code is ${code}. It works for 10 minutes.\n\nIf you did not ask for it, ignore this email.`,
  },
  ar: {
    register: 'رمز تأكيد بريدك الإلكتروني',
    'reset-password': 'رمز إعادة تعيين كلمة المرور',
    body: (code) => `رمزك هو ${code}. وهو صالح لمدة 10 دقائق.\n\nإذا لم تطلبه فتجاهل هذه الرسالة.`,
  },
  es: {
    register: 'Tu código para confirmar el correo',
    'reset-password': 'Tu código para restablecer la contraseña',
    body: (code) =>
      `Tu código es ${code}. Sirve durante 10 minutos.\n\nSi no lo has pedido, ignora este correo.`,
  },
  de: {
    register: 'Dein Code zur Bestätigung der E-Mail-Adresse',
    'reset-password': 'Dein Code zum Zurücksetzen des Passworts',
    body: (code) =>
      `Dein Code ist ${code}. Er gilt 10 Minuten.\n\nWenn du ihn nicht angefordert hast, ignoriere diese E-Mail.`,
  },
  fr: {
    register: 'Votre code pour confirmer votre adresse e-mail',
    'reset-password': 'Votre code pour réinitialiser le mot de passe',
    body: (code) =>
      `Votre code est ${code}. Il est valable 10 minutes.\n\nSi vous ne l’avez pas demandé, ignorez cet e-mail.`,
  },
};

/** The language that the app asks for, or English. */
export function mailLanguage(request: Request): string {
  return request.acceptsLanguages(Object.keys(TEXTS)) || 'en';
}

export function codeMail(
  options: Readonly<{ to: string; code: string; purpose: CodePurpose; language: string }>,
): Mail {
  const texts = TEXTS[options.language] ?? TEXTS['en'];
  if (!texts) {
    throw new Error('The English mail texts are missing');
  }
  return { to: options.to, subject: texts[options.purpose], text: texts.body(options.code) };
}
