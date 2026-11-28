// Steps that are not built yet. Honest about it: no fake content.
import { useId } from "react";
import { Icon } from "../components/Icon";
import { h1 } from "../lib/ui";

export function Placeholder({ title, blurb }: { title: string; blurb: string }) {
  const id = useId();
  return (
    <section aria-labelledby={id}>
      <h1 id={id} className={h1}>{title}</h1>
      <p className="mt-2 max-w-prose text-muted">{blurb}</p>
      <p className="mt-6 inline-flex items-center gap-2 rounded-lg border-2 border-dashed border-idle-line bg-idle-bg px-4 py-3 text-sm font-semibold text-idle-fg">
        <Icon name="lock" size={18} />
        Not built yet — coming soon.
      </p>
    </section>
  );
}
