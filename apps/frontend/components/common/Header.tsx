import Link from "next/link";

const LINKS = [
  { href: "/globe", label: "Globe" },
  { href: "/my", label: "My" },
  { href: "/admin", label: "Admin" },
];

export default function Header() {
  return (
    <header className="sticky top-0 z-50 border-b border-border/60 bg-background/80 px-6 py-3 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl items-center justify-between">
        <Link href="/globe" className="text-lg font-semibold">
          Earth Project
        </Link>
        <ul className="flex items-center gap-4 text-sm text-muted-foreground">
          {LINKS.map((link) => (
            <li key={link.href}>
              <Link href={link.href} className="transition-colors hover:text-foreground">
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </header>
  );
}
