import { appPrivacy } from './index';

const mockRemove = jest.fn();
const mockNative = {
  setContentHidden: jest.fn(),
  onLeave: jest.fn<{ remove: () => void }, [() => void]>(() => ({ remove: mockRemove })),
  onReturn: jest.fn<{ remove: () => void }, [(away: number) => void]>(() => ({
    remove: mockRemove,
  })),
};
// eslint-disable-next-line @typescript-eslint/naming-convention -- jest.mock factories only see names that start with mock
let mockHasModule = true;
jest.mock('./NativeAppPrivacy', () => ({
  __esModule: true,
  get default() {
    return mockHasModule ? mockNative : null;
  },
}));

beforeEach(() => {
  jest.clearAllMocks();
  mockHasModule = true;
});

test('AC-4: hides the content and shows it again', () => {
  appPrivacy.setContentHidden(true);
  expect(mockNative.setContentHidden).toHaveBeenLastCalledWith(true);
  appPrivacy.setContentHidden(false);
  expect(mockNative.setContentHidden).toHaveBeenLastCalledWith(false);
});

test('AC-3: tells about leaving and coming back until it is stopped', () => {
  const onLeave = jest.fn();
  const onReturn = jest.fn();
  const stopLeave = appPrivacy.onLeave(onLeave);
  const stopReturn = appPrivacy.onReturn(onReturn);
  mockNative.onLeave.mock.lastCall?.[0]();
  mockNative.onReturn.mock.lastCall?.[0](1200);
  expect(onLeave).toHaveBeenCalledTimes(1);
  expect(onReturn).toHaveBeenCalledWith(1200);
  stopLeave();
  stopReturn();
  expect(mockRemove).toHaveBeenCalledTimes(2);
});

test('does nothing in a build without the native part', () => {
  mockHasModule = false;
  appPrivacy.setContentHidden(true);
  appPrivacy.onLeave(jest.fn())();
  appPrivacy.onReturn(jest.fn())();
  expect(mockNative.onLeave).not.toHaveBeenCalled();
});
