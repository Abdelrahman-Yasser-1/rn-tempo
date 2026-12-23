import { render, screen } from '@testing-library/react-native';

import { Panel } from './Panel';

describe('Panel', () => {
  it('AC-1: renders', () => {
    render(<Panel index={0} />);
    expect(screen.getByRole('text')).toBeTruthy();
  });
});
