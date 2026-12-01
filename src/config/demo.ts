// Configuration for the optional one-tap demo instance.
//
// These values are injected at bundle time by
// babel-plugin-transform-inline-environment-variables (see babel.config.js)
// from CI secrets, so no credentials live in this repository. When the
// variables are absent the references below inline to `undefined`, the demo
// is reported as unconfigured, and the UI hides the demo entry point.

const url = process.env.BAMBUDDY_DEMO_URL ?? '';
const username = process.env.BAMBUDDY_DEMO_USERNAME ?? '';
const password = process.env.BAMBUDDY_DEMO_PASSWORD ?? '';

/**
 * Jest sets `process.env.NODE_ENV = 'test'` before any module is loaded; React
 * Native's core polyfill assigns 'development' or 'production' from `__DEV__`
 * in a real bundle (Libraries/Core/setUpGlobals.js). This variable is not in
 * babel.config.js's `include` list, so the lookup survives into the bundle and
 * resolves against that polyfilled object.
 *
 * The guard exists because the suite renders the real ServerSetupScreen while
 * CI still exports the demo secrets: without it the demo button shows up in
 * tests meant to cover the ordinary server-setup form, and a tap there logs in
 * against the hosted demo instead of exercising manual entry. Specs that care
 * about the demo flow mock this module with their own fixture credentials.
 */
const enabledInTests = process.env.NODE_ENV !== 'test';

export const demoConfig = {
  url: enabledInTests ? url.replace(/\/+$/, '') : '',
  username: enabledInTests ? username : '',
  password: enabledInTests ? password : '',
} as const;

/**
 * True only when a complete demo configuration was baked into this build.
 * Callers must check this before showing any demo affordance.
 */
export function isDemoConfigured(): boolean {
  return Boolean(demoConfig.url && demoConfig.username && demoConfig.password);
}

/**
 * The demo sign-in identity, resolved at call time rather than at module load.
 *
 * ServerSetupScreen must not read `demoConfig` while rendering: the real
 * module freezes whatever the bundler inlined into the module graph, so a
 * spec that mocks this module has to supply every entry point the screen uses
 * or the screen ends up calling an undefined export.
 */
export function demoCredentials(): {
  url: string;
  username: string;
  password: string;
} {
  if (!isDemoConfigured()) {
    return { url: '', username: '', password: '' };
  }
  return { url: demoConfig.url, username: demoConfig.username, password: demoConfig.password };
}
