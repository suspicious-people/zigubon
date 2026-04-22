import Link from "next/link";

type SidebarItem = {
  href: string;
  label: string;
};

type SidebarProps = {
  items: SidebarItem[];
};

export default function AppSidebar({ items }: SidebarProps) {
  return (
    <aside className="w-56 border-r border-border/60 bg-card/40 p-4">
      <ul className="space-y-2 text-sm">
        {items.map((item) => (
          <li key={item.href}>
            <Link href={item.href} className="block rounded-md px-3 py-2 hover:bg-accent/50">
              {item.label}
            </Link>
          </li>
        ))}
      </ul>
    </aside>
  );
}
