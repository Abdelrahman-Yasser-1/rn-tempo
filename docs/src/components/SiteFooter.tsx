import Image from 'next/image';
import Link from 'next/link';

import mark from '@/app/icon.svg';
import { footer } from '@/lib/footer';
import { product } from '@/lib/shared';

export function SiteFooter() {
  return (
    <footer className="border-t text-[15px]">
      <div className="mx-auto grid w-full max-w-6xl gap-10 px-4 py-14 sm:px-6 md:grid-cols-[2fr_3fr]">
        <div>
          <p className="flex items-center gap-2.5 text-lg font-semibold">
            {/* The name beside it says what the mark is, so it is decorative. */}
            <Image src={mark} alt="" width={28} height={28} unoptimized />
            {product}
          </p>
          <p className="mt-3 text-fd-muted-foreground">
            A React Native template that already works.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-8 sm:grid-cols-3">
          {footer.map(({ title, items }) => (
            <div key={title}>
              <h2 className="font-semibold">{title}</h2>
              <ul className="mt-3 space-y-2">
                {items.map(({ text, href }) => (
                  <li key={text}>
                    <Link
                      href={href}
                      className="text-fd-muted-foreground underline-offset-4 hover:text-fd-foreground hover:underline"
                    >
                      {text}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </nav>
      </div>
    </footer>
  );
}
