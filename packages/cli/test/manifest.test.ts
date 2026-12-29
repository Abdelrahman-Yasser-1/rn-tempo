import { describe, expect, it } from 'vitest';
import { FEATURE_NAMES, type FeatureManifest, type FeatureName } from '@rn-tempo/contracts';

import { CliError } from '../src/lib/errors.ts';
import { defaultFeatures, loadManifests, parseManifest, planRemoval, resolveSelection } from '../src/lib/manifest.ts';
import { TEMPLATE_DIR } from './helpers.ts';

const base = (name: FeatureName, extra: Partial<FeatureManifest> = {}): FeatureManifest => ({
  name,
  title: name,
  description: name,
  defaultEnabled: true,
  requires: [],
  conflicts: [],
  deleteGlobs: [],
  dependencies: [],
  devDependencies: [],
  envKeys: [],
  jsonPatches: [],
  postRemove: [],
  docs: `/docs/features/${name}`,
  ...extra,
});

const manifests = new Map<FeatureName, FeatureManifest>([
  ['samples', base('samples', { requires: ['storybook'] })],
  ['storybook', base('storybook')],
  ['maestro', base('maestro', { requires: ['samples'] })],
  ['ssl-pinning', base('ssl-pinning', { conflicts: ['device-integrity'] })],
  ['device-integrity', base('device-integrity')],
]);

describe('loadManifests', () => {
  it('loads and validates every template manifest', async () => {
    const loaded = await loadManifests(TEMPLATE_DIR);
    expect([...loaded.keys()].sort()).toEqual([...FEATURE_NAMES].sort());
    const defaults = defaultFeatures(loaded);
    expect(defaults).toEqual(expect.arrayContaining(['app-icons', 'app-lock', 'notification-center', 'help-center', 'samples', 'cms', 'file-picker']));
    // Only for some apps, or useless without an account at another company.
    for (const optional of ['dynamic-forms', 'webview', 'maps', 'firebase-core', 'push-notifications', 'crashlytics', 'remote-themes']) expect(defaults).not.toContain(optional);
  });

  it('describes cms as a module that owns its code, locales and env keys', async () => {
    const cms = (await loadManifests(TEMPLATE_DIR)).get('cms');
    expect(cms?.deleteGlobs).toEqual(['src/services/cms/**', 'src/features/whats-new/**', 'src/locales/{en,ar,es,de,fr}/whats-new.json', 'e2e/flows/cms-whats-new.yaml']);
    expect(cms?.envKeys).toEqual(['CMS_PROVIDER', 'CMS_BASE_URL', 'CMS_PROJECT_ID', 'CMS_DATASET', 'CMS_API_VERSION']);
    expect(cms?.jsonPatches).toEqual([]); // backend/backend.json is shared infrastructure the CLI never rewrites
  });

  it('does not take cms away from under the help center', async () => {
    const loaded = await loadManifests(TEMPLATE_DIR);
    expect(() => planRemoval(loaded, [...FEATURE_NAMES], ['cms'])).toThrowError(
      expect.objectContaining({ details: ['"help-center" requires "cms"'] }) as Error,
    );
    expect(planRemoval(loaded, [...FEATURE_NAMES], ['cms', 'help-center']).remove).toEqual(['help-center', 'cms']);
    expect(resolveSelection(loaded, ['help-center']).added).toEqual(['cms']);
  });

  it('rejects a manifest with unknown fields', () => {
    expect(() => parseManifest({ ...base('samples'), extra: 1 }, 'x.json')).toThrow(CliError);
  });
});

describe('resolveSelection', () => {
  it('adds required features and reports them', () => {
    const result = resolveSelection(manifests, ['maestro']);
    expect(result.features).toEqual(['samples', 'storybook', 'maestro']);
    expect(result.added).toEqual(['samples', 'storybook']);
  });

  it('throws on conflicts', () => {
    expect(() => resolveSelection(manifests, ['ssl-pinning', 'device-integrity'])).toThrow(/conflict/);
  });
});

describe('planRemoval', () => {
  const enabled: FeatureName[] = ['samples', 'storybook', 'maestro'];

  it('refuses to remove a feature that a kept feature requires', () => {
    expect(() => planRemoval(manifests, enabled, ['storybook'])).toThrowError(
      expect.objectContaining({ details: ['"samples" requires "storybook"'] }) as Error,
    );
  });

  it('orders dependents before the features they require', () => {
    const plan = planRemoval(manifests, enabled, ['storybook', 'samples', 'maestro']);
    expect(plan.remove).toEqual(['maestro', 'samples', 'storybook']);
    expect(plan.keep).toEqual([]);
  });

  it('ignores features that are not enabled', () => {
    expect(planRemoval(manifests, ['storybook'], ['maestro']).remove).toEqual([]);
  });
});
