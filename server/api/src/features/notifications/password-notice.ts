import type { Locale } from '../../contract/content.ts';
import type { Topic } from '../../contract/notifications.ts';
import type { Tables } from '../../shared/database.ts';

/** Not the text of the mail: who reads this one is signed in, and can change the password again. */
const TEXTS: Readonly<Record<Locale, Readonly<{ title: string; body: string }>>> = {
  en: {
    title: 'Your password was changed',
    body: 'Your other devices have to sign in again. If that was not you, change your password now.',
  },
  ar: {
    title: 'تم تغيير كلمة المرور',
    body: 'يجب تسجيل الدخول من جديد على أجهزتك الأخرى. إذا لم تكن أنت من غيّرها فغيّر كلمة المرور الآن.',
  },
  es: {
    title: 'Tu contraseña ha cambiado',
    body: 'Tendrás que volver a iniciar sesión en tus otros dispositivos. Si no has sido tú, cambia la contraseña ahora.',
  },
  de: {
    title: 'Dein Passwort wurde geändert',
    body: 'Auf deinen anderen Geräten musst du dich neu anmelden. Warst du das nicht? Dann ändere dein Passwort jetzt.',
  },
  fr: {
    title: 'Votre mot de passe a été modifié',
    body: 'Vous devrez vous reconnecter sur vos autres appareils. Si ce n’était pas vous, changez votre mot de passe maintenant.',
  },
};

/** Tells a person that their password changed. Pass the tables of the transaction that changes it. */
export async function notifyPasswordChanged(tables: Tables, userId: number): Promise<void> {
  await tables.Notification.create({
    userId,
    topic: 'account' satisfies Topic,
    texts: TEXTS,
    link: 'settings/change-password',
    automatic: true,
  });
}
