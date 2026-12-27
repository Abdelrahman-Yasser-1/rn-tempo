declare module '*.css';
// The package has no types. Its stand-in has the types of `react-native`, which it copies.
declare module '*/react-native-web/dist/index';
// The views of `react-native` that know the styles of Unistyles. Their own types need those of a browser.
declare module '*/react-native-unistyles/lib/module/components/native/Image' {
  export { Image } from 'react-native';
}
declare module '*/react-native-unistyles/lib/module/components/native/ScrollView' {
  export { ScrollView } from 'react-native';
}
declare module '*/react-native-unistyles/lib/module/components/native/View' {
  export { View } from 'react-native';
}
