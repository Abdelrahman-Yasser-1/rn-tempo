export const findBestLanguageTag = (tags: readonly string[]) => ({
  languageTag: tags[0] ?? 'en',
  isRTL: false,
});
export const getLocales = () => [
  { languageCode: 'en', countryCode: 'US', languageTag: 'en-US', isRTL: false },
];
export const getTimeZone = () => 'UTC';
export const uses24HourClock = () => true;
