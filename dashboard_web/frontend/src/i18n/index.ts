/**
 * Internationalization helper for plain-language strings catalog.
 * Defaults to strings.en.json, structured for modular localization expansion.
 */

import stringsEn from './strings.en.json';

type NestedCatalog = Record<string, any>;

const currentCatalog: NestedCatalog = stringsEn;

/**
 * Retrieves and formats a localized string from the string catalog.
 *
 * @param path Dot-separated path to string key (e.g. 'tier.T1.title')
 * @param params Optional template substitution dictionary (e.g. { n: 15 })
 * @returns Formatted localized string
 */
export function t(path: string, params?: Record<string, any>): string {
  const keys = path.split('.');
  let current: any = currentCatalog;

  for (const k of keys) {
    if (current && typeof current === 'object' && k in current) {
      current = current[k];
    } else {
      return path; // Fallback to key if not found
    }
  }

  if (typeof current !== 'string') {
    return path;
  }

  let result = current;

  // Handle ICU plural shorthand if present: {k, plural, one {X} other {Y}}
  if (params && 'k' in params) {
    const pluralMatch = result.match(/\{k,\s*plural,\s*one\s*\{([^}]+)\}\s*other\s*\{([^}]+)\}\}/);
    if (pluralMatch) {
      const isOne = Number(params.k) === 1;
      const replacement = isOne ? pluralMatch[1] : pluralMatch[2];
      result = result.replace(pluralMatch[0], replacement);
    }
  }

  // Format simple placeholders: {paramName}
  if (params) {
    for (const [pKey, pVal] of Object.entries(params)) {
      const regex = new RegExp(`\\{${pKey}\\}`, 'g');
      result = result.replace(regex, String(pVal));
    }
  }

  return result;
}

export default t;
