import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#ECEEE9] p-6">
      <div className="surface-card max-w-md rounded-2xl p-8 text-center">
        <p className="eyebrow-brass text-[11px] font-semibold uppercase tracking-[0.12em] text-warm-brass">
          404
        </p>
        <h1 className="mt-2 font-serif text-3xl text-charcoal-ink">Page not found</h1>
        <p className="mt-2 text-[13px] text-slate-gray">
          The page you&apos;re looking for doesn&apos;t exist or has been moved.
        </p>
        <Link
          href="/appointments"
          className="btn-primary-luxury mt-6 inline-flex rounded-xl px-5 py-2.5 text-[13px] font-semibold"
        >
          Return to Workspace
        </Link>
      </div>
    </div>
  );
}
