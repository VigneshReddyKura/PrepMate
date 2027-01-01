"""Offline regression tests. Never load real credentials or call external services."""
import copy
import os
from datetime import datetime, timezone, timedelta
os.environ.setdefault("SECURITY_HASH_SECRET", "offline-test-hash-secret")
os.environ.setdefault("SUPABASE_URL", "https://offline.invalid")
import io
import json
import unittest
from types import SimpleNamespace
from unittest.mock import Mock, patch

from fastapi.testclient import TestClient
from fastapi import HTTPException, UploadFile
from pydantic import ValidationError
from schemas import Feedback, InterviewTurn, Roadmap, roadmap_tasks
from supabase_auth.errors import AuthApiError, AuthWeakPasswordError


USER = "11111111-1111-4111-8111-111111111111"
OTHER = "22222222-2222-4222-8222-222222222222"
PLAN = "33333333-3333-4333-8333-333333333333"
SESSION = "44444444-4444-4444-8444-444444444444"
AUTH = {"Authorization": "Bearer alice"}


class Query:
    def __init__(self, db, table):
        self.db, self.table = db, table
        self.filters, self.maximum, self.ordering, self.offset = [], None, None, 0
        self.lower_bounds = []
        self.ignore_duplicates = False
        self.action, self.payload = "select", None

    def select(self, fields):
        return self

    def eq(self, key, value):
        self.filters.append((key, value))
        return self

    def gte(self, key, value):
        self.lower_bounds.append((key,value))
        return self

    def order(self, key, desc=False):
        self.ordering = (key, desc)
        return self

    def limit(self, value):
        self.maximum = value
        return self

    def range(self, start, end):
        self.offset, self.maximum = start, end - start + 1
        return self

    def upsert(self, payload, **kwargs):
        self.action, self.payload = "upsert", payload
        self.ignore_duplicates = kwargs.get("ignore_duplicates",False)
        self.conflict_columns = kwargs.get('on_conflict', 'roadmap_id,task_key').split(',')
        return self

    def update(self, payload):
        self.action, self.payload = "update", payload
        return self

    def insert(self, payload):
        self.action, self.payload = "insert", payload
        return self

    def execute(self):
        rows = self.db.rows.setdefault(self.table, [])
        selected = [r for r in rows if all(r.get(k) == v for k, v in self.filters) and all(str(r.get(k,"")) >= str(v) for k,v in self.lower_bounds)]
        if self.action == "upsert":
            target = next((r for r in rows if all(r.get(k) == self.payload.get(k)
                           for k in self.conflict_columns)), None)
            if target is None:
                rows.append(copy.deepcopy(self.payload))
            elif not self.ignore_duplicates:
                target.update(self.payload)
            selected = [target or self.payload]
        elif self.action == "update":
            if self.db.conflict:
                selected = []
            for row in selected:
                row.update(copy.deepcopy(self.payload))
        elif self.action == "insert":
            selected = [{"id": SESSION, **self.payload}]
            rows.extend(copy.deepcopy(selected))
        if self.ordering:
            key, desc = self.ordering
            selected.sort(key=lambda row: row.get(key, ""), reverse=desc)
        if self.offset:
            selected = selected[self.offset:]
        if self.maximum:
            selected = selected[:self.maximum]
        return SimpleNamespace(data=copy.deepcopy(selected))


