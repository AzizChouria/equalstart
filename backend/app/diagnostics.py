"""Reviewed Java diagnostic items and evidence-based sequencing for the demo."""
import re
from graphlib import TopologicalSorter
from uuid import uuid4

from .schemas import CourseQuestion

ASSIGNMENT = {
    "term": ("de", "choice", "Welche Zeile ist eine **Zuweisung** in Java?",
             ["A. `x = x + 1;`", "B. `x == 1`", "C. `x < 1`"], "A"),
    "practical": ("en", "number", "Start with `x = 5`. Run `x = x + 1;` and then `result = x * 2;`. What is `result`?", None, 12),
    "term_fr": ("fr", "choice", "Quelle ligne est une **affectation** en Java ?",
                ["A. `n > 3`", "B. `n == 3`", "C. `n = 3;`"], "C"),
    "term_en": ("en", "choice", "Which line **assigns a value** in Java?",
                ["A. `n > 3`", "B. `n == 3`", "C. `n = 3;`"], "C"),
    "trace_fr": ("fr", "number", "Au début, `n` vaut 3. Après `n = n + 2;`, combien vaut `n` ?", None, 5),
    "trace_en": ("en", "number", "Start with `n` equal to 3. What is its value after `n = n + 2;`?", None, 5),
}

ADDITIONAL = {
    "condition": "Start with `x = 3` and `y = 10`. If `x > y`, set `result = x - y`; otherwise set `result = y - x`. What is `result`?",
    "loop": "Start with `x = 12` and `y = 8`. While `x != y`, subtract the smaller from the larger and store it in the larger variable. What is `x` when the loop stops?",
}


def match_concepts(course):
    """Use original slide evidence and analyzed concept names, not assumed IDs."""
    signals = {
        "assignment": ({22, 23}, r"assign|zuweisung|affectation|updat|wertänderung"),
        "condition": ({28}, r"condition|branch|selection|selektion|verzweigung|if_else"),
        "loop": ({32, 33}, r"loop|iterat|schleife|while|boucle"),
    }
    matched = {}
    for slot, (slides, pattern) in signals.items():
        for concept in course.concepts:
            names = " ".join((concept.id, concept.label.de, concept.label.en))
            if concept.id not in matched.values() and re.search(pattern, names, re.IGNORECASE) and any(
                evidence.source_slide in slides for evidence in concept.evidence
            ):
                matched[slot] = concept.id
                break
    return matched


def next_item(student, course):
    outcomes = {entry["slot"]: entry["record"]["correct"] for entry in student["answers"]}
    concepts = match_concepts(course)
    preferred = student["profile"]["explanation_lang"].lower().split("-")[0]
    support = "fr" if preferred == "fr" else "en"
    slots = ["term", "practical"]
    if "term" in outcomes and outcomes["term"] is not True:
        slots.append("term_" + support)
    if "practical" in outcomes and outcomes["practical"] is not True:
        slots.append("trace_" + support)
    slots += [slot for slot in ADDITIONAL if slot in concepts]
    slot = next((name for name in slots if name not in outcomes), None)
    if slot is None:
        return None
    if slot in ADDITIONAL:
        lang, fmt, prompt, choices = "en", "number", ADDITIONAL[slot], None
        expected = {"condition": 7, "loop": 4}[slot]
        kind = "practical"
    else:
        lang, fmt, prompt, choices, expected = ASSIGNMENT[slot]
        kind = slot if slot in {"term", "practical"} else "followup"
    question = CourseQuestion(
        question_id="q_" + uuid4().hex, concept_id=concepts.get(slot, concepts["assignment"]),
        kind=kind, prompt_md=prompt, answer_format=fmt, choices=choices, lang=lang,
    )
    return {"slot": slot, "question": question.model_dump(), "expected": expected}


