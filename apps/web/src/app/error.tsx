"use client";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#ECEEE9] p-6">
      <div className="surface-card max-w-md rounded-2xl p-8 text-center">
        <p className="eyebrow-brass text-[11px] font-semibold uppercase tracking-[0.12em] text-warm-brass">
          Unexpected Error
        </p>
        <h1 className="mt-2 font-serif text-3xl text-charcoal-ink">
          Something went wrong
        </h1>
        <p className="mt-2 text-[13px] text-slate-gray">
          {error.message || "Please try reloading this page."}
        </p>
        <button
          type="button"
          onClick={() => reset()}
          className="btn-primary-luxury mt-6 rounded-xl px-5 py-2.5 text-[13px] font-semibold"
        >
          Try Again
        </button>
      </div>
    </div>
  );
}
