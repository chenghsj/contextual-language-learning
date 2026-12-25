export type SearchableOption = {
  value: string;
  label: string;
  keywords?: readonly string[];
  searchOnly?: boolean;
};

function normalizeSearch(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase().trim();
}

export function filterSearchableOptions<T extends SearchableOption>(
  options: readonly T[],
  query: string,
): T[] {
  const search = normalizeSearch(query);
  if (!search) return options.filter(option => !option.searchOnly);
  return options.filter(option =>
    [option.label, option.value, ...(option.keywords ?? [])].some(text =>
      normalizeSearch(text).includes(search),
    ),
  );
}
