// Steps that are not built yet. Honest about it: no fake content.
import { useId } from "react";

export function Placeholder({ title, blurb }: { title: string; blurb: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h1 id={id} className="text-2xl font-bold">{title}</h1>
      <p className="mt-2 max-w-2xl text-muted">{blurb}</p>
      <p className="mt-4 inline-block rounded-md border border-idle-line bg-idle-bg px-3 py-2 text-sm font-semibold text-idle-fg">
        Not built yet — coming soon.
      </p>
    </section>
  );
}
