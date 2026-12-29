import { ServerCodeBlock } from 'fumadocs-ui/components/codeblock.rsc';
import { ImageZoom, Lightbox } from 'fumadocs-ui/components/image-zoom';
import Link from 'next/link';

import { ModuleSwitches } from '@/components/home/ModuleSwitches';
import { PhonePreview } from '@/components/home/PhonePreview';
import { startSteps, whatIsBuilt } from '@/lib/home';
import { settingsScreens } from '@/lib/modules';

const themes = { light: 'github-light', dark: 'github-dark' };
const wide = 'mx-auto w-full max-w-6xl px-4 sm:px-6';
const heading = 'text-3xl font-semibold tracking-tight text-balance';
const link = 'font-medium underline underline-offset-4 text-(--link)';

export default function HomePage() {
  return (
    <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 p-3 text-[17px] leading-relaxed sm:p-6 [&>section]:rounded-[32px] [&>section]:bg-(--surface)">
      <section className="overflow-hidden hero">
        <div
          className={`${wide} grid gap-x-16 gap-y-10 py-14 lg:grid-cols-[1fr_30rem] lg:grid-rows-[auto_1fr] lg:py-16`}
        >
          <div className="lg:pt-10">
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-6xl">
              Start with an app that already works
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg text-(--on-hero)">
              RN Tempo is a React Native template. A new project has sign-in, settings,
              notifications and five languages. Its tests, checks and docs come with it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3 text-base font-medium">
              <Link
                href="/docs/getting-started/create-project"
                className="rounded-full bg-(--on-hero) px-6 py-2.5 text-(--hero-to) hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--on-hero)"
              >
                Create a project
              </Link>
              <Link
                href="/docs"
                className="rounded-full border border-(--on-hero)/40 px-6 py-2.5 hover:bg-(--hero-from) focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--on-hero)"
              >
                Read the docs
              </Link>
            </div>
          </div>
          <PhonePreview />
        </div>
      </section>

      <section>
        <div className={`${wide} py-12`}>
          <h2 className={heading}>What is already built</h2>
          {whatIsBuilt.map((group) => (
            <div key={group.title} className="mt-12 grid gap-x-10 gap-y-6 lg:grid-cols-[14rem_1fr]">
              <h3 className="text-lg font-semibold text-balance text-fd-foreground">
                {group.title}
              </h3>
              <ul className="grid gap-x-10 gap-y-7 sm:grid-cols-2 md:grid-cols-3">
                {group.items.map((item) => (
                  <li key={item.name}>
                    <Link href={item.href} className={link}>
                      {item.name}
                    </Link>
                    <p className="mt-1 text-base text-fd-muted-foreground">{item.text}</p>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </section>

      <section>
        <div className={`${wide} py-12`}>
          <div className="mb-10 max-w-[42rem]">
            <h2 className={heading}>Take out what you do not need</h2>
            <p className="mt-4">
              Maps, push messages, the help center and more are modules. You choose them when you
              create the project. Later, one command removes a module with its files, its lines in
              shared files, its packages and its settings.{' '}
              <Link href="/docs/features" className={link}>
                See every module
              </Link>
            </p>
          </div>
          <ModuleSwitches parts={settingsScreens()} file="src/navigation/screensAboveTabs.ts" />
        </div>
      </section>

      <section>
        <div className={`${wide} py-12`}>
          <div className="mb-10 max-w-[42rem]">
            <h2 className={heading}>Add a server when you need one</h2>
            <p className="mt-4">
              A project can come with its own API, a PostgreSQL database and a portal. In the portal
              your team looks after users, writes messages, and changes content and app settings
              without a new version of the app.{' '}
              <Link href="/docs/server" className={link}>
                How the server works
              </Link>
            </p>
          </div>
          <div className="settle">
            <Lightbox>
              {/* On a phone the picture keeps a size that can be read, and moves under the finger. */}
              <div className="rounded-[20px] max-sm:overflow-x-auto">
                <ImageZoom
                  src="/images/portal-content.webp"
                  alt="The portal: an announcement with its text in five languages, and how it looks in the app"
                  width={2360}
                  height={2000}
                  className="h-auto w-[46rem] max-w-none rounded-[20px] border sm:w-full"
                />
              </div>
            </Lightbox>
          </div>
        </div>
      </section>

      <section>
        <div className={`${wide} grid gap-x-16 gap-y-8 py-12 lg:grid-cols-[2fr_3fr]`}>
          <div>
            <h2 className={heading}>Create your project</h2>
            <p className="mt-4">
              You need Node 24 and the tools for Android or iOS.{' '}
              <Link href="/docs/getting-started/prerequisites" className={link}>
                Check what is missing
              </Link>{' '}
              first.
            </p>
            <p className="mt-4">
              The template is a beta. The command asks for a name and for the parts you want, then
              makes the project and installs it.
            </p>
          </div>
          <ol className="min-w-0 list-decimal space-y-5 pl-6 marker:text-fd-muted-foreground">
            {startSteps.map((step) => (
              <li key={step.title} className="pl-1">
                {step.title}
                <ServerCodeBlock
                  code={step.command}
                  lang="bash"
                  themes={themes}
                  codeblock={{ className: 'wrap-lines my-2' }}
                />
              </li>
            ))}
            <li className="pl-1">
              Sign in with <code>emilys</code> and <code>emilyspass</code>. Next, read{' '}
              <Link href="/docs/walkthrough" className={link}>
                the walkthrough
              </Link>{' '}
              of the files, or the{' '}
              <Link href="/docs/architecture" className={link}>
                architecture
              </Link>
              .
            </li>
          </ol>
        </div>
      </section>
    </div>
  );
}
