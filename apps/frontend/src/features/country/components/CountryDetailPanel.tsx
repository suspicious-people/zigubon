type CountryDetailPanelProps = {
  countryName: string;
  countryCode: string;
  overview: string;
};

export default function CountryDetailPanel({
  countryName,
  countryCode,
  overview,
}: CountryDetailPanelProps) {
  return (
    <section className="rounded-xl border border-white/10 bg-white/5 p-4 text-white">
      <p className="text-xs uppercase tracking-wide text-white/60">Country</p>
      <p className="mt-1 text-lg font-semibold">{countryName}</p>
      <p className="mt-1 text-xs text-white/70">ISO: {countryCode}</p>
      <p className="mt-2 text-sm text-white/75">{overview}</p>
    </section>
  );
}
