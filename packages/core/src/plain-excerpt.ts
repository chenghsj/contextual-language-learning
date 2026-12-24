/**
 * Readable one-paragraph preview of a Markdown excerpt. Display only: stored summaries are
 * hashed and compared, so they must keep the original text. Excerpts can end mid-syntax.
 */
export function plainExcerpt(markdown: string): string {
  return (
    markdown
      .replace(/^\s*(`{3,}|~{3,}).*$/gm, "")
      .replace(/^\s*(?:[-*_]\s*){3,}$/gm, "")
      .replace(/^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/gm, "")
      .replace(/!\[[^\]]*(?:\]\([^)]*(?:\)|$)|\]?$)/g, "")
      .replace(/\[([^\]]*)\]\([^)]*(?:\)|$)/g, "$1")
      .replace(/<\/?[a-z][^<>]*(?:>|$)/gi, "")
      // Block markers can nest, such as a heading or list inside a quote.
      .replace(/^\s*(?:(?:>|#{1,6}(?=\s)|[-*+](?=\s))\s*)+/gm, "")
      .replace(/^\s*\|(.*?)\|?\s*$/gm, (_, cells: string) => cells.replace(/\s*\|\s*/g, " "))
      .replace(/(`+)(.+?)\1/g, "$2")
      // No lookbehind: older Safari versions fail to parse it.
      .replace(/(\*{1,3}|~~)(\S|\S.*?\S)\1/g, "$2")
      .replace(/(^|[^\p{L}\p{N}_])(_{1,3})([^\s_]|[^\s_].*?[^\s_])\2(?![\p{L}\p{N}_])/gu, "$1$3")
      .replace(/\\([\\`*_{}[\]()#+\-.!|<>~])/g, "$1")
      .replace(/\s+/g, " ")
      .trim()
  );
}
