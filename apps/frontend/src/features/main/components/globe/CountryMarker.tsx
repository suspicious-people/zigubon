type CountryMarkerProps = {
  countryCode: string;
  label: string;
};

export default function CountryMarker({
  countryCode,
  label,
}: CountryMarkerProps) {
  return (
    <div className="rounded bg-card/80 px-2 py-1 text-xs">
      {label} ({countryCode})
    </div>
  );
}
