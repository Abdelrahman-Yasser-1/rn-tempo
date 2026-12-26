import { inputAlignment } from './inputAlignment';

describe('inputAlignment', () => {
  it('starts at the right on an iPhone in a right-to-left language', () => {
    expect(inputAlignment(true, 'ios')).toEqual({ textAlign: 'right' });
  });

  it('leaves it to the phone everywhere else', () => {
    expect(inputAlignment(false, 'ios')).toEqual({});
    expect(inputAlignment(true, 'android')).toEqual({});
    expect(inputAlignment(false, 'android')).toEqual({});
  });
});
