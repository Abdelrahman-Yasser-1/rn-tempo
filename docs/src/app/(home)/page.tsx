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
const link =
  'font-medium underline underline-offset-4 decoration-fd-primary/50 hover:decoration-fd-primary';

export default function HomePage() {
  return (
    <div className="flex-1 text-[17px] leading-relaxed">
      <section className="overflow-hidden bg-[#092a1e] text-[#f3fcf6]">
        <div
          className={`${wide} grid gap-x-16 gap-y-10 py-14 lg:grid-cols-[1fr_30rem] lg:grid-rows-[auto_1fr] lg:py-20`}
        >
          <div className="lg:pt-10">
            <h1 className="text-4xl leading-[1.08] font-semibold tracking-tight text-balance sm:text-6xl">
              Start with an app that already works
            </h1>
            <p className="mt-6 max-w-[34rem] text-lg text-[#dff6e7]">
              RN Tempo is a React Native template. A new project has sign-in, settings,
              notifications and five languages. Its tests, checks and docs come with it.
            </p>
            <div className="mt-8 flex flex-wrap gap-3 text-base font-medium">
              <Link
                href="/docs/getting-started/create-project"
                className="rounded-full bg-[#f3fcf6] px-6 py-2.5 text-[#092a1e] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3fcf6]"
              >
                Create a project
              </Link>
              <Link
                href="/docs"
                className="rounded-full border border-[#54c08a] px-6 py-2.5 hover:bg-[#104631] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#f3fcf6]"
              >
                Read the docs
              </Link>
            </div>
          </div>
          <PhonePreview />
        </div>
      </section>

      <section className={`${wide} py-20`}>
        <h2 className={heading}>What is already built</h2>
        {whatIsBuilt.map((group) => (
          <div key={group.title} className="mt-12 grid gap-x-10 gap-y-6 lg:grid-cols-[14rem_1fr]">
            <h3 className="text-lg font-semibold text-balance text-fd-primary">{group.title}</h3>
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
      </section>

      <section className="bg-[#f3fcf6] dark:bg-[#0c1a14]">
        <div className={`${wide} py-20`}>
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

      <section className={`${wide} py-20`}>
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
            <div className="max-sm:overflow-x-auto max-sm:rounded-lg">
              <ImageZoom
                src="/images/portal-content.webp"
                alt="The portal: an announcement with its text in five languages, and how it looks in the app"
                width={2360}
                height={2000}
                className="h-auto w-[46rem] max-w-none rounded-lg border sm:w-full sm:rounded-2xl"
              />
            </div>
          </Lightbox>
        </div>
      </section>

      <section className="bg-[#f3fcf6] dark:bg-[#0c1a14]">
        <div className={`${wide} grid gap-x-16 gap-y-8 py-20 lg:grid-cols-[2fr_3fr]`}>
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
