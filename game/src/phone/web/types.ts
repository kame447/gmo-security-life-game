/** In-game web DTOs. Pages are game data on reserved hostnames; nothing is fetched from the network. */
export interface WebLink {
  /** Text shown on the page. It may differ from where the link really goes. */
  label: string;
  /** Real destination. Opens the in-game page with this address, or a "not found" page. */
  href: string;
}
export interface WebPage {
  /** Shown in the address bar. Restricted to reserved hostnames (.example/.test/.invalid). */
  address: string;
  title: string;
  /** Site name shown above a search result, like "まちの図書館". Falls back to the hostname. */
  site?: string;
  /** One line under the title in search results. */
  summary: string;
  /** Extra words a search should find this page by. Not shown. */
  keywords: string[];
  /** When set, the page is found only if the whole query equals one of these (after normalizing); other words never match it. [] = never found by search. */
  exactQueries?: readonly string[];
  /** When the whole query is one of `queries`, order this page among equal exact matches by `rank` (lower first) instead of data order. */
  exactRank?: { queries: readonly string[]; rank: number };
  /** Return this same-origin representative for search hits on this page. Direct links still open this page. */
  searchRepresentative?: string;
  paragraphs: string[];
  links: WebLink[];
}
export interface WebContent { pages: WebPage[] }

/** What the web app shows. A page that is not in the game data still has its address, so the player can see it. */
export type WebView =
  | { kind: 'home' }
  | { kind: 'results'; query: string; results: WebPage[] }
  | { kind: 'page'; address: string; page: WebPage | null };