class Database:
    def __init__(self):
        self.rows, self.conflict = {}, False
        self.auth = Mock()

    def table(self, table):
        return Query(self, table)

    def rpc(self, name, params):
        def execute():
            now = datetime.now(timezone.utc)
            if name == 'take_security_slot':
                rows = self.rows.setdefault('security_buckets',[])
                row = next((r for r in rows if r['key']==params['p_key']),None)
                if not row:
                    row={'key':params['p_key'],'hits':0,'expires_at':now+timedelta(seconds=params['p_seconds'])}; rows.append(row)
                if row['expires_at']<=now: row.update(hits=0,expires_at=now+timedelta(seconds=params['p_seconds']))
                row['hits']+=1
                return SimpleNamespace(data=row['hits']<=params['p_limit'])
            if name == 'reserve_ai_call':
                rows=self.rows.setdefault('ai_calls',[])
                since=now.replace(hour=0,minute=0,second=0,microsecond=0).isoformat()
                day=[r for r in rows if r['created_at']>=since]
                allowed=(sum(r['user_id']==params['p_user'] for r in day)<params['p_daily'] and len(day)<params['p_global'] and sum(r['request_id']==params['p_request'] for r in rows)<params['p_per_request'])
                if allowed:rows.append({'id':params['p_id'],'request_id':params['p_request'],'user_id':params['p_user'],'feature':params['p_feature'],'model':params['p_model'],'status':'reserved','created_at':now.isoformat()})
                return SimpleNamespace(data=allowed)
            if name == 'pilot_summary':return SimpleNamespace(data=getattr(self,'analytics_fixture',{}))
            raise RuntimeError('Unimplemented offline RPC: '+name)
        return SimpleNamespace(execute=execute)


# Patch constructors before import: even module initialisation stays offline.
with patch("dotenv.load_dotenv"), patch("supabase.create_client", return_value=Database()), \
        patch("google.genai.Client"):
    import main
    # Initialize the deferred model only under the offline constructor patch.
    main.gemini_client.models


def plan_data():
    return {"target_role": "Backend Developer", "identified_gaps": ["SQL"], "weeks": [
        {"week_number": n, "focus_area": "Databases", "topics": [f"Topic {n}", "Practice"],
         "goal": "Explain your solution"} for n in range(1, 5)]}


def assessment_data(answers=1, answer="My answer"):
    return {"overall_feedback": "Specific feedback", "strengths": ["SQL"], "areas_to_improve": ["Explain tradeoffs"],
        "reviews": [{"question_number": i + 1,
            "rubric": {"relevance": 25, "reasoning": 20, "examples": 12, "structure": 7, "explanation": "Correct direction; explain costs and measurements."},
            "evidence_quote": answer, "strengths": ["Relevant answer"], "gaps": ["Missing tradeoff"],
            "improved_outline": ["Explain the approach", "Give a tradeoff and evidence"],
            "practice_task": {"title": "Explain index tradeoffs", "instructions": "Compare an indexed and unindexed lookup.", "success_criteria": "Explain one read benefit and one write cost."}}
            for i in range(answers)]}


