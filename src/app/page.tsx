export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-screen max-w-3xl flex-col items-center justify-center p-8 text-center">
      <h1 className="text-3xl font-bold tracking-tight text-orange-600">
        Twiggy Genie
      </h1>
      <p className="mt-3 text-stone-600">
        Phase 1 foundation ready: database schema, seed, auth, and{" "}
        <code className="rounded bg-stone-100 px-1.5 py-0.5 text-sm">
          POST /api/eval/token
        </code>
        .
      </p>
    </main>
  );
}