def grade(item, response):
    expected = item["expected"]
    if isinstance(expected, int):
        if isinstance(response, int) and not isinstance(response, bool):
            return response == expected
        if isinstance(response, float):
            return response == expected
        if isinstance(response, str) and re.fullmatch(r"[+-]?[0-9]{1,12}(?:\.0+)?", response.strip()):
            return float(response) == expected
        return None
    if not isinstance(response, str):
        return None
    answer = response.strip().upper()
    for choice in item["question"]["choices"]:
        if answer in (choice[0], choice.upper()):
            return choice[0] == expected
    return None


def assignment_finding(answers, concept_id):
    relevant = [entry for entry in answers if entry["record"]["concept_id"] == concept_id]
    by_slot = {}
    for entry in relevant:
        slot = entry["slot"]
        if slot.startswith("term_"):
            slot = "translated"
        elif slot.startswith("trace_"):
            slot = "trace"
        by_slot[slot] = entry["record"]["correct"]
    if not {"term", "practical"} <= by_slot.keys():
        return None
    term, practical = by_slot["term"], by_slot["practical"]
    if term is True and practical is True:
        return None
    if (term is not True and "translated" not in by_slot
            or practical is not True and "trace" not in by_slot):
        return None
    term_signal = term is False and by_slot.get("translated") is True
    concept_signal = practical is False and by_slot.get("trace") is False
    if concept_signal:
        kind = "mixed" if term_signal else "concept"
    elif term_signal and practical is True:
        kind = "terminology"
    else:
        kind = "uncertain"
    observations = {
        True: "Answered correctly", False: "Answer differed from the expected result",
        None: "The response could not be graded",
    }
    return {
        "concept_id": concept_id, "gap_type": kind,
        "evidence": [
            {"response_id": entry["record"]["response_id"], "question_id": entry["record"]["question_id"],
             "observation": f'{entry["context"]}: {observations[entry["record"]["correct"]]}'}
            for entry in relevant
        ],
    }


def concept_states(course, student):
    assignment = match_concepts(course).get("assignment")
    finding = assignment_finding(student["answers"], assignment) if assignment else None
    states = []
    for concept in course.concepts:
        answers = [a for a in student["answers"] if a["record"]["concept_id"] == concept.id]
        correct = next((a["record"]["correct"] for a in answers
                        if a["slot"] in {"practical", "condition", "loop"}), None)
        state = "not_assessed"
        if correct is True:
            state = "demonstrated"
        elif correct is False:
            state = "needs_practice"
        if finding and concept.id == assignment and finding["gap_type"] in {"terminology", "mixed", "concept"}:
            state = "needs_practice"
        state = student.get("reassessed_states", {}).get(concept.id, state)
        states.append({"concept_id": concept.id, "state": state})
    return states, finding


def priorities(course, student):
    states, finding = concept_states(course, student)
    graph = {concept.id: [] for concept in course.concepts}
    for edge in course.edges:
        graph[edge.target].append(edge.source)
    demonstrated = {entry["concept_id"] for entry in states if entry["state"] == "demonstrated"}
    needs_practice = {entry["concept_id"] for entry in states if entry["state"] == "needs_practice"}
    ordered = (concept_id for concept_id in TopologicalSorter(graph).static_order() if concept_id in needs_practice)
    result = []
    for order, concept_id in enumerate(ordered, 1):
        if finding and finding["concept_id"] == concept_id and finding["gap_type"] == "terminology":
            knows_pascal = any(name.strip().casefold() == "pascal"
                               for name in student["profile"]["programming_languages"])
            bridge = " Compare Pascal’s `:=` with Java’s `=`." if knows_pascal else ""
            why = "You traced the update correctly. Focus on the course's assignment terminology and Java notation." + bridge
        else:
            why = "Practise this course concept using short traces and explain how each step changes the result."
        result.append({"concept_id": concept_id, "order": order, "why_md": why,
                       "builds_on": [dep for dep in graph[concept_id] if dep in demonstrated]})
    return {"graph": {"nodes": states}, "priorities": result}
