import { create } from 'zustand';

type FrameRateState = {
  /** Off after every start of the app: measuring is something you do on purpose. */
  isShown: boolean;
  setShown: (isShown: boolean) => void;
};

/** Whether the frame rate is shown over the app. The debug menu switches it. */
export const useFrameRateStore = create<FrameRateState>()((set) => ({
  isShown: false,
  setShown: (isShown) => {
    set({ isShown });
  },
}));
