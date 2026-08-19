/**
 * A `session.user_agent` string → something a person recognises.
 *
 * Twenty lines of our own rather than a UA-parsing dependency (CLAUDE.md rule
 * 25): the account screen only has to answer "was that me, on my phone?", which
 * needs a browser name and a platform name and nothing else. A full parser
 * ships a megabyte of device tables to tell us the same two words.
 *
 * Both values are PROPER NOUNS and are deliberately not translated — "Chrome"
 * is Chrome in Bangla too. The caller composes them with `t()` and falls back
 * to a dictionary string when both are null.
 *
 * ORDER MATTERS in both tables. Every Chromium browser also says `Chrome`, and
 * every one of them also says `Safari`, so the specific brands are tested
 * first and the generic ones are the fallthrough.
 */

export type DeviceName = {
  browser: string | null
  platform: string | null
}

const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bEdgi?[A-Za-z]*\//, 'Edge'],
  [/\bOPR\/|\bOpera\b/, 'Opera'],
  [/\bSamsungBrowser\//, 'Samsung Internet'],
  [/\bUCBrowser\//, 'UC Browser'],
  [/\bFirefox\/|\bFxiOS\//, 'Firefox'],
  [/\bCriOS\/|\bChrome\//, 'Chrome'],
  [/\bSafari\//, 'Safari'],
  [/\bcurl\/|\bWget\//, 'curl'],
]

const PLATFORMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bAndroid\b/, 'Android'],
  [/\b(iPhone|iPad|iPod)\b/, 'iOS'],
  [/\bWindows NT\b/, 'Windows'],
  [/\bCrOS\b/, 'ChromeOS'],
  [/\bMac OS X\b|\bMacintosh\b/, 'macOS'],
  [/\bLinux\b/, 'Linux'],
]

function firstMatch(
  table: ReadonlyArray<readonly [RegExp, string]>,
  value: string,
): string | null {
  for (const [pattern, label] of table) {
    if (pattern.test(value)) return label
  }
  return null
}

export function describeUserAgent(userAgent: string | null): DeviceName {
  if (!userAgent) return { browser: null, platform: null }
  const value = userAgent.slice(0, 400)
  return {
    browser: firstMatch(BROWSERS, value),
    platform: firstMatch(PLATFORMS, value),
  }
}
