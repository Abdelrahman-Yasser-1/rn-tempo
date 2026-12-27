import { minTouchTargetFor } from './touch';

describe('minTouchTargetFor', () => {
  it('AC-3: follows the platform: 44 points on an iPhone, 48 on Android', () => {
    expect(minTouchTargetFor('ios')).toBe(44);
    expect(minTouchTargetFor('android')).toBe(48);
  });
});
