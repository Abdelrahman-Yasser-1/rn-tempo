import type { SharedValue } from 'react-native-reanimated';

import type { Fan, FanFace } from '@features/onboarding/constants';
import type { FanPlace } from '@features/onboarding/utils/fanPlaces';

export type CardFanProps = Readonly<{
  /** The five faces; the last one lies on top. */
  faces: Fan;
  /** The fan opens when its slide comes on the screen. */
  isOpen: boolean;
}>;

export type FanCardProps = Readonly<{
  face: FanFace;
  place: FanPlace;
  /** 0 is a closed pack, 1 an open fan. */
  open: SharedValue<number>;
}>;
