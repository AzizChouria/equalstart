import os
import io
import threading
from pathlib import Path
from uuid import uuid4

from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.concurrency import run_in_threadpool
from PIL import Image, UnidentifiedImageError

from . import db
from .content import ROOT, load_content
from .packs import public_pack
from .schemas import Challenge, CreateSessionRequest, PublicPack, SessionResponse, AttemptResponse, CostResponse
from .llm import Router, LLMUnavailable
from .agents.reader import read_steps
from .agents.diagnostician import diagnose
from .agents.guard import guard
from .state import require_phase
from .courses import course_routes
from .students import student_routes
from .learning import learning_routes
from .mentor import mentor_routes


def create_app(db_path: str | None = None, content_root: Path = ROOT) -> FastAPI:
    load_dotenv(ROOT / ".env", override=False)
    packs, modes = load_content(content_root)
    database = db_path or os.getenv("DB_PATH", str(ROOT / "equalstart.db"))
    provider = "mock" if os.getenv("MOCK_LLM") == "1" else os.getenv("LLM_PROVIDER", "bedrock")
    if provider not in {"mock", "bedrock", "openrouter"}:
        raise ValueError("Invalid LLM_PROVIDER")
    if os.getenv("MENTOR_FAST_PROVIDER") not in {None, "", "bedrock", "openrouter"}:
        raise ValueError("Invalid MENTOR_FAST_PROVIDER")
    app = FastAPI(title="EqualStart AI", version="0.1.0")
    router = Router(database)
    # ponytail: serialize attempts globally for the small demo; use per-session locks for concurrent cohorts.
    attempt_lock = threading.Lock()
    app.add_middleware(CORSMiddleware, allow_origins=[
        value.strip() for value in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
        if value.strip()], allow_methods=["GET", "POST"], allow_headers=["Content-Type"])

    @app.exception_handler(StarletteHTTPException)
    async def http_error(request, exc):
        body = exc.detail if isinstance(exc.detail, dict) else {
            "error": "not_found" if exc.status_code == 404 else "http_error", "message": str(exc.detail)}
        return JSONResponse(body, status_code=exc.status_code)

    @app.get("/api/health")
    def health():
        # Configured provider only; this endpoint does not perform inference.
        return {"ok": True, "llm_provider": provider}

    @app.get("/api/modes")
    def list_modes():
        return [{key: mode[key] for key in ("mode", "pack_id", "title", "branding")}
                for mode in modes.values()]

    @app.get("/api/packs/{pack_id}", response_model=PublicPack)
    def read_pack(pack_id: str):
        if pack_id not in packs:
            raise HTTPException(404, {"error": "not_found", "message": "Pack not found."})
        return public_pack(packs[pack_id])

    @app.post("/api/sessions", response_model=SessionResponse)
    def new_session(body: CreateSessionRequest):
        pack = packs[modes[body.mode]["pack_id"]]
        problem = next((p for p in pack.original_problems if p.id == body.problem_id), None)
        if body.problem_id is not None and problem is None:
            raise HTTPException(404, {"error": "not_found", "message": "Problem not found."})
        problem = problem or pack.original_problems[0]
        first = next(n for n in pack.nodes if n.id == pack.target_node).challenges[0]
        snapshot = SessionResponse(
            session_id=f"s_{uuid4().hex}", phase=body.entry, mode=body.mode,
            pack_id=pack.id, learner_lang=body.learner_lang,
            original_problem=Challenge(challenge_id=problem.id, node_id=problem.target_node,
                                      prompt_md=problem.prompt_md, answer_format=problem.answer_format),
            graph={"nodes": [{"id": n.id, "state": "unknown"} for n in pack.nodes]},
            session_cost_eur=0, leaks_blocked=0,
            first_readiness_item=Challenge(challenge_id=first.id, node_id=pack.target_node,
                prompt_md=first.prompt_md, answer_format=first.answer_format,
                choices=first.choices, hint_md=first.hint_md) if body.entry == "readiness" else None,
        ).model_dump(mode="json")
        db.create_session(database, snapshot)
        return snapshot

    @app.get("/api/sessions/{session_id}", response_model=SessionResponse)
    def read_session(session_id: str):
        snapshot = db.get_session(database, session_id)
        if snapshot is None:
            raise HTTPException(404, {"error": "not_found", "message": "Session not found."})
        snapshot["session_cost_eur"] = db.session_cost(database, session_id)
        return snapshot

    @app.get("/api/cost", response_model=CostResponse)
    def read_cost(session_id: str | None = None):
        if session_id is not None:
            read_session(session_id)
        return db.cost_report(database, session_id)

    def process_attempt(session_id, text, demo_id, image):
        with attempt_lock:
            snapshot = read_session(session_id)
            require_phase(snapshot["phase"], "upload")
            pack = packs[snapshot["pack_id"]]
            if demo_id is not None:
                demo = next((d for d in pack.demo_attempts if d.id == demo_id
                    and d.problem_id == snapshot["original_problem"]["challenge_id"]), None)
                if demo is None:
                    raise HTTPException(404, {"error": "not_found", "message": "Demo attempt not found."})
                text = "\n".join(demo.steps)
            try:
                steps = read_steps(router, modes[snapshot["mode"]], session_id, text=text, image=image)
                diagnosis, path = diagnose(router, pack, modes[snapshot["mode"]], session_id,
                    snapshot["original_problem"]["challenge_id"], steps)
            except LLMUnavailable as exc:
                raise HTTPException(503, {"error": "llm_unavailable", "message": str(exc)}) from None
            except ValueError:
                raise HTTPException(422, {"error": "bad_answer_format", "message": "Invalid student work."}) from None
            problem = next(p for p in pack.original_problems if p.id == snapshot["original_problem"]["challenge_id"])
            for field in ("explanation_md", "misconception_text"):
                safe, blocked = guard(getattr(diagnosis, field), problem.answer)
                setattr(diagnosis, field, safe)
                snapshot["leaks_blocked"] += blocked
            snapshot["phase"] = "confirm"
            snapshot["session_cost_eur"] = db.session_cost(database, session_id)
            snapshot["graph"] = {"backtrack_path": path, "nodes": [
                {"id": n.id, "state": "root_gap" if n.id == path[-1] else "on_path" if n.id in path else "unknown"}
                for n in pack.nodes]}
            response = AttemptResponse(**{key: snapshot[key] for key in (
                "session_id", "phase", "graph", "session_cost_eur", "leaks_blocked")},
                steps=steps, diagnosis=diagnosis)
            try:
                db.save_attempt(database, snapshot, response.model_dump(mode="json"))
            except ValueError:
                raise HTTPException(409, {"error": "invalid_phase", "message": "Session has already advanced."}) from None
            return response

    @app.post("/api/sessions/{session_id}/attempt", response_model=AttemptResponse)
    async def attempt(session_id: str, request: Request):
        require_phase(read_session(session_id)["phase"], "upload")
        # Bound the complete multipart request before parsing/spooling file parts.
        body = bytearray()
        async for chunk in request.stream():
            body.extend(chunk)
            if len(body) > 4 * 1024 * 1024:
                raise HTTPException(413, {"error": "bad_answer_format", "message": "Upload exceeds 4 MiB."})
        async def receive():
            return {"type": "http.request", "body": bytes(body), "more_body": False}
        bounded = Request(request.scope, receive)
        async with bounded.form(max_files=1, max_fields=2, max_part_size=24000) as form:
            names = ("text", "demo_attempt_id", "image")
            if any(key not in names for key in form) or len(form.multi_items()) != 1:
                raise HTTPException(422, {"error": "bad_answer_format", "message": "Provide exactly one image, text or demo_attempt_id."})
            text, demo_id, upload = (form.get(name) for name in names)
            image = None
            if (text is not None and not isinstance(text, str)) or (demo_id is not None and not isinstance(demo_id, str)):
                raise HTTPException(422, {"error": "bad_answer_format", "message": "Expected a text field."})
            if upload is not None:
                if not hasattr(upload, "read"):
                    raise HTTPException(422, {"error": "bad_answer_format", "message": "Expected an image file."})
                data = await upload.read()
                try:
                    with Image.open(io.BytesIO(data)) as photo:
                        if photo.format not in {"JPEG", "PNG"} or max(photo.size) > 1600 or getattr(photo, "n_frames", 1) != 1:
                            raise ValueError()
                        photo.verify()
                        image = ("jpeg" if photo.format == "JPEG" else "png", data)
                except (UnidentifiedImageError, OSError, ValueError, Image.DecompressionBombError):
                    raise HTTPException(422, {"error": "bad_answer_format", "message": "Use a valid JPG/PNG up to 1600px per side."}) from None
            return await run_in_threadpool(process_attempt, session_id, text, demo_id, image)

    app.include_router(course_routes(database, router))
    app.include_router(student_routes(database))
    app.include_router(learning_routes(database, router))
    app.include_router(mentor_routes(database, router))
    return app


app = create_app()
