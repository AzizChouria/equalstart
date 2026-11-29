"""The fresh question that Path B's recording once marked wrong: stock 16, order of 15.

The recording graded "16; die Bestellung kann erfüllt werden." as wrong, so its stored key must have been another choice.
The old solver answered with a bare letter and no working; in 2 of 12 live builds Haiku alone accepted the key "24".
These tests use that exact question: a wrong key must be rejected, and the right one must be graded right whatever
the position of the key and whatever order /next puts the diagnostic questions in.
"""
import itertools

import pytest
from fastapi.testclient import TestClient

from app.llm import Router
from app.main import create_app

HAIKU, SONNET, NOVA = "haiku", "sonnet", "nova"
STAGES = ("foundation", "notation", "terminology", "transfer", "practice", "reassessment")
PROMPT = ("Ein Java-Programm enthält: int lager = 12; lager = lager - 4; lager = lager + lager; "
          "Welchen Wert hat lager am Ende, und reicht der Bestand für eine Bestellung von 15 Stück?")
RIGHT, TOO_SMALL, WRONG_KEY = ("16; die Bestellung kann erfüllt werden.", "8; die Bestellung kann nicht erfüllt werden.",
                               "24; die Bestellung kann erfüllt werden.")
ANSWERS = {"foundation": ("right 1", "wrong 1a", "wrong 1b"), "notation": ("right 2", "wrong 2a", "wrong 2b"),
           "terminology": ("right 3", "wrong 3a", "wrong 3b"), "transfer": ("right 4", "wrong 4a", "wrong 4b"),
           "practice": ("right 5", "wrong 5a", "wrong 5b"), "reassessment": (RIGHT, TOO_SMALL, WRONG_KEY)}


@pytest.fixture
def world(tmp_path, monkeypatch):
    """`key` is the text the draft marks correct for the fresh question. The solvers always work it out correctly."""
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    for name, value in {"BEDROCK_MODEL_MID": HAIKU, "BEDROCK_MODEL_SMALL": NOVA, "OPENROUTER_MODEL_LARGE": SONNET}.items():
        monkeypatch.setenv(name, value)
    for prefix, tier in (("PRICE", "MID"), ("PRICE", "SMALL"), ("OPENROUTER_PRICE", "LARGE")):
        monkeypatch.setenv(f"{prefix}_{tier}_IN", "1")
        monkeypatch.setenv(f"{prefix}_{tier}_OUT", "1")

    class World:
        key, solvers, position = RIGHT, [], 0

    w = World()
    w.solvers = []

    def request(self, provider, model, messages, schema, max_tokens, image):
        if "questions" in messages:
            w.solvers.append(model)
            solved = {}
            for q in messages["questions"]:
                right = ANSWERS[q["id"]][0]  # what a solver that really computes would say
                solved[q["id"]] = {"explanation": "Worked out.", "choice": right if right in q["choices"] else "__ambiguous__"}
            return solved, 1, 1
        if "prerequisite" in messages:
            return {"source_concept_id": "no_material", "topic": "Assignment", "target_connection": "Used in Java.", "lesson": "A lesson.",
                    "questions": [{"id": s, "prompt": PROMPT if s == "reassessment" else f"Question {s}, with its own wording?",
                                   "correct_answer": w.key if s == "reassessment" else ANSWERS[s][0],
                                   "distractor_1": [a for a in ANSWERS[s] if a != (w.key if s == "reassessment" else ANSWERS[s][0])][0],
                                   "distractor_2": [a for a in ANSWERS[s] if a != (w.key if s == "reassessment" else ANSWERS[s][0])][1]}
                                  for s in STAGES]}, 1, 1
        return {"prerequisites": [{"subject": n, "reason": "A useful foundation.", "search_terms": ["term"] * 6}
                                  for n in ("Programming fundamentals", "Logic", "Discrete mathematics")]}, 1, 1

    monkeypatch.setattr(Router, "_request", request)
    # The position the draft gives its correct answer is random (schemas.randbelow); the test picks it.
    monkeypatch.setattr("app.schemas.randbelow", lambda n: w.position)
    w.client = TestClient(create_app(str(tmp_path / "grading.db")))
    w.start = lambda: w.client.post("/api/mentor", json={"subject": "Java", "background": "fr_pascal"}).raise_for_status().json()
    return w


def build(w, run):
    return w.client.post(f"/api/mentor/{run['id']}/check?language=fr", json={"prerequisite_index": 0})


@pytest.mark.parametrize("position", [0, 1, 2])
@pytest.mark.parametrize("order", [("foundation", "notation", "terminology", "transfer"),
                                   ("transfer", "terminology", "notation", "foundation"),
                                   ("terminology", "foundation", "transfer", "notation")])
def test_the_right_answer_is_graded_right_wherever_the_key_is_and_whatever_order_next_chooses(world, position, order):
    world.position = position
    run = world.start()
    url, question = "/api/mentor/" + run["id"], build(world, run).raise_for_status().json()
    assessment = question["assessment_id"]

    def answer(question, pick):
        index = question["choices"].index(pick)
        body = {"question_id": question["id"], "choice": index, "assessment_source": "ai", "assessment_id": assessment}
        return world.client.post(url + "/answer", json=body).raise_for_status().json()

    for wanted in order:
        if question["question"]["id"] != wanted:
            question = world.client.post(f"{url}/next?question_id={wanted}").raise_for_status().json()
        assert question["question"]["choices"][position] == ANSWERS[wanted][0]
        # One miss, as in Path B: with four right answers the mentor skips practice and the fresh question.
        question = answer(question["question"], ANSWERS[wanted][1 if wanted == "foundation" else 0])
    for stage in ("practice", "reassessment"):
        assert question["question"]["id"] == stage
        if stage == "reassessment":
            assert question["question"]["prompt"] == PROMPT and question["question"]["choices"][position] == RIGHT
        question = answer(question["question"], ANSWERS[stage][0])
    feedback = world.client.get(f"{url}/feedback", params={"assessment_id": assessment}).raise_for_status().json()["answers"]
    assert {a["question_id"]: a["correct"] for a in feedback} == {**dict.fromkeys(STAGES, True), "foundation": False}
    assert next(a for a in feedback if a["question_id"] == "reassessment")["correct_answer"] == RIGHT


@pytest.mark.parametrize("wrong", [TOO_SMALL, WRONG_KEY])
def test_a_draft_whose_key_is_not_16_is_rejected_by_every_solver_and_never_saved(world, wrong):
    """Haiku and Sonnet both work out 16, so a key of 8 or 24 is a disagreement: it is redrafted, then refused."""
    world.key = wrong
    run = world.start()
    response = build(world, run)
    assert response.status_code == 503 and response.json()["error"] == "mentor_unavailable"
    assert world.solvers == [HAIKU, SONNET] * 3 and NOVA not in world.solvers
    assert world.client.get("/api/mentor/" + run["id"]).json()["question"] is None   # nothing unverified is saved
