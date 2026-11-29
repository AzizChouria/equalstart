// German term ↔ the same term in the explanation language. Shown in the plan, the graph's side panel and the first lesson.
import type { TermPair } from "../api/ana-extensions";
import { useT } from "../lib/i18n";

export function TermBridge({ pairs }: { pairs?: TermPair[] }) {
  const t = useT();
  if (!pairs?.length) return null;
  return (
    <table className="mt-2 text-sm">
      <caption className="text-left font-semibold">{t("term_bridge")}</caption>
      <tbody>
        {pairs.map((pair) => (
          <tr key={`${pair.de}-${pair.explanation}`} className="align-top">
            <th scope="row" lang="de" className="pr-3 text-left font-bold">{pair.de}</th>
            <td>↔ <strong>{pair.explanation}</strong>{pair.gloss && <span className="block text-muted">{pair.gloss}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
