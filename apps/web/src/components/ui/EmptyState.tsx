import { Leaf } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, action }: EmptyStateProps) {
  return (
    <div className="surface-card flex flex-col items-center justify-center rounded-2xl px-6 py-14 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-sage text-botanical-teal ring-1 ring-soft-sage-strong">
        <Leaf className="h-5 w-5" strokeWidth={1.6} />
      </div>
      <h3 className="font-serif text-2xl tracking-tight text-charcoal-ink">{title}</h3>
      <p className="mt-1.5 max-w-sm text-[13px] leading-relaxed text-muted-gray">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
