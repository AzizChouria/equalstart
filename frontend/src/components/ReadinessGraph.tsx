// The readiness graph: every prerequisite points at the target. Built on ConceptGraph.
// Used by the classic readiness plan and by Ana's student file board.
import type { CourseConcept } from "../api/course-types";
import type { ConceptStateName } from "../lib/conceptState";
import { h2 } from "../lib/ui";
import { ConceptGraph } from "./ConceptGraph";

export interface ReadinessNode { id: string; label: string; state: ConceptStateName; milestone: string }

const graphNode = (id: string, label: string, role: CourseConcept["role"]): CourseConcept =>
  ({ id, label: { en: label, de: "" }, description: "", role, origin: "inferred", evidence: [] });

interface Props { nodes: ReadinessNode[]; target: string; targetMilestone: string; headingId?: string }

export function ReadinessGraph({ nodes, target, targetMilestone, headingId = "readiness-graph" }: Props) {
  const concepts = nodes.map((n) => graphNode(n.id, n.label, "prerequisite"));
  const milestones = { target: targetMilestone, ...Object.fromEntries(nodes.map((n) => [n.id, n.milestone])) };
  return (
    <section aria-labelledby={headingId}>
      <h2 id={headingId} className={h2}>Your readiness graph</h2>
      <p className="mb-3 mt-2 text-muted">Each arrow points from a prerequisite to your target. Results apply to the skill sampled by the questions.</p>
      <ConceptGraph concepts={[...concepts, graphNode("target", target, "taught")]}
        edges={concepts.map(({ id }) => ({ source: id, target: "target" }))}
        states={Object.fromEntries(nodes.map((n) => [n.id, n.state]))} milestones={milestones} />
    </section>
  );
}