class MilestoneTests(unittest.TestCase):
    def setUp(self):
        self.db = main.supabase
        self.db.rows, self.db.conflict = {}, False
        self.auth = Mock()
        self.auth.auth.get_user.side_effect = lambda token: SimpleNamespace(
            user=SimpleNamespace(id=USER if token == "alice" else OTHER))
        self.auth_patch = patch.object(main, "new_supabase_client", return_value=self.auth)
        self.auth_patch.start()
        self.addCleanup(self.auth_patch.stop)
        self.client = TestClient(main.app, raise_server_exceptions=False)

    def seed_plan(self, user=USER):
        self.db.rows["roadmaps"] = [{"id": PLAN, "user_id": user, "created_at": "2026-10-15",
                                    "roadmap_data": plan_data()}]

    def seed_interview(self, answers=1, **overrides):
        transcript = [{"role": "interviewer", "content": "Explain SQL"}]
        for _ in range(answers):
            transcript.extend([{"role": "candidate", "content": "My answer"},
                               {"role": "interviewer", "content": "And indexes?"}])
        self.db.rows["interview_sessions"] = [{"id": SESSION, "user_id": USER,
            "transcript": transcript, "feedback": None, "completed": False, "version": 0,
            "created_at": "2026-10-15", **overrides}]

    def test_new_endpoints_require_authentication(self):
        for path in ["/dashboard-summary", "/resumes", "/roadmaps", "/interviews", f"/roadmaps/{PLAN}", f"/interviews/{SESSION}"]:
            with self.subTest(path=path):
                self.assertEqual(self.client.get(path).status_code, 401)

    def test_empty_dashboard_has_honest_empty_state(self):
        data = self.client.get("/dashboard-summary", headers=AUTH).json()
        self.assertIsNone(data["resume"])
        self.assertEqual(data["progress"], {"total": 0, "completed": 0})
        self.assertEqual(data["next_action"]["to"], "/resume")

    def test_storage_failure_keeps_cors_and_a_readable_error(self):
        with patch.object(self.db, "table", side_effect=RuntimeError("private storage detail")):
            result = self.client.get("/dashboard-summary", headers={**AUTH, "Origin": "http://localhost:5173"})
        self.assertEqual(result.status_code, 500)
        self.assertEqual(result.headers["access-control-allow-origin"], "http://localhost:5173")
        self.assertFalse(result.json()["success"])
        self.assertNotIn("private storage", result.text)

    def test_cross_user_plan_read_and_update_are_denied(self):
        self.seed_plan(OTHER)
        self.assertEqual(self.client.get(f"/roadmaps/{PLAN}", headers=AUTH).status_code, 404)
        result = self.client.patch(f"/roadmaps/{PLAN}/tasks", headers=AUTH,
                                   json={"task_key": "0:0", "completed": True})
        self.assertEqual(result.status_code, 404)
        self.assertNotIn("roadmap_task_progress", self.db.rows)

    def test_cross_user_history_and_interview_are_hidden(self):
        self.seed_interview(user_id=OTHER)
        self.db.rows["resumes"] = [{"id": PLAN, "user_id": OTHER, "uploaded_at": "2026-10-15"}]
        self.assertEqual(self.client.get("/resumes", headers=AUTH).json()["resumes"], [])
        self.assertEqual(self.client.get(f"/interviews/{SESSION}", headers=AUTH).status_code, 404)
        self.assertEqual(self.client.get("/interviews", headers=AUTH).json()["interviews"], [])

    def test_legacy_roadmap_can_be_opened_without_progress_rows(self):
        self.seed_plan()
        data = self.client.get(f"/roadmaps/{PLAN}", headers=AUTH).json()["roadmap"]
        self.assertEqual(len(data["tasks"]), 8)
        self.assertFalse(any(t["completed"] for t in data["tasks"]))

    def test_task_completion_is_persisted_idempotent_and_reversible(self):
        self.seed_plan()
        self.db.rows["resumes"] = [{"id": PLAN, "user_id": USER, "uploaded_at": "2026-10-15", "parsed_data": {}}]
        path = f"/roadmaps/{PLAN}/tasks"
        for key in ["0:0", "0:0", "0:1"]:
            self.assertEqual(self.client.patch(path, headers=AUTH,
                json={"task_key": key, "completed": True}).status_code, 200)
        self.assertEqual(len(self.db.rows["roadmap_task_progress"]), 2)
        summary = self.client.get("/dashboard-summary", headers=AUTH).json()
        self.assertEqual(summary["progress"]["completed"], 2)
        self.assertEqual(summary["next_action"]["title"], "Topic 2")
        self.client.patch(path, headers=AUTH, json={"task_key": "0:0", "completed": False})
        self.assertFalse(self.client.get(f"/roadmaps/{PLAN}", headers=AUTH).json()["roadmap"]["tasks"][0]["completed"])

    def test_invalid_task_and_non_boolean_update_rejected(self):
        self.seed_plan()
        for body, status in [({"task_key": "8:9", "completed": True}, 404),
                             ({"task_key": "0:0", "completed": "false"}, 422)]:
            self.assertEqual(self.client.patch(f"/roadmaps/{PLAN}/tasks", headers=AUTH, json=body).status_code, status)

    def test_completed_plan_recommends_interview(self):
        self.seed_plan()
        self.db.rows["resumes"] = [{"id": PLAN, "user_id": USER, "uploaded_at": "2026-10-15", "parsed_data": {}}]
        self.db.rows["roadmap_task_progress"] = [{"roadmap_id": PLAN, "user_id": USER,
            "task_key": t["key"], "completed": True} for t in roadmap_tasks(plan_data())]
        self.assertEqual(self.client.get("/dashboard-summary", headers=AUTH).json()["next_action"]["to"], "/interview?role=Backend+Developer")

    def test_model_contract_rejects_string_boolean_and_invalid_score(self):
        for data, schema in [({"message": "Next", "should_end": "false"}, InterviewTurn),
            ({"score": 101, "overall_feedback": "Feedback", "strengths": [], "areas_to_improve": []}, Feedback)]:
            with self.assertRaises(ValidationError):
                main.parse_json_response(SimpleNamespace(text=json.dumps(data)), schema)

    def test_interview_feedback_score_matches_integer_database_column(self):
        valid = {"score": 72, "overall_feedback": "Summary", "strengths": [], "areas_to_improve": []}
        parsed = main.parse_json_response(SimpleNamespace(text=json.dumps(valid)), Feedback)
        self.assertIs(type(parsed["score"]), int)
        for invalid in [72.5, 72.0, "72", True, -1, 101]:
            with self.subTest(invalid=invalid), self.assertRaises(ValidationError):
                Feedback.model_validate({**valid, "score": invalid})

    def test_generator_requests_native_output_schema(self):
        with patch.object(main.gemini_client.models, "generate_content", return_value=SimpleNamespace(text="{}")) as generate:
            main.generate_with_retry("Synthetic interview evaluation", schema=Feedback)
        config = generate.call_args.kwargs["config"]
        self.assertEqual(config["response_mime_type"], "application/json")
        self.assertIs(config["response_schema"], Feedback)

    def test_roadmap_requires_four_unique_weeks(self):
        data = plan_data()
        data["weeks"][1]["week_number"] = 1
        with self.assertRaises(ValidationError):
            Roadmap.model_validate(data)

    def test_fenced_model_output_is_validated(self):
        result = main.parse_json_response(SimpleNamespace(text='```json\n{"message":"Next?","should_end":false}\n```'), InterviewTurn)
        self.assertIs(result["should_end"], False)

    def test_removed_public_upload_and_auth_on_parse(self):
        self.assertEqual(self.client.post("/upload-resume").status_code, 404)
        self.assertEqual(self.client.post("/parse-resume", files={"file": ("resume.pdf", b"%PDF-test")}).status_code, 401)

    def test_pdf_size_signature_and_empty_text_rejected(self):
        for contents, status in [(b"x" * (5 * 1024 * 1024 + 1), 413), (b"not pdf", 400), (b"%PDF-broken", 400)]:
            with self.subTest(status=status), self.assertRaises(HTTPException) as caught:
                main.extract_resume_text(UploadFile(file=io.BytesIO(contents)))
            self.assertEqual(caught.exception.status_code, status)
        with patch.object(main, "PdfReader", return_value=SimpleNamespace(is_encrypted=False, pages=[SimpleNamespace(extract_text=lambda: None)])):
            with self.assertRaises(HTTPException) as caught:
                main.extract_resume_text(UploadFile(file=io.BytesIO(b"%PDF-test")))
            self.assertEqual(caught.exception.status_code, 400)

    def test_refresh_returns_rotated_session_without_mutating_database_auth(self):
        self.auth.auth.refresh_session.return_value = SimpleNamespace(session=SimpleNamespace(
            access_token="new", refresh_token="rotated", expires_at=123))
        data = self.client.post("/refresh-session", json={"refresh_token": "old"}).json()
        self.assertEqual(data["refresh_token"], "rotated")
        self.db.auth.refresh_session.assert_not_called()

    def test_refresh_failure_returns_401(self):
        self.auth.auth.refresh_session.side_effect = AuthApiError("private provider detail", 400, None)
        result = self.client.post("/refresh-session", json={"refresh_token": "expired"})
        self.assertEqual(result.status_code, 401)
        self.assertNotIn("private", result.text)

    def test_provider_outage_does_not_sign_the_student_out(self):
        for status in (500, 502):
            self.auth.auth.refresh_session.side_effect = AuthApiError("private provider detail", status, None)
            result = self.client.post("/refresh-session", json={"refresh_token": "valid"})
            self.assertEqual(result.status_code, 503)
            self.assertNotIn("private", result.text)

    def test_password_rules_are_explained_at_signup(self):
        form = {"email": "new@example.com", "password": "synthetic-test-only"}
        self.auth.auth.sign_up.side_effect = AuthWeakPasswordError("private provider detail", 422, ["pwned"])
        weak = self.client.post("/signup", json=form)
        self.assertEqual(weak.status_code, 400)
        self.assertIn("stronger password", weak.text)
        self.assertNotIn("private", weak.text)
        self.auth.auth.sign_up.side_effect = AuthApiError("private provider detail", 500, None)
        outage = self.client.post("/signup", json=form)
        self.assertEqual(outage.status_code, 503)
        self.assertNotIn("Check your details", outage.text)

    def test_unknown_builder_messages_are_rejected_before_ai(self):
        with patch.object(main, "generate_with_retry") as generate:
            for path in ("/build-resume-chat", "/generate-built-resume"):
                for transcript in ([{"text": "missing role"}], ["plain"], [{"role": "system", "content": "x"}],
                                   [{"role": "user", "content": "x" * 5001}]):
                    result = self.client.post(path, headers=AUTH, json={"transcript": transcript})
                    self.assertEqual(result.status_code, 422)
            generate.assert_not_called()

    def test_transient_refresh_failure_does_not_invalidate_session(self):
        self.auth.auth.refresh_session.side_effect = TimeoutError()
        self.assertEqual(self.client.post("/refresh-session", json={"refresh_token": "old"}).status_code, 503)

    def test_mixed_interview_type_is_supported(self):
        self.assertEqual(main.StartInterviewRequest(target_role="Backend", interview_type="mixed").interview_type, "mixed")

    def test_interview_cap_and_saved_completion_do_not_call_model(self):
        self.seed_interview(answers=8)
        with patch.object(main, "generate_with_retry") as generate:
            data = self.client.post("/interview-message", headers=AUTH, json={"session_id": SESSION, "answer": "Extra"}).json()
            self.assertTrue(data["is_complete"])
            generate.assert_not_called()

    def test_interview_cannot_finish_before_four_questions(self):
        self.seed_interview(answers=1)
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"message":"Next?","should_end":true}')):
            data = self.client.post("/interview-message", headers=AUTH, json={"session_id": SESSION, "answer": "Answer"}).json()
        self.assertFalse(data["is_complete"])
        self.assertEqual(self.db.rows["interview_sessions"][0]["version"], 2)

    def test_concurrent_interview_update_returns_conflict(self):
        self.seed_interview()
        self.db.conflict = True
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"message":"Next?","should_end":false}')):
            result = self.client.post("/interview-message", headers=AUTH, json={"session_id": SESSION, "answer": "Answer"})
        self.assertEqual(result.status_code, 409)

    def test_existing_feedback_is_returned_without_regeneration(self):
        self.seed_interview(feedback={"score": 65})
        with patch.object(main, "generate_with_retry") as generate:
            data = self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION}).json()
            self.assertEqual(data["feedback"]["score"], 65)
            generate.assert_not_called()

    def test_dashboard_uses_feedback_score_for_legacy_null_score(self):
        self.seed_interview(feedback={"score": 68}, score=None)
        self.assertEqual(self.client.get("/dashboard-summary", headers=AUTH).json()["interviews"][0]["score"], 68)

    def test_invalid_model_feedback_is_never_saved(self):
        self.seed_interview()
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"score":999}')):
            result = self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION})
        self.assertEqual(result.status_code, 502)
        self.assertIsNone(self.db.rows["interview_sessions"][0]["feedback"])


    def test_answer_survives_provider_failure_and_retry_is_idempotent(self):
        self.seed_interview(answers=0)
        body = {"session_id": SESSION, "answer": "I use an index for selective lookups.",
                "request_id": PLAN, "expected_version": 0}
        with patch.object(main, "generate_with_retry", side_effect=TimeoutError()):
            self.assertEqual(self.client.post("/interview-message", headers=AUTH, json=body).status_code, 502)
        saved = self.client.get(f"/interviews/{SESSION}", headers=AUTH).json()["interview"]
        self.assertEqual(saved["transcript"][-1]["content"], body["answer"])
        self.assertEqual(saved["version"], 1)
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"message":"What is the tradeoff?","should_end":false}')) as model:
            first = self.client.post("/interview-message", headers=AUTH, json=body).json()
            second = self.client.post("/interview-message", headers=AUTH, json=body).json()
        self.assertEqual(first, second)
        self.assertEqual(model.call_count, 1)
        self.assertEqual(sum(t["role"] == "candidate" for t in first["transcript"]), 1)

    def test_pending_answer_cannot_be_overwritten_and_stale_answer_is_rejected(self):
        self.seed_interview(answers=0)
        body = {"session_id": SESSION, "answer": "Saved answer", "request_id": PLAN}
        with patch.object(main, "generate_with_retry", side_effect=TimeoutError()):
            self.client.post("/interview-message", headers=AUTH, json=body)
        with patch.object(main, "generate_with_retry") as model:
            self.assertEqual(self.client.post("/interview-message", headers=AUTH,
                json={**body, "answer": "Replacement"}).status_code, 409)
            self.assertEqual(self.client.post("/interview-message", headers=AUTH,
                json={**body, "request_id": OTHER}).status_code, 409)
            model.assert_not_called()
        self.seed_interview(version=2)
        with patch.object(main, "generate_with_retry") as model:
            self.assertEqual(self.client.post("/interview-message", headers=AUTH,
                json={**body, "expected_version": 0}).status_code, 409)
            model.assert_not_called()

    def test_reply_conflict_preserves_saved_candidate_answer(self):
        self.seed_interview(answers=0)
        def conflict_after_answer(*args, **kwargs):
            self.db.conflict = True
            return SimpleNamespace(text='{"message":"Next?","should_end":false}')
        with patch.object(main, "generate_with_retry", side_effect=conflict_after_answer):
            result = self.client.post("/interview-message", headers=AUTH,
                json={"session_id": SESSION, "answer": "Durable answer", "request_id": PLAN})
        self.assertEqual(result.status_code, 409)
        self.assertEqual(self.db.rows["interview_sessions"][0]["transcript"][-1]["content"], "Durable answer")

    def test_assessment_failure_can_be_reopened_retried_and_report_reused(self):
        self.seed_interview()
        before = copy.deepcopy(self.db.rows["interview_sessions"][0]["transcript"])
        with patch.object(main, "generate_with_retry", side_effect=TimeoutError()):
            self.assertEqual(self.client.post("/end-interview", headers=AUTH,
                json={"session_id": SESSION}).status_code, 502)
        reopened = self.client.get(f"/interviews/{SESSION}", headers=AUTH).json()["interview"]
        self.assertTrue(reopened["completed"])
        self.assertIsNone(reopened["feedback"])
        self.assertEqual(reopened["transcript"], before)
        feedback = assessment_data()
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text=json.dumps(feedback))) as model:
            one = self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION}).json()
            two = self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION}).json()
        self.assertEqual(one, two)
        self.assertEqual(model.call_count, 1)
        report = self.client.get(f"/interviews/{SESSION}", headers=AUTH).json()["interview"]
        self.assertEqual(report["score"], 64)
        self.assertEqual(report["feedback"]["overall_feedback"], feedback["overall_feedback"])
        self.assertEqual(len(report["feedback"]["reviews"]), 1)
        self.assertEqual(report["transcript"], before)

    def test_assessment_closes_answers_before_provider_call(self):
        self.seed_interview()
        def evaluate(*args, **kwargs):
            self.assertTrue(self.db.rows["interview_sessions"][0]["completed"])
            result = self.client.post("/interview-message", headers=AUTH,
                json={"session_id": SESSION, "answer": "Late answer", "request_id": PLAN}).json()
            self.assertTrue(result["is_complete"])
            self.assertFalse(any(t["content"] == "Late answer" for t in result["transcript"]))
            return SimpleNamespace(text=json.dumps(assessment_data()))
        with patch.object(main, "generate_with_retry", side_effect=evaluate):
            self.assertEqual(self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION}).status_code, 200)

    def test_assessment_requires_answer_and_owner(self):
        self.seed_interview(answers=0)
        with patch.object(main, "generate_with_retry") as model:
            self.assertEqual(self.client.post("/end-interview", headers=AUTH, json={"session_id": SESSION}).status_code, 409)
            self.seed_interview(user_id=OTHER)
            for path, body in [("/end-interview", {"session_id": SESSION}),
                               ("/interview-message", {"session_id": SESSION, "answer": "Private"})]:
                result = self.client.post(path, headers=AUTH, json=body)
                self.assertFalse(result.json()["success"])
            model.assert_not_called()

    def test_start_persists_length_for_quick_and_default(self):
        self.assertTrue(self.client.get("/health").json()["quick_interview"])
        with patch.object(main, "preparation_resumes", return_value=[{"parsed_data": {"skills": ["SQL"]}}]), \
             patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"message":"What is SQL?"}')):
            for params, limit in [({"quick": True}, 3), ({}, 8)]:
                result = self.client.post("/start-interview", headers=AUTH, json={
                    "target_role": "QA", "interview_type": "technical", **params})
                self.assertEqual(result.status_code, 200)
                opening = self.db.rows["interview_sessions"][-1]["transcript"][0]
                self.assertEqual(opening["context"]["question_limit"], limit)

    def test_quick_close_is_local_and_idempotent(self):
        self.seed_interview(answers=2)
        row = self.db.rows["interview_sessions"][0]
        row["transcript"][0]["context"] = {"question_limit": 3}
        body = {"session_id": SESSION, "answer": "Third answer", "request_id": PLAN}
        with patch.object(main, "generate_with_retry") as generate:
            for _ in range(2):
                result = self.client.post("/interview-message", headers=AUTH, json=body).json()
                self.assertTrue(result["is_complete"])
                self.assertEqual(sum(t["role"] == "candidate" for t in result["transcript"]), 3)
            generate.assert_not_called()

    def test_resume_total_ignores_model_overall(self):
        scores = dict(overall=99, clarity=8, technical_depth=6, ats_friendliness=4, impact=2)
        self.assertEqual(main.resume_total(scores), 50)
        self.assertFalse(main.StartInterviewRequest(target_role="QA", interview_type="mixed").quick)

    def test_eighth_pending_answer_can_recover_without_ninth_question(self):
        self.seed_interview(answers=7)
        body = {"session_id": SESSION, "answer": "Eighth answer", "request_id": PLAN}
        with patch.object(main, "generate_with_retry", side_effect=TimeoutError()):
            self.client.post("/interview-message", headers=AUTH, json=body)
        with patch.object(main, "generate_with_retry", return_value=SimpleNamespace(text='{"message":"Thank you.","should_end":true}')):
            result = self.client.post("/interview-message", headers=AUTH, json=body).json()
        self.assertTrue(result["is_complete"])
        self.assertEqual(sum(t["role"] == "candidate" for t in result["transcript"]), 8)

    def test_history_keeps_context_and_legacy_feedback_score(self):
        self.seed_interview(feedback={"score": 72}, score=None)
        self.db.rows["interview_sessions"][0]["transcript"][0]["context"] = {
            "target_role": "Backend Developer", "interview_type": "mixed"}
        item = self.client.get("/interviews", headers=AUTH).json()["interviews"][0]
        self.assertEqual(item["target_role"], "Backend Developer")
        self.assertEqual(item["interview_type"], "mixed")
        self.assertEqual(item["score"], 72)
        self.assertTrue(item["has_feedback"])
        self.assertNotIn("transcript", item)


if __name__ == "__main__":
    unittest.main()
