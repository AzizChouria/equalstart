"""The mentor and the REAL router together: a disagreement must reach the tiebreaker.

Other mentor tests replace Router.call, so they cannot notice if disagreements stop being raised inside verify().
Then the first solver's "no" would simply be accepted as its answer, and Sonnet would never be asked.
"""
import httpx
import pytest
from fastapi.testclient import TestClient

from app.llm import Router
from app.main import create_app

STAGES = ("foundation", "transfer", "practice", "reassessment")
HAIKU, SONNET, NOVA = "haiku", "sonnet", "nova"


@pytest.fixture
def mentor(tmp_path, monkeypatch):
    """(start a check, the solver models that were asked, the draft requests). `verdicts` scripts each solver."""
    monkeypatch.setenv("MOCK_LLM", "0")
    monkeypatch.setenv("LLM_PROVIDER", "bedrock")
    for name, value in {"BEDROCK_MODEL_MID": HAIKU, "BEDROCK_MODEL_SMALL": NOVA, "OPENROUTER_MODEL_LARGE": SONNET}.items():
        monkeypatch.setenv(name, value)
    for prefix, tier in (("PRICE", "MID"), ("PRICE", "SMALL"), ("OPENROUTER_PRICE", "LARGE")):
        monkeypatch.setenv(f"{prefix}_{tier}_IN", "1")
        monkeypatch.setenv(f"{prefix}_{tier}_OUT", "1")
    solvers, drafts, verdicts = [], [], {}

    def request(self, provider, model, messages, schema, max_tokens, image):
        if "questions" in messages:
            solvers.append(model)
            verdict = verdicts[model]
            if isinstance(verdict, Exception):
                raise verdict
            choice = {"agree": lambda q: "right", "disagree": lambda q: "wrong 1", "ambiguous": lambda q: "__ambiguous__",
                      "made up": lambda q: "not offered",
                      # wrong only on the questions that decide a node: practice and the fresh question / only on an early one
                      "dose": lambda q: "wrong 1" if q["id"] in ("practice", "reassessment") else "right",
                      "early": lambda q: "wrong 1" if q["id"] == "foundation" else "right"}[verdict]
            return {q["id"]: {"explanation": f"{model} says so.", "choice": choice(q)} for q in messages["questions"]}, 1, 1
        if "prerequisite" in messages:
            drafts.append(dict(messages))  # the mentor reuses one object for every draft
            return {"source_concept_id": "no_material", "topic": "Vectors", "target_connection": "Used for scores.", "lesson": "A lesson.",
                    "questions": [{"id": stage, "prompt": f"Question {stage} of draft {len(drafts)}?", "correct_answer": "right",
                                   "distractor_1": "wrong 1", "distractor_2": "wrong 2"} for stage in STAGES]}, 1, 1
        return {"prerequisites": [{"subject": name, "reason": "A useful foundation.", "search_terms": ["term"] * 6}
                                  for name in ("Vectors", "Calculus", "Statistics")]}, 1, 1

    monkeypatch.setattr(Router, "_request", request)
    client = TestClient(create_app(str(tmp_path / "mentor.db")))

    def start(**scripted):
        verdicts.update(scripted)
        run = client.post("/api/mentor", json={"subject": "Machine learning"}).raise_for_status().json()
        response = client.post(f"/api/mentor/{run['id']}/check", json={"prerequisite_index": 0})
        return response, (lambda: client.get(f"/api/mentor/{run['id']}").json())

    return start, solvers, drafts


def test_haiku_and_sonnet_both_agreeing_saves_the_check(mentor):
    start, solvers, drafts = mentor
    response, _ = start(haiku="agree", sonnet="agree")
    assert response.status_code == 200 and solvers == [HAIKU, SONNET] and len(drafts) == 1


@pytest.mark.parametrize("sonnet", ["dose", "disagree", "ambiguous"])
def test_haiku_agreeing_is_not_enough_for_practice_and_the_fresh_question(mentor, sonnet):
    """A wrong key once passed a lone Haiku (24 for 16). Sonnet must agree with practice and the fresh question too."""
    start, solvers, drafts = mentor
    response, saved = start(haiku="agree", sonnet=sonnet)
    assert response.status_code == 503 and saved()["question"] is None            # redrafted three times, never saved
    assert solvers == [HAIKU, SONNET] * 3 and len(drafts) == 3
    assert {n["id"] for n in drafts[1]["previous_solver_notes"]} >= {"practice", "reassessment"}


def test_an_unusable_confirmation_is_not_a_disagreement_and_is_not_redrafted(mentor):
    start, solvers, drafts = mentor
    response, saved = start(haiku="agree", sonnet="made up")
    assert response.status_code == 503 and saved()["question"] is None and solvers == [HAIKU, SONNET] and len(drafts) == 1


def test_sonnet_disagreeing_only_on_an_early_question_does_not_block_the_check(mentor):
    """The confirmation covers the two questions that decide a node. Haiku's agreement stands for the others."""
    start, solvers, drafts = mentor
    response, _ = start(haiku="agree", sonnet="early")
    assert response.status_code == 200 and solvers == [HAIKU, SONNET] and len(drafts) == 1


def test_sonnet_being_unreachable_never_saves_a_check_that_only_haiku_agreed_with(mentor):
    start, solvers, drafts = mentor
    response, saved = start(haiku="agree", sonnet=httpx.ConnectError("down"))
    assert response.status_code == 503 and saved()["question"] is None and len(drafts) == 1


@pytest.mark.parametrize("haiku", ["disagree", "ambiguous", "made up"])
def test_sonnet_decides_when_haiku_does_not_agree(mentor, haiku):
    start, solvers, drafts = mentor
    response, _ = start(haiku=haiku, sonnet="agree")
    assert response.status_code == 200 and response.json()["question"]["id"] == "foundation"
    assert solvers == [HAIKU, SONNET, SONNET] and len(drafts) == 1                   # tiebreak, then the confirmation; never Nova


@pytest.mark.parametrize("sonnet", ["disagree", "ambiguous", httpx.ConnectError("down")])
def test_without_an_agreement_the_draft_is_rejected_and_redrafted_up_to_three_times(mentor, sonnet):
    start, solvers, drafts = mentor
    response, saved = start(haiku="disagree", sonnet=sonnet)
    assert response.status_code == 503 and response.json()["error"] == "mentor_unavailable"
    assert solvers == [HAIKU, SONNET] * 3 and len(drafts) == 3 and NOVA not in solvers
    assert saved()["question"] is None                                               # nothing unverified is ever saved
    assert "previous_solver_notes" not in drafts[0]
    notes = drafts[1]["previous_solver_notes"]
    expected = HAIKU if isinstance(sonnet, Exception) else SONNET                    # the strongest solver that disagreed
    assert [n["id"] for n in notes] == list(STAGES) and notes[0]["explanation"] == f"{expected} says so."
    assert notes[0]["prompt"] == "Question foundation of draft 1?" and "The previous draft was rejected" in drafts[1]["task"]
    assert drafts[2]["previous_solver_notes"][0]["prompt"] == "Question foundation of draft 2?"


def test_a_redraft_does_not_hide_that_no_solver_could_answer(mentor):
    start, solvers, drafts = mentor
    response, _ = start(haiku="made up", sonnet="made up")                           # unusable answers are not disagreements
    assert response.status_code == 503 and solvers == [HAIKU, SONNET] and len(drafts) == 1
