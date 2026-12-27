import { render, screen } from '@testing-library/react-native';
import { createElement, useState } from 'react';
import { Text } from 'react-native'; // eslint-disable-line rn-tempo/restricted-syntax -- the reader must work with any component

import { describeStoryFile, readExamples, type StoryFile } from './storyReader';

type LabelProps = Readonly<{ label: string; tone?: string }>;

const text = (words: string) => createElement(Text, null, words);
const Label = ({ label, tone = 'plain' }: LabelProps) => text(`${label} ${tone}`);

const draw = async (file: StoryFile) => {
  const drawn = readExamples(file).map(({ id, Component, args }) =>
    createElement(Component, { key: id, ...args }),
  );
  await render(createElement(Text, null, ...drawn));
};

describe('describeStoryFile', () => {
  it('AC-1: names a shared component after its file', () => {
    expect(describeStoryFile('./shared/components/TextField/TextField.stories.tsx')).toEqual({
      path: './shared/components/TextField/TextField.stories.tsx',
      name: 'TextField',
      group: 'shared',
    });
  });

  it('AC-1: groups a component of a feature under that feature', () => {
    expect(
      describeStoryFile('./features/onboarding/components/PageDots/PageDots.stories.tsx'),
    ).toMatchObject({ name: 'PageDots', group: 'onboarding' });
  });
});

describe('readExamples', () => {
  const file = {
    default: { title: 'Display/Label', component: Label, args: { label: 'Hello' } },
    Playground: {},
    WithTone: { args: { tone: 'loud' } },
  };

  it('AC-1: finds every example, with a readable name', () => {
    expect(readExamples(file).map(({ id, title }) => [id, title])).toEqual([
      ['Playground', 'Playground'],
      ['WithTone', 'With tone'],
    ]);
  });

  it('AC-1: starts with the playground, because Metro hands the examples over by alphabet', () => {
    const byAlphabet = { default: {}, Disabled: {}, Playground: {}, WithTone: {} };
    expect(readExamples(byAlphabet).map(({ id }) => id)).toEqual([
      'Playground',
      'Disabled',
      'WithTone',
    ]);
  });

  it('AC-1: draws the component with the values of the file and of the example', async () => {
    await draw(file);
    expect(screen.getByText('Hello plain')).toBeOnTheScreen();
    expect(screen.getByText('Hello loud')).toBeOnTheScreen();
  });

  it('AC-1: uses the render of the example before the one of the file', async () => {
    await draw({
      default: {
        component: Label,
        args: { label: 'A' },
        render: ({ label }: LabelProps) => text(`file ${label}`),
      },
      Own: { render: ({ label }: LabelProps) => text(`own ${label}`) },
      Shared: { args: { label: 'B' } },
    });
    expect(screen.getByText('own A')).toBeOnTheScreen();
    expect(screen.getByText('file B')).toBeOnTheScreen();
  });

  it('AC-1: knows which examples fill a whole page', () => {
    const page = { parameters: { layout: 'fullscreen' } };
    const isPage = (story: StoryFile) => readExamples(story).map((example) => example.isPage);
    expect(isPage({ default: page, Usual: {} })).toEqual([true]);
    expect(isPage({ default: {}, Usual: {}, Page: page })).toEqual([false, true]);
  });

  it('AC-1: lets a render use hooks of its own', async () => {
    const useCounter = () => {
      const [count] = useState(3);
      return text(`count ${String(count)}`);
    };
    await draw({ default: {}, Counter: { render: useCounter } });
    expect(screen.getByText('count 3')).toBeOnTheScreen();
  });
});
