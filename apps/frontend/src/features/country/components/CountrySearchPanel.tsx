type CountrySearchPanelProps = {
  query: string;
  onQueryChange: (query: string) => void;
};

export default function CountrySearchPanel({ query, onQueryChange }: CountrySearchPanelProps) {
  return (
    <div className="px-3 py-3 border-b border-border">
      <input
        type="text"
        value={query}
        onChange={(event) => onQueryChange(event.target.value)}
        placeholder="Search country / ISO"
        className="w-full rounded-md border border-border bg-background/80 px-2 py-1.5 text-xs text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40"
      />
    </div>
  );
}
