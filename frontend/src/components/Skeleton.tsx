export function CardSkeleton({ rows = 3 }: { rows?: number }) {
  return (
    <div className="rounded-2xl border border-white/8 bg-[#151D2B] p-5 animate-pulse space-y-3">
      <div className="h-4 w-1/3 rounded bg-white/10" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="h-3.5 w-full rounded bg-white/5" />
      ))}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center rounded-2xl border border-white/8 bg-[#151D2B]/60 px-6 py-12 text-center">
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#101622] text-[#929BAD] border border-white/8">
        {icon}
      </div>
      <h3 className="text-base font-semibold text-[#F5F7FA]">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-[#929BAD]">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
