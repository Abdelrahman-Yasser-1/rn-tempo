/* eslint-disable project-structure/folder-structure -- Codegen specs must use a Native-prefixed filename. */
import { TurboModuleRegistry, type CodegenTypes, type TurboModule } from 'react-native';

// eslint-disable-next-line @typescript-eslint/consistent-type-definitions -- RN Codegen requires an interface extending TurboModule.
export interface Spec extends TurboModule {
  setContentHidden(isHidden: boolean): void;
  readonly onLeave: CodegenTypes.EventEmitter<void>;
  /** Milliseconds away, on a clock that no person can change. */
  readonly onReturn: CodegenTypes.EventEmitter<number>;
}

// eslint-disable-next-line import-x/no-default-export -- RN Codegen reads the registry call from the default export.
export default TurboModuleRegistry.get<Spec>('AppPrivacyModule');
