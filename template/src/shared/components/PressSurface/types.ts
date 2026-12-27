import type { ReactNode } from 'react';
import type { PressableProps, StyleProp, ViewStyle } from 'react-native';

export type PressSurfaceProps = Readonly<
  Omit<PressableProps, 'children' | 'style'> & {
    /** The shape: background, corner, padding. Round ones need `overflow: 'hidden'` for the ripple. */
    style?: StyleProp<ViewStyle>;
    /** Place in the layout, around the shape. */
    outerStyle?: StyleProp<ViewStyle>;
    /** Usually the colour of the content. Defaults to the colour of text. */
    rippleColor?: string;
    children: ReactNode;
  }
>;
