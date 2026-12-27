import { groupStoryFiles } from './groupStoryFiles';

const files = [
  './features/onboarding/components/PageDots/PageDots.stories.tsx',
  './shared/components/Text/Text.stories.tsx',
  './shared/components/Badge/Badge.stories.tsx',
  './features/auth/components/AuthLayout/AuthLayout.stories.tsx',
];

const names = (query: string) =>
  groupStoryFiles(files, query).map(({ group, files: found }) => [
    group,
    found.map(({ name }) => name),
  ]);

describe('groupStoryFiles', () => {
  it('AC-1: lists the shared components first, then every feature, by name', () => {
    expect(names('')).toEqual([
      ['shared', ['Badge', 'Text']],
      ['auth', ['AuthLayout']],
      ['onboarding', ['PageDots']],
    ]);
  });

  it.each(['page', ' DOTS '])('AC-1: finds a component by a part of its name: %j', (query) => {
    expect(names(query)).toEqual([['onboarding', ['PageDots']]]);
  });

  it('AC-1: finds all components of a feature by its name', () => {
    expect(names('auth')).toEqual([['auth', ['AuthLayout']]]);
  });

  it('is empty when nothing fits', () => {
    expect(names('zzz')).toEqual([]);
  });
});
