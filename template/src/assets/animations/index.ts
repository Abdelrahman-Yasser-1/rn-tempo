import empty from './empty.json';
import error from './error.json';
import loader from './loader.json';
import offline from './offline.json';
import search from './search.json';
import splash from './splash.json';

/** The Lottie files of the app. Each paints itself with the theme: see `paintAnimation`. */
export const ANIMATIONS = { empty, error, loader, offline, search, splash };

export type AnimationName = keyof typeof ANIMATIONS;
