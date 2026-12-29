import { fadeInto, groundLight, heroGradient } from './gradients';
import { darkTheme, lightTheme } from './themes';

describe('gradients', () => {
  test('AC-17: the light on a hero falls from where the text starts', () => {
    const { heroFrom, heroTo } = lightTheme.colors;
    expect(heroGradient(lightTheme, false)).toBe(
      `linear-gradient(135deg, ${heroFrom} 0%, ${heroTo} 78%)`,
    );
    expect(heroGradient(darkTheme, true)).toMatch(/^linear-gradient\(225deg, /);
  });

  test('AC-17: the light on a ground ends in the color of the ground', () => {
    expect(groundLight('#FCF5F6', '#F7E3E6')).toBe(
      'radial-gradient(circle at 50% 42%, #FCF5F6 0%, #F7E3E6 75%)',
    );
  });

  test('AC-17: a fade starts with the same color, only clear, so it has no grey in it', () => {
    expect(fadeInto('#F4F4F5')).toBe('linear-gradient(to bottom, #F4F4F500 0%, #F4F4F5 70%)');
  });
});
