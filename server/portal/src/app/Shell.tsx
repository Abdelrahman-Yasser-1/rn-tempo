import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { NavLink, Outlet, useLocation } from 'react-router';

import { useSession, useSignOut, type Session } from '../features/session/session.ts';
import { SignInPage } from '../features/session/SignInPage.tsx';
import { LanguageSelect } from '../shared/i18n/LanguageSelect.tsx';
import { ErrorNotice, QueryView } from '../shared/ui/Message.tsx';
import { pages } from './pages.tsx';
import styles from './Shell.module.css';

function SignedIn({ session }: { session: Session }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const signOut = useSignOut();
  // Open for one page only: choosing a link closes the menu.
  const [menuFor, setMenuFor] = useState<string>();
  const isMenuOpen = menuFor === pathname;
  const main = useRef<HTMLElement>(null);
  const shown = useRef(pathname);

  // A new page: keyboards and screen readers continue there, not in the menu.
  useEffect(() => {
    if (shown.current !== pathname) {
      shown.current = pathname;
      main.current?.focus();
    }
  }, [pathname]);

  return (
    <div className={styles['shell']}>
      <a className={styles['skip']} href="#main">
        {t('nav.skip')}
      </a>
      <div className={styles['rail']}>
        <div className={styles['brand']}>
          <div>
            <strong>{t('portal')}</strong>
            {/* Tells staging and production apart before somebody changes the wrong one. */}
            <span dir="ltr">{window.location.host}</span>
          </div>
          <button
            type="button"
            className={styles['menuButton']}
            aria-expanded={isMenuOpen}
            aria-controls="menu"
            onClick={() => {
              setMenuFor(isMenuOpen ? undefined : pathname);
            }}
          >
            {t('nav.menu')}
          </button>
        </div>
        <div id="menu" className={styles['menu']} data-open={isMenuOpen}>
          <nav aria-label={t('nav.label')}>
            <ul className={styles['links']}>
              {pages.map(({ path, label, permission }) =>
                label && session.permissions.includes(permission) ? (
                  <li key={path}>
                    <NavLink to={path} className={styles['link']}>
                      {t(`nav.${label}`)}
                    </NavLink>
                  </li>
                ) : null,
              )}
            </ul>
          </nav>
          <div className={styles['person']}>
            <p>
              <strong>{session.name}</strong>
              <br />
              {t(`roles.${session.role}`)}
            </p>
            <LanguageSelect />
            <button
              type="button"
              className={styles['signOut']}
              disabled={signOut.isPending}
              onClick={() => {
                signOut.mutate();
              }}
            >
              {t('signIn.signOut')}
            </button>
          </div>
        </div>
      </div>
      <main id="main" ref={main} tabIndex={-1} className={styles['main']}>
        <ErrorNotice error={signOut.error} />
        <Outlet />
      </main>
    </div>
  );
}

/** The menu around every page. Shows the sign-in at the same address, so that a link works after it. */
export function Shell() {
  const session = useSession();
  return (
    <QueryView query={session}>
      {(data) => (data ? <SignedIn session={data} /> : <SignInPage />)}
    </QueryView>
  );
}
