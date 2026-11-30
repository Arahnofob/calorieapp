/** Extra prompt line asking Claude to answer in the household's UI language. */
export function aiLanguageInstruction(language: unknown): string {
  return language === 'uk'
    ? 'Write every food name, title and description in Ukrainian (українською мовою). Keep JSON keys in English.'
    : '';
}
