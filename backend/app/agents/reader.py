from pydantic import BaseModel, Field

from ..schemas import TranscribedStep


class Transcript(BaseModel):
    steps: list[TranscribedStep] = Field(min_length=1, max_length=100)


def read_steps(router, mode, session_id, *, text=None, image=None):
    if text is not None:
        lines = [line.strip() for line in text.splitlines() if line.strip()]
        if not lines or len(lines) > 100 or len(text) > 20000:
            raise ValueError("Provide 1–100 nonempty lines, up to 20000 characters.")
        return [TranscribedStep(index=i, content=line) for i, line in enumerate(lines)]
    if image is None:
        raise ValueError("No student work provided")

    def validate(value):
        if [step.index for step in value.steps] != list(range(len(value.steps))):
            raise ValueError("Invalid step ordering")
        if any(not step.content.strip() or len(step.content) > 2000 for step in value.steps):
            raise ValueError("Invalid transcription")

    from pathlib import Path
    task = (Path(__file__).parent / "prompts" / "reader.md").read_text(encoding="utf-8")
    return router.call("reader", {"task": task}, mode, Transcript, session_id,
                       image=image, validate=validate).steps
