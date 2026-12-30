import { AppShell } from "./AppShell";

interface PhasePlaceholderProps {
  title: string;
  phase: string;
  description: string;
  items: string[];
}

export function PhasePlaceholder({
  title,
  phase,
  description,
  items,
}: PhasePlaceholderProps) {
  return (
    <AppShell>
      <div className="mx-auto max-w-3xl rounded-2xl border border-hairline-border bg-white p-8">
        <span className="rounded-full bg-soft-sage px-3 py-1 text-[11px] font-semibold text-botanical-teal">
          Scheduled for {phase}
        </span>
        <h1 className="mt-3 font-display text-2xl font-semibold text-charcoal-ink">
          {title}
        </h1>
        <p className="mt-1.5 text-[14px] leading-relaxed text-slate-gray">
          {description}
        </p>
        <ul className="mt-5 space-y-2 border-t border-hairline-border pt-4 text-[13px] text-charcoal-ink">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-botanical-teal" />
              {item}
            </li>
          ))}
        </ul>
      </div>
    </AppShell>
  );
}
