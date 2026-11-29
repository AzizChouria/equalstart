// German term ↔ the same term in the explanation language. Shown in the plan, the graph's side panel and the first lesson.
import type { TermPair } from "../api/ana-extensions";

export function TermBridge({ pairs }: { pairs?: TermPair[] }) {
  if (!pairs?.length) return null;
  return (
    <table className="mt-2 text-sm">
      <caption className="text-left font-semibold">Term bridge</caption>
      <tbody>
        {pairs.map((t) => (
          <tr key={`${t.de}-${t.explanation}`} className="align-top">
            <th scope="row" lang="de" className="pr-3 text-left font-bold">{t.de}</th>
            <td>↔ <strong>{t.explanation}</strong>{t.gloss && <span className="block text-muted">{t.gloss}</span>}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
