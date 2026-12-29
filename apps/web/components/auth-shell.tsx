import type { ReactNode } from "react";
import { Brand } from "./brand";

export function AuthShell({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="min-h-dvh bg-river-deep px-4 py-8">
      <div className="mx-auto max-w-md">
        <Brand light />
        <main className="mt-6 rounded-2xl bg-white p-6 sm:p-8">
          <h1 className="mb-6 text-3xl font-bold tracking-tight">{title}</h1>
          {children}
        </main>
      </div>
    </div>
  );
}
