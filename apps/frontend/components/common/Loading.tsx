type LoadingProps = {
  label?: string;
};

export default function Loading({ label = "Loading..." }: LoadingProps) {
  return <p className="text-sm text-muted-foreground animate-pulse">{label}</p>;
}
