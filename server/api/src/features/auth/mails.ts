import type { Request } from 'express';

import type { CodePurpose } from '../../contract/auth.ts';
import type { Mail } from '../../shared/mailer.ts';

type Texts = Readonly<
  Record<CodePurpose, string> & {
    body: (code: string) => string;
    changed: Readonly<{ subject: string; text: string }>;
  }
>;

/** The app's five languages. */
const TEXTS: Readonly<Record<string, Texts>> = {
  en: {
    register: 'Your code to confirm your email',
    'reset-password': 'Your code to reset the password',
    body: (code) =>
      `Your code is ${code}. It works for 10 minutes.\n\nIf you did not ask for it, ignore this email.`,
    changed: {
      subject: 'Your password was changed',
      text: 'The password of your account was changed. Your other devices have to sign in again.\n\nIf that was not you, choose a new password now with “Forgot password?” in the app.',
    },
  },
  ar: {
    register: 'رمز تأكيد بريدك الإلكتروني',
    'reset-password': 'رمز إعادة تعيين كلمة المرور',
    body: (code) => `رمزك هو ${code}. وهو صالح لمدة 10 دقائق.\n\nإذا لم تطلبه فتجاهل هذه الرسالة.`,
    changed: {
      subject: 'تم تغيير كلمة المرور',
      text: 'تم تغيير كلمة المرور لحسابك. يجب تسجيل الدخول من جديد على أجهزتك الأخرى.\n\nإذا لم تكن أنت من غيّرها فاختر كلمة مرور جديدة الآن عبر «نسيت كلمة المرور؟» في التطبيق.',
    },
  },
  es: {
    register: 'Tu código para confirmar el correo',
    'reset-password': 'Tu código para restablecer la contraseña',
    body: (code) =>
      `Tu código es ${code}. Sirve durante 10 minutos.\n\nSi no lo has pedido, ignora este correo.`,
    changed: {
      subject: 'Tu contraseña ha cambiado',
      text: 'La contraseña de tu cuenta ha cambiado. Tendrás que volver a iniciar sesión en tus otros dispositivos.\n\nSi no has sido tú, elige una nueva ahora con «¿Olvidaste tu contraseña?» en la app.',
    },
  },
  de: {
    register: 'Dein Code zur Bestätigung der E-Mail-Adresse',
    'reset-password': 'Dein Code zum Zurücksetzen des Passworts',
    body: (code) =>
      `Dein Code ist ${code}. Er gilt 10 Minuten.\n\nWenn du ihn nicht angefordert hast, ignoriere diese E-Mail.`,
    changed: {
      subject: 'Dein Passwort wurde geändert',
      text: 'Das Passwort deines Kontos wurde geändert. Auf deinen anderen Geräten musst du dich neu anmelden.\n\nWarst du das nicht? Dann wähle jetzt in der App über „Passwort vergessen?“ ein neues.',
    },
  },
  fr: {
    register: 'Votre code pour confirmer votre adresse e-mail',
    'reset-password': 'Votre code pour réinitialiser le mot de passe',
    body: (code) =>
      `Votre code est ${code}. Il est valable 10 minutes.\n\nSi vous ne l’avez pas demandé, ignorez cet e-mail.`,
    changed: {
      subject: 'Votre mot de passe a été modifié',
      text: 'Le mot de passe de votre compte a été modifié. Vous devrez vous reconnecter sur vos autres appareils.\n\nSi ce n’était pas vous, choisissez-en un nouveau maintenant avec « Mot de passe oublié ? » dans l’application.',
    },
  },
};

/** The language that the app asks for, or English. */
export function mailLanguage(request: Request): string {
  return request.acceptsLanguages(Object.keys(TEXTS)) || 'en';
}

function textsFor(language: string): Texts {
  const texts = TEXTS[language] ?? TEXTS['en'];
  if (!texts) {
    throw new Error('The English mail texts are missing');
  }
  return texts;
}

export function codeMail(
  options: Readonly<{ to: string; code: string; purpose: CodePurpose; language: string }>,
): Mail {
  const texts = textsFor(options.language);
  return { to: options.to, subject: texts[options.purpose], text: texts.body(options.code) };
}

/** For the owner of the account, in case somebody else changed the password. */
export function passwordChangedMail(to: string, language: string): Mail {
  return { to, ...textsFor(language).changed };
}
