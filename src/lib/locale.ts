/**
 * Household locale. The app is set up for Canada by default: Canadian products
 * rank first in food search and Open Food Facts lookups use the Canadian site.
 * Override with NEXT_PUBLIC_HOME_REGION (two-letter country code, e.g. "DE").
 */

const OFF_COUNTRY_TAGS: Record<string, string> = {
  CA: 'canada',
  US: 'united-states',
  GB: 'united-kingdom',
  DE: 'germany',
  FR: 'france',
  IT: 'italy',
  ES: 'spain',
  NL: 'netherlands',
  PL: 'poland',
  UA: 'ukraine',
  CH: 'switzerland',
  AU: 'australia',
  PH: 'philippines',
};

function resolveHomeRegion(): string {
  const raw = (process.env.NEXT_PUBLIC_HOME_REGION ?? '').trim().toUpperCase();
  return /^[A-Z]{2}$/.test(raw) ? raw : 'CA';
}

/** Two-letter country code, upper case (matches the catalog's `region` column). */
export const HOME_REGION = resolveHomeRegion();

/** Lower-case code for the Open Food Facts country site, e.g. ca.openfoodfacts.org. */
export const HOME_OFF_COUNTRY = HOME_REGION.toLowerCase();

/** Open Food Facts `countries_tags` fragment for the home country, e.g. "canada". */
export const HOME_OFF_COUNTRY_TAG = OFF_COUNTRY_TAGS[HOME_REGION] ?? HOME_OFF_COUNTRY;
