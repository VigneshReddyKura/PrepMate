"""Authenticated saved attempts, idempotent uploads and owner-scoped comparisons."""
import hashlib
from pilot import PilotControl
import logging
from datetime import datetime, timezone
from threading import BoundedSemaphore
from typing import Literal
from uuid import UUID

from fastapi import File, Form, Header, HTTPException, UploadFile
from postgrest.exceptions import APIError
from communication_assessment import MAX_UPLOAD, RUBRIC_VERSION, assess_audio, compare_attempts, transcribe_audio

logger = logging.getLogger(__name__)


def register_communication_routes(app, db, current_user, generate):
    slots = BoundedSemaphore(2)

    @app.post("/interviews/{session_id}/transcribe")
    def transcribe(session_id: UUID, expected_version: int = Form(..., ge=0),
                   audio: UploadFile = File(...), authorization: str = Header(None)):
        user = current_user(authorization)
        rows = db.table("interview_sessions").select("version,completed,transcript").eq(
            "user_id", user).eq("id", str(session_id)).execute().data
        if not rows:
            raise HTTPException(404, "Interview not found.")
        session = rows[0]
        if (session.get("completed") or session.get("version") != expected_version or
                not session.get("transcript") or session["transcript"][-1]["role"] != "interviewer"):
            raise HTTPException(409, "The interview changed. Reopen the current question.")
        if not slots.acquire(blocking=False):
            raise HTTPException(429, "Audio processing is busy. Try again shortly.")
        try:
            data = audio.file.read(MAX_UPLOAD + 1)
            if not data or len(data) > MAX_UPLOAD:
                raise HTTPException(422, "Choose a recording up to 10 MB.")
            transcript, _, _, _ = transcribe_audio(data, generate, limit=15000)
            return {"success": True, "text": transcript}
        except HTTPException:
            raise
        except Exception as error:
            logger.warning("Interview transcription failed (%s)", type(error).__name__)
            raise HTTPException(502, "Could not transcribe this recording. Retry or type your answer.") from None
        finally:
            slots.release()

    def query():
        return db.table("communication_attempts")

    def lookup(attempt_id, user):
        rows = query().select("*").eq("id", str(attempt_id)).eq("user_id", user).execute().data
        return rows[0] if rows else None

    def public(row):
        return {k: v for k, v in row.items() if k not in ("audio_hash", "user_id")}

    def expire_stale(user):
        rows = query().select("id,created_at").eq("user_id", user).eq("status", "processing").execute().data
        for row in rows:
            created = datetime.fromisoformat(row["created_at"].replace("Z", "+00:00"))
            if (datetime.now(timezone.utc) - created).total_seconds() > 300:
                query().update({"status": "failed", "error": "Assessment was interrupted. Please submit your recording again."}).eq(
                    "id", row["id"]).eq("user_id", user).eq("status", "processing").execute()

    def storage_error(error):
        logger.error("Communication storage failed (%s)", type(error).__name__)
        raise HTTPException(503, "Could not load or save communication practice. Please try again.")

    @app.get("/communication/attempts")
    def attempts(authorization: str = Header(None)):
        user = current_user(authorization)
        try:
            expire_stale(user)
            rows = query().select("*").eq("user_id", user).order("created_at", desc=True).limit(20).execute().data
            return {"success": True, "attempts": [public(row) for row in rows]}
        except Exception as error:
            storage_error(error)

    @app.get("/communication/attempts/{attempt_id}")
    def attempt(attempt_id: UUID, authorization: str = Header(None)):
        user = current_user(authorization)
        try:
            expire_stale(user)
            row = lookup(attempt_id, user)
        except Exception as error:
            storage_error(error)
        if not row:
            raise HTTPException(404, "Practice attempt not found.")
        return {"success": True, "attempt": public(row)}

    @app.post("/communication/attempts")
    def assess(attempt_id: UUID = Form(...), topic: str = Form(..., min_length=1, max_length=500),
               category: Literal["everyday", "interview", "custom"] = Form(...),
               target_duration: int = Form(...), preparation_seconds: int = Form(0),
               previous_attempt_id: UUID | None = Form(None), audio: UploadFile = File(...),
               authorization: str = Header(None)):
        user = current_user(authorization)
        topic = topic.strip()
        if not topic or target_duration not in (60, 90, 120) or preparation_seconds not in (0, 15):
            raise HTTPException(422, "Please check the topic and practice duration.")
        data = audio.file.read(MAX_UPLOAD + 1)
        if not data or len(data) > MAX_UPLOAD:
            raise HTTPException(413, "Recording must be nonempty and smaller than 10 MB.")
        payload = {"id": str(attempt_id), "user_id": user, "topic": topic, "category": category,
                   "target_duration": target_duration, "preparation_seconds": preparation_seconds,
                   "previous_attempt_id": str(previous_attempt_id) if previous_attempt_id else None,
                   "audio_hash": hashlib.sha256(data).hexdigest(), "rubric_version": RUBRIC_VERSION}
        try:
            expire_stale(user)
            existing = lookup(attempt_id, user)
            if existing:
                if any(existing.get(k) != value for k, value in payload.items()):
                    raise HTTPException(409, "This attempt identifier belongs to a different recording or topic.")
                return {"success": True, "attempt": public(existing)}
            previous = lookup(previous_attempt_id, user) if previous_attempt_id else None
            if previous_attempt_id and not previous:
                raise HTTPException(404, "Previous practice attempt not found.")
            if previous and (previous["status"] != "completed" or previous["topic"] != topic
                    or previous["target_duration"] != target_duration or previous["preparation_seconds"] != preparation_seconds
                    or previous["rubric_version"] != RUBRIC_VERSION):
                raise HTTPException(409, "Retry comparisons require the same topic, duration, preparation time, and rubric.")
        except HTTPException:
            raise
        except Exception as error:
            storage_error(error)
        if not slots.acquire(blocking=False):
            raise HTTPException(429, "Audio assessment is busy. Please try again shortly.")
        inserted = False
        try:
            try:
                query().insert({**payload, "status": "processing"}).execute()
                inserted = True
            except APIError as error:
                if error.code == "23505":
                    existing = lookup(attempt_id, user)
                    if existing and all(existing.get(k) == v for k, v in payload.items()):
                        return {"success": True, "attempt": public(existing)}
                    raise HTTPException(429, "You already have an assessment in progress. Please wait for it to finish.")
                storage_error(error)
            result = assess_audio(data, topic, generate)
            result["comparison"] = compare_attempts(result, previous)
            update = {"status": "completed", "assessment": result, "error": None,
                      "completed_at": datetime.now(timezone.utc).isoformat()}
            rows = query().update(update).eq("id", str(attempt_id)).eq("user_id", user).eq("status", "processing").execute().data
            if not rows:
                raise HTTPException(409, "This assessment was interrupted. Please submit it again.")
            PilotControl(db).event('communication_completed', attempt_id, user, 'communication')
            return {"success": True, "attempt": public(rows[0])}
        except Exception as error:
            if not inserted:
                if isinstance(error, HTTPException):
                    raise
                storage_error(error)
            message = error.detail if isinstance(error, HTTPException) else "We could not produce reliable feedback. Your recording is still available; please try assessment again."
            logger.warning("Communication assessment failed (%s)", type(error).__name__)
            try:
                rows = query().update({"status": "failed", "error": message}).eq("id", str(attempt_id)).eq("user_id", user).eq("status", "processing").execute().data
                if rows:
                    return {"success": True, "attempt": public(rows[0])}
            except Exception as storage:
                storage_error(storage)
            raise HTTPException(503, "Could not save this assessment. Please try again.")
        finally:
            slots.release()
