"""Persist the course diagnostic and expose the student API."""
import json
from contextlib import closing, contextmanager
from datetime import datetime, timezone
from uuid import uuid4

from fastapi import APIRouter

from . import db, diagnostics
from .courses import error
from .schemas import (
    CourseResponse, CourseSubmission, CreateStudent, DiagnosticResult,
    NextQuestionResponse, PrioritiesResponse, StudentResponse,
)


@contextmanager
def transaction(database):
    with closing(db.connect(database)) as connection, connection:
        connection.execute("BEGIN IMMEDIATE")
        yield connection


def get_student(connection, sid):
    row = connection.execute("SELECT payload FROM course_students WHERE id=?", (sid,)).fetchone()
    if row is None:
        raise error(404, "not_found", "Student not found.")
    return json.loads(row[0])


def save_student(connection, sid, student):
    connection.execute("UPDATE course_students SET payload=? WHERE id=?", (json.dumps(student), sid))


def get_course(connection, course_id):
    row = connection.execute("SELECT payload FROM courses WHERE id=?", (course_id,)).fetchone()
    if row is None:
        raise error(404, "not_found", "Course not found.")
    return CourseResponse.model_validate_json(row[0])


def public_student(sid, student):
    current = student["current"]
    return StudentResponse(**student["profile"], student_id=sid, phase=student["phase"],
                           current_question=current["question"] if current else None,
                           current_module_id=student.get("current_module_id"))


def student_routes(database):
    api = APIRouter(prefix="/api/students")
    with transaction(database) as connection:
        connection.execute("CREATE TABLE IF NOT EXISTS course_students (id TEXT PRIMARY KEY, payload TEXT NOT NULL)")

    @api.post("", response_model=StudentResponse)
    def create(body: CreateStudent):
        sid = "st_" + uuid4().hex
        student = {"profile": body.model_dump(mode="json"), "phase": "diagnostic",
                   "current": None, "answers": [], "submissions": {}}
        with transaction(database) as connection:
            course = get_course(connection, body.course_id)
            if "assignment" in diagnostics.match_concepts(course):
                student["current"] = diagnostics.next_item(student, course)
            connection.execute("INSERT INTO course_students VALUES (?, ?)", (sid, json.dumps(student)))
        return public_student(sid, student)

    @api.get("/{sid}", response_model=StudentResponse)
    def resume(sid: str):
        with closing(db.connect(database)) as connection:
            return public_student(sid, get_student(connection, sid))

    @api.post("/{sid}/diagnostic/next", response_model=NextQuestionResponse)
    def next_question(sid: str):
        with closing(db.connect(database)) as connection:
            student = get_student(connection, sid)
        if student["phase"] != "diagnostic":
            return {"question": None}
        if student["current"] is None:
            raise error(422, "diagnostic_unavailable",
                        "The Java diagnostic needs an assignment concept supported by original slide 22 or 23.")
        return {"question": student["current"]["question"]}

    @api.post("/{sid}/diagnostic/answer", response_model=DiagnosticResult)
    def answer(sid: str, body: CourseSubmission):
        payload = body.model_dump(mode="json")
        with transaction(database) as connection:
            student = get_student(connection, sid)
            previous = student["submissions"].get(body.submission_id)
            if previous is not None:
                if previous["request"] != payload:
                    raise error(409, "submission_conflict", "This submission ID was used for a different answer.")
                return previous["result"]
            item = student["current"]
            if student["phase"] != "diagnostic" or item is None:
                raise error(409, "invalid_phase", "There is no active diagnostic question.")
            question = item["question"]
            if question["question_id"] != body.question_id:
                raise error(409, "invalid_question", "This question is not active for this student.")

            course = get_course(connection, student["profile"]["course_id"])
            correct = diagnostics.grade(item, body.answer)
            record = {"response_id": "r_" + uuid4().hex, "question_id": body.question_id,
                      "concept_id": question["concept_id"], "correct": correct,
                      "recorded_at": datetime.now(timezone.utc).isoformat()}
            context = {"term": "German terminology", "practical": "Java assignment trace",
                       "condition": "Conditional branch trace", "loop": "While-loop trace"}.get(item["slot"])
            if context is None:
                context = f'{question["lang"].upper()} terminology follow-up' if item["slot"].startswith("term_") else (
                    f'{question["lang"].upper()} trace follow-up')
            student["answers"].append({"slot": item["slot"], "record": record, "context": context,
                                       "answer": payload["answer"], "reasoning": body.reasoning})
            student["current"] = diagnostics.next_item(student, course)
            if student["current"] is None:
                student["phase"] = "learning"
            states, finding = diagnostics.concept_states(course, student)
            feedback = {
                True: "Your answer matches the expected result.",
                False: "Your answer differs from the expected result. Think through each step and the current variable values.",
                None: "I couldn't grade that answer. There isn't enough evidence from this response alone.",
            }
            result = DiagnosticResult(response_id=record["response_id"], correct=correct,
                                      feedback_md=feedback[correct], concept_states=states, finding=finding)
            student["submissions"][body.submission_id] = {"request": payload, "result": result.model_dump(mode="json")}
            save_student(connection, sid, student)
            return result

    @api.get("/{sid}/priorities", response_model=PrioritiesResponse)
    def read_priorities(sid: str):
        with closing(db.connect(database)) as connection:
            student = get_student(connection, sid)
            course = get_course(connection, student["profile"]["course_id"])
        return diagnostics.priorities(course, student)

    return api
