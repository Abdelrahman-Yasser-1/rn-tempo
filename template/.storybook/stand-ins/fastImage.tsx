import type { ImageProps } from 'react-native';

import { Image } from '../../node_modules/react-native-unistyles/lib/module/components/native/Image';

function FastImage(props: ImageProps) {
  return <Image {...props} />;
}

export default Object.assign(FastImage, {
  resizeMode: { contain: 'contain', cover: 'cover', stretch: 'stretch', center: 'center' },
  priority: { low: 'low', normal: 'normal', high: 'high' },
  cacheControl: { immutable: 'immutable', web: 'web', cacheOnly: 'cacheOnly' },
  preload: () => {},
});
