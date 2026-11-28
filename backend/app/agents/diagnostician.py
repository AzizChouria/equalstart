from collections import deque
from pathlib import Path

from ..schemas import Diagnosis


def backtrack(pack, target, root):
    queue = deque([[target]])
    visited = {target}
    while queue:
        path = queue.popleft()
        if path[-1] == root:
            return path
        for edge in pack.edges:
            if edge.target == path[-1] and edge.source not in visited:
                visited.add(edge.source)
                queue.append(path + [edge.source])
    raise ValueError("Diagnosed node is not a prerequisite of this problem")


def diagnose(router, pack, mode, session_id, problem_id, steps):
    problem = next(p for p in pack.original_problems if p.id == problem_id)
    nodes = {n.id: n for n in pack.nodes}
    demo = next((d for d in pack.demo_attempts if d.problem_id == problem_id
                 and d.steps == [s.content for s in steps]), None)
    fixture = None
    if demo:
        evidence_index = 1 if demo.id in {"sheet2_det_sign", "csheet1_add_across", "csheet2_div"} else 0
        misconception = next(m for m in nodes[demo.expected_root_node].misconceptions
                             if m.id == demo.expected_misconception)
        fixture = dict(root_node_id=demo.expected_root_node, misconception_id=misconception.id,
                       misconception_text=misconception.text, confidence=1,
                       explanation_md="Demo fixture: " + misconception.text,
                       evidence_step_index=evidence_index, evidence_quote=steps[evidence_index].content, alternatives=[])

    def validate(value):
        for candidate in [value, *value.alternatives]:
            if candidate.root_node_id not in nodes or candidate.misconception_id not in {
                    m.id for m in nodes[candidate.root_node_id].misconceptions}:
                raise ValueError("Invalid misconception reference")
            backtrack(pack, problem.target_node, candidate.root_node_id)
        if len(value.alternatives) > 2:
            raise ValueError("Too many alternatives")
        evidence = next((s for s in steps if s.index == value.evidence_step_index), None)
        if evidence is None or not value.evidence_quote or value.evidence_quote not in evidence.content:
            raise ValueError("Diagnosis must cite the student's work")

    schema = Diagnosis.model_json_schema()
    schema["properties"]["root_node_id"]["enum"] = list(nodes)
    schema["properties"]["misconception_id"]["enum"] = [m.id for n in pack.nodes for m in n.misconceptions]
    for name, spec in schema.get("$defs", {}).items():
        if name == "DiagnosisCandidate":
            spec["properties"]["root_node_id"]["enum"] = list(nodes)
            spec["properties"]["misconception_id"]["enum"] = schema["properties"]["misconception_id"]["enum"]
    task = (Path(__file__).parent / "prompts" / "diagnostician.md").read_text(encoding="utf-8")
    compact = [{"id": n.id, "label": n.label.model_dump(),
                "misconceptions": [m.model_dump() for m in n.misconceptions]} for n in pack.nodes]
    value = router.call("diagnostician", {"task": task, "nodes": compact,
        "edges": [e.model_dump() for e in pack.edges], "problem": problem.prompt_md,
        "steps": [s.model_dump() for s in steps]}, mode, Diagnosis, session_id,
        mock=fixture, schema=schema, validate=validate)
    # Use trusted pack wording for the user-facing misconception description.
    value.misconception_text = next(m.text for m in nodes[value.root_node_id].misconceptions
                                    if m.id == value.misconception_id)
    return value, backtrack(pack, problem.target_node, value.root_node_id)
