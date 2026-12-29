export default function Home() {
  return (
    <main className="mx-auto max-w-xl px-6 py-24">
      <h1 className="text-3xl font-semibold">Rivbend</h1>
      <p className="mt-3 text-slate-600">Staging build. The landing page and sign-up arrive in Phase 3.</p>
      <a className="mt-6 inline-block underline" href="/api/health">
        Check the database connection
      </a>
    </main>
  );
}
