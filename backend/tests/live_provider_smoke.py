"""Explicit live Gemini check using synthetic content and an in-memory database.

Run from backend: python tests/live_provider_smoke.py
This makes provider requests (quota/cost may apply); it never writes to Supabase.
"""
import io
import os
import sys
from pathlib import Path
from types import SimpleNamespace


def run():
    sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
    from dotenv import load_dotenv
    from google import genai
    from fastapi.testclient import TestClient
    from pypdf import PdfWriter
    from pypdf.generic import NameObject, DictionaryObject, DecodedStreamObject

    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    provider = genai.Client(api_key=os.environ["GEMINI_API_KEY"], http_options={"timeout": 60000})
    # This fixture patches external constructors before importing the application.
    import test_milestone as fixture
    import main

    main.gemini_client = provider
    main.new_supabase_client = lambda: SimpleNamespace(auth=SimpleNamespace(
        get_user=lambda token: SimpleNamespace(user=SimpleNamespace(id=fixture.USER))))
    main.supabase.rows = {"resumes": [{
        "id": fixture.PLAN, "user_id": fixture.USER, "uploaded_at": "2026-10-01T10:00:00",
        "raw_text": "Demo Student. Python, SQL, FastAPI. Built a task API. BTech CS.",
        "parsed_data": {"name": "Demo Student", "email": "demo@example.test",
                        "skills": ["Python", "SQL", "FastAPI"], "experience": [],
                        "projects": [{"title": "Task API", "description": "Built a FastAPI task API with PostgreSQL and authentication."}],
                        "education": [{"degree": "BTech CS", "institution": "Example Institute"}]},
    }]}
    api = TestClient(main.app, raise_server_exceptions=False)
    outcomes = []

    def check(path, **kwargs):
        response = api.post(path, headers=fixture.AUTH, **kwargs)
        passed = response.status_code == 200 and response.json().get("success") is True
        outcomes.append(passed)
        print(path, "PASS" if passed else f"FAIL HTTP {response.status_code}", flush=True)
        return response.json()

    for path, body in [
        ("/generate-pitch", {"target_role": "Backend Developer"}),
        ("/match-jd", {"job_description": "Junior backend developer: Python, REST APIs, PostgreSQL, unit testing."}),
        ("/generate-cover-letter", {"target_role": "Backend Developer", "company_name": "Example Company"}),
        ("/generate-roadmap", {"target_role": "Backend Developer"}),
        ("/build-resume-chat", {"transcript": []}),
        ("/generate-built-resume", {"transcript": [{"role": "user", "content": "I am Demo Student, studying BTech CS at Example Institute. I know Python, SQL and FastAPI. I built a task API with PostgreSQL, authentication and five endpoints. No work experience."}]}),
    ]:
        check(path, json=body)

    result = check("/start-interview", json={"target_role": "Backend Developer", "interview_type": "mixed"})
    if result.get("success"):
        for row in main.supabase.rows["interview_sessions"]:
            row.setdefault("version", 0)
            row.setdefault("completed", False)
        session = result["session_id"]
        check("/interview-message", json={"session_id": session, "answer": "I built a task API with FastAPI and PostgreSQL. Each endpoint checks the authenticated user before reading or updating a task."})
        check("/end-interview", json={"session_id": session})

    writer = PdfWriter()
    page = writer.add_blank_page(width=612, height=792)
    font = DictionaryObject({NameObject("/Type"): NameObject("/Font"), NameObject("/Subtype"): NameObject("/Type1"), NameObject("/BaseFont"): NameObject("/Helvetica")})
    page[NameObject("/Resources")] = DictionaryObject({NameObject("/Font"): DictionaryObject({NameObject("/F1"): writer._add_object(font)})})
    stream = DecodedStreamObject()
    stream.set_data(b"BT /F1 12 Tf 40 740 Td (Demo Student. BTech CS. Python, SQL, FastAPI. Built a task API with PostgreSQL and authentication.) Tj ET")
    page[NameObject("/Contents")] = writer._add_object(stream)
    buffer = io.BytesIO()
    writer.write(buffer)
    check("/parse-resume", files={"file": ("synthetic.pdf", buffer.getvalue(), "application/pdf")})
    print(f"{sum(outcomes)}/{len(outcomes)} live provider checks passed. All generated records stayed in memory.")
    return 0 if len(outcomes) == 10 and all(outcomes) else 1


if __name__ == "__main__":
    raise SystemExit(run())
