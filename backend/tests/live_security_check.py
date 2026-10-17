"""Live access checks with two disposable users and synthetic rows.

Run explicitly from backend: python tests/live_security_check.py --run
Requires the local API and configured Supabase secret/publishable keys. No emails
are sent: admin-created test users have random credentials held only in memory.
Cleanup is restricted to users created by this run and rows owned by those users.
"""
import argparse
import json
import os
import secrets
from datetime import datetime, timezone
from pathlib import Path
from uuid import uuid4

import httpx
from dotenv import load_dotenv
from supabase import ClientOptions, create_client


TABLES = ["profiles", "resumes", "roadmaps", "interview_sessions", "roadmap_task_progress"]


def run(api_url, report_path):
    load_dotenv(Path(__file__).resolve().parents[1] / ".env")
    base = os.environ["SUPABASE_URL"]
    public = os.environ["SUPABASE_PUBLISHABLE_KEY"]
    options = ClientOptions(auto_refresh_token=False, persist_session=False, postgrest_client_timeout=20)
    service = create_client(base, os.environ["SUPABASE_SECRET_KEY"], options=options)
    marker = "prepmate-audit-" + uuid4().hex
    created = []
    principals = []
    cases = []
    report = {"checked_at": datetime.now(timezone.utc).isoformat(), "cases": cases,
              "cleanup": [], "setup_complete": False}

    def record(name, passed, detail=""):
        cases.append({"name": name, "passed": bool(passed), "detail": detail})
        print(("PASS " if passed else "FAIL ") + name + (": " + detail if detail else ""), flush=True)

    def successful(response):
        return response.is_success and response.json().get("success") is True

    def denied(response):
        if response.status_code in (401, 403, 404):
            return True
        if response.is_success:
            body = response.json()
            return isinstance(body, dict) and body.get("success") is False and not any(
                key in body for key in ("transcript", "feedback", "roadmap", "resumes"))
        return False

    def db_denied(response):
        # Constraint errors are not accepted as proof of ownership enforcement.
        return response.status_code in (401, 403) or (response.status_code == 200 and response.json() == [])

    try:
        with httpx.Client(timeout=25) as transport:
            settings_response = transport.get(base + "/auth/v1/settings", headers={"apikey": public})
            settings_response.raise_for_status()
            settings = settings_response.json()
            report["email_autoconfirm"] = settings.get("mailer_autoconfirm")
            record("email confirmation required", settings.get("mailer_autoconfirm") is False)
            record("email authentication enabled", settings.get("external", {}).get("email") is True)

        for number in range(2):
            email = f"{marker}-{number}@example.com"
            password = secrets.token_urlsafe(36)
            result = service.auth.admin.create_user({"email": email, "password": password,
                "email_confirm": True, "user_metadata": {"verification_run": marker}})
            user_id = result.user.id
            created.append(user_id)
            # Some projects insert profiles with a database trigger already.
            service.table("profiles").upsert({"id": user_id, "full_name": "Synthetic verification user",
                                               "target_role": "Backend Developer"}).execute()
            resume_payload = {"user_id": user_id, "raw_text": marker, "parsed_data": {
                "name": "Synthetic verification user", "skills": ["Python"], "projects": [],
                "experience": [], "education": [], "summary": "Synthetic verification fixture."}}
            resume = service.table("resumes").insert(resume_payload).execute().data[0]
            # Unreferenced fixtures allow DELETE tests to distinguish RLS from FK constraints.
            deletion_resume = service.table("resumes").insert(resume_payload).execute().data[0]
            plan_payload = {"user_id": user_id, "resume_id": resume["id"], "roadmap_data": {
                "target_role": "Backend Developer", "identified_gaps": ["SQL"], "weeks": [
                    {"week_number": n, "focus_area": "Synthetic practice", "topics": ["Read", "Practise"],
                     "goal": "Synthetic goal"} for n in range(1, 5)]}}
            plan = service.table("roadmaps").insert(plan_payload).execute().data[0]
            deletion_plan = service.table("roadmaps").insert(plan_payload).execute().data[0]
            interview_payload = {"user_id": user_id, "completed": True, "version": 0,
                "transcript": [{"role": "interviewer", "content": "Synthetic question"},
                               {"role": "candidate", "content": "Synthetic answer"}],
                "feedback": {"score": 65, "overall_feedback": "Synthetic feedback",
                             "strengths": [], "areas_to_improve": []}, "score": 65}
            interview = service.table("interview_sessions").insert(interview_payload).execute().data[0]
            service.table("roadmap_task_progress").insert({"user_id": user_id, "roadmap_id": plan["id"],
                                                           "task_key": "0:0", "completed": False}).execute()
            with httpx.Client(base_url=api_url, timeout=30) as api:
                login = api.post("/login", json={"email": email, "password": password})
                record(f"account {number + 1} sign-in", successful(login), f"HTTP {login.status_code}")
                if not successful(login):
                    raise RuntimeError("Test account sign-in failed")
                token = login.json()["access_token"]
            rows = {"profiles": user_id, "resumes": resume["id"], "roadmaps": plan["id"],
                    "interview_sessions": interview["id"], "roadmap_task_progress": plan["id"]}
            principals.append({"user_id": user_id, "token": token, "rows": rows,
                               "delete_resumes": deletion_resume["id"], "delete_roadmaps": deletion_plan["id"],
                               "resume_payload": resume_payload, "plan_payload": plan_payload,
                               "interview_payload": interview_payload})
        report["setup_complete"] = True

        # Owners must be able to use their own fixtures; otherwise denials prove little.
        for i, owner in enumerate(principals):
            headers = {"Authorization": "Bearer " + owner["token"]}
            own = owner["rows"]
            other = principals[1 - i]["rows"]
            with httpx.Client(base_url=api_url, headers=headers, timeout=30) as api:
                for path in ["/dashboard-summary", "/resumes", "/roadmaps",
                             "/roadmaps/" + own["roadmaps"], "/interviews/" + own["interview_sessions"]]:
                    record(f"account {i + 1} own API {path.split('/')[1]}", successful(api.get(path)))
                lists = [("/resumes", "resumes", "resumes"), ("/roadmaps", "roadmaps", "roadmaps")]
                for path, key, table in lists:
                    ids = {row["id"] for row in api.get(path).json().get(key, [])}
                    record(f"account {i + 1} {table} list isolation", own[table] in ids and other[table] not in ids)
                summary = api.get("/dashboard-summary").json()
                record(f"account {i + 1} dashboard isolation",
                       summary["resume"]["id"] in (own["resumes"], owner["delete_resumes"]) and
                       summary["roadmap"]["id"] in (own["roadmaps"], owner["delete_roadmaps"]) and
                       all(row["id"] != other["interview_sessions"] for row in summary["interviews"]))
                for path in ["/roadmaps/" + other["roadmaps"], "/interviews/" + other["interview_sessions"]]:
                    record(f"account {i + 1} foreign API read {path.split('/')[1]}", denied(api.get(path)))
                own_task = api.patch("/roadmaps/" + own["roadmaps"] + "/tasks", json={"task_key": "0:0", "completed": True})
                record(f"account {i + 1} own task update", successful(own_task))
                record(f"account {i + 1} foreign task update", denied(api.patch(
                    "/roadmaps/" + other["roadmaps"] + "/tasks", json={"task_key": "0:0", "completed": True})))
                for path, extra in [("/interview-message", {"answer": "Synthetic answer"}), ("/end-interview", {})]:
                    record(f"account {i + 1} foreign {path[1:]}", denied(api.post(path,
                           json={"session_id": other["interview_sessions"], **extra})))

        actors = [("anonymous", {})] + [(f"account {i + 1}", {"Authorization": "Bearer " + p["token"]})
                                        for i, p in enumerate(principals)]
        for name, authorization in actors:
            actor_index = None if name == "anonymous" else int(name[-1]) - 1
            target = principals[0 if actor_index is None else 1 - actor_index]
            with httpx.Client(base_url=base + "/rest/v1/", timeout=25,
                             headers={"apikey": public, **authorization, "Prefer": "return=representation"}) as rest:
                for table in TABLES:
                    key = "roadmap_id" if table == "roadmap_task_progress" else "id"
                    params = {key: "eq." + target["rows"][table], "select": "*"}
                    if table == "roadmap_task_progress":
                        params["task_key"] = "eq.0:0"
                    record(f"{name} foreign DB read {table}", db_denied(rest.get(table, params=params)))
                    payload = {"profiles": {"full_name": "Forbidden synthetic edit"},
                               "resumes": {"raw_text": "Forbidden synthetic edit"},
                               "roadmaps": {"roadmap_data": {"forbidden": True}},
                               "interview_sessions": {"score": 1},
                               "roadmap_task_progress": {"completed": False}}[table]
                    record(f"{name} foreign DB update {table}", db_denied(rest.patch(table, params=params, json=payload)))
                    delete_params = dict(params)
                    if table in ("resumes", "roadmaps"):
                        delete_params[key] = "eq." + target["delete_" + table]
                    record(f"{name} foreign DB delete {table}", db_denied(rest.delete(table, params=delete_params)))
                    if actor_index is not None:
                        own = principals[actor_index]
                        own_params = {key: "eq." + own["rows"][table], "select": "*"}
                        if table == "roadmap_task_progress":
                            own_params["task_key"] = "eq.0:0"
                        result = rest.get(table, params=own_params)
                        record(f"{name} own DB read {table}", result.status_code == 200 and len(result.json()) == 1)
                for table, payload_name in [("resumes", "resume_payload"), ("roadmaps", "plan_payload"),
                                            ("interview_sessions", "interview_payload")]:
                    payload = {**target[payload_name], "id": str(uuid4())}
                    record(f"{name} forged owner DB insert {table}", db_denied(rest.post(table, json=payload)))
                record(f"{name} forged owner DB insert roadmap_task_progress", db_denied(rest.post(
                    "roadmap_task_progress", json={"user_id": target["user_id"], "roadmap_id": target["rows"]["roadmaps"],
                                                  "task_key": "0:1" if actor_index is None else f"{actor_index + 1}:0", "completed": True})))
    except Exception as error:
        report["execution_error"] = type(error).__name__
        record("audit execution completed", False, type(error).__name__)
    finally:
        # These UUIDs come only from successful admin creates in this invocation.
        for user_id in reversed(created):
            cleaned = True
            for table in ["roadmap_task_progress", "interview_sessions", "roadmaps", "resumes", "profiles"]:
                try:
                    service.table(table).delete().eq("id" if table == "profiles" else "user_id", user_id).execute()
                except Exception:
                    cleaned = False
            try:
                service.auth.admin.delete_user(user_id)
            except Exception:
                cleaned = False
            report["cleanup"].append(cleaned)
        report["temporary_accounts_removed"] = len(created) == 2 and len(report["cleanup"]) == 2 and all(report["cleanup"])
        report["passed"] = sum(case["passed"] for case in cases)
        report["failed"] = [case["name"] for case in cases if not case["passed"]]
        Path(report_path).parent.mkdir(parents=True, exist_ok=True)
        Path(report_path).write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        print(f"RESULT: {report['passed']}/{len(cases)} checks passed; cleanup={report['temporary_accounts_removed']}", flush=True)
    return 0 if not report["failed"] and report["temporary_accounts_removed"] else 1


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--run", action="store_true", help="Explicitly create, test and remove disposable live users")
    parser.add_argument("--api-url", default="http://localhost:8000")
    parser.add_argument("--report", default="../docs/security-verification-2026-10-17.json")
    args = parser.parse_args()
    if not args.run:
        parser.error("Use --run to explicitly enable live account/fixture creation and cleanup.")
    raise SystemExit(run(args.api_url, args.report))
