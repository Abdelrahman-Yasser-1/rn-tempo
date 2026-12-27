// The browser version of the package. Its main file asks for a native module first.
import { createMMKV as create } from '../../node_modules/react-native-mmkv/lib/createMMKV/createMMKV.web';

export { deleteMMKV } from '../../node_modules/react-native-mmkv/lib/deleteMMKV/deleteMMKV.web';
export { existsMMKV } from '../../node_modules/react-native-mmkv/lib/existsMMKV/existsMMKV.web';

/** Without the encryption key, which a browser cannot use. */
export const createMMKV = ({ id }: Readonly<{ id: string }>) => create({ id });
