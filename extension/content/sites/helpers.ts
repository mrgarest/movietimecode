/**
 * Trimmed text of the first element of the selector, undefined if it is missing or empty.
 */
export const getText = (selector: string): string | undefined =>
  document.querySelector(selector)?.textContent?.trim() || undefined;

// Link to the movies of a year, e.g. https://uakino.best/find/year/2020/
export const YEAR_LINK = /:\/\/[a-z0-9.-]+\.[a-z0-9]+\/find\/year\/(\d+)\//i;

/**
 * Year of the movie from the HTML of the page: the first of the patterns that matches.
 * @param patterns Regular expressions with the year in the first group.
 */
export const findYear = (...patterns: RegExp[]): number | undefined => {
  const html = document.body.innerHTML;
  for (const pattern of patterns) {
    const year = Number(html.match(pattern)?.[1]);
    if (Number.isInteger(year) && year > 0) return year;
  }
  return undefined;
};
