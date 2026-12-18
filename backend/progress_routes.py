"""Authenticated read models and task progress; no model calls on dashboard reads."""
from datetime import datetime, timezone
from uuid import UUID
from fastapi import Header, HTTPException
from pydantic import BaseModel, StrictBool, Field
from schemas import roadmap_tasks
from resume_builder import preparation_resumes
from preparation_journey import dashboard_journey
from pilot import PilotControl, is_admin


class TaskUpdate(BaseModel):
    task_key: str = Field(pattern=r"^\d+:\d+$", max_length=30)
    completed: StrictBool


def register_progress_routes(app, db, current_user):
    def owned(table, row_id, user):
        rows = db.table(table).select("*").eq("id", str(row_id)).eq("user_id", user).execute().data
        if not rows:
            raise HTTPException(404, "Saved item not found.")
        return rows[0]

    def plan_with_tasks(plan, user):
        progress = db.table("roadmap_task_progress").select("task_key,completed").eq(
            "roadmap_id", plan["id"]).eq("user_id", user).execute().data
        return {**plan, "tasks": roadmap_tasks(plan["roadmap_data"], progress)}

    @app.get("/resumes")
    def resumes(authorization: str = Header(None)):
        user = current_user(authorization)
        rows = db.table("resumes").select("id,uploaded_at,parsed_data").eq(
            "user_id", user).order("uploaded_at", desc=True).limit(50).execute().data
        return {"success": True, "resumes": rows}

    @app.get("/roadmaps")
    def roadmaps(authorization: str = Header(None)):
        user = current_user(authorization)
        rows = db.table("roadmaps").select("*").eq("user_id", user).order(
            "created_at", desc=True).limit(50).execute().data
        return {"success": True, "roadmaps": rows}

    @app.get("/roadmaps/{roadmap_id}")
    def roadmap(roadmap_id: UUID, authorization: str = Header(None)):
        user = current_user(authorization)
        return {"success": True, "roadmap": plan_with_tasks(owned("roadmaps", roadmap_id, user), user)}

    @app.patch("/roadmaps/{roadmap_id}/tasks")
    def update_task(roadmap_id: UUID, request: TaskUpdate, authorization: str = Header(None)):
        user = current_user(authorization)
        plan = owned("roadmaps", roadmap_id, user)
        if request.task_key not in {t["key"] for t in roadmap_tasks(plan["roadmap_data"])}:
            raise HTTPException(404, "Task not found in this roadmap.")
        # One row per topic avoids lost updates when different tasks are checked concurrently.
        db.table("roadmap_task_progress").upsert({
            "roadmap_id": str(roadmap_id), "user_id": user,
            "task_key": request.task_key, "completed": request.completed,
            "updated_at": datetime.now(timezone.utc).isoformat(),
        }, on_conflict="roadmap_id,task_key").execute()
        if request.completed:
            PilotControl(db).event('task_completed', f'{roadmap_id}:{request.task_key}', user, 'roadmap')
        return {"success": True, "roadmap": plan_with_tasks(plan, user)}

    @app.get("/interviews")
    def interviews(authorization: str = Header(None)):
        user = current_user(authorization)
        rows = db.table("interview_sessions").select("*").eq("user_id", user).order(
            "created_at", desc=True).limit(50).execute().data
        summaries = []
        for row in rows:
            transcript = row.get("transcript") or []
            context = transcript[0].get("context", {}) if transcript else {}
            summaries.append({"id": row["id"], "created_at": row.get("created_at"),
                              "target_role": context.get("target_role"),
                              "interview_type": context.get("interview_type"),
                              "question_limit": context.get("question_limit", 8),
                              "completed": row.get("completed", False),
                              "has_feedback": bool(row.get("feedback")),
                              "score": row.get("score") if row.get("score") is not None
                              else (row.get("feedback") or {}).get("score"),
                              "answer_count": sum(t["role"] == "candidate" for t in transcript)})
        return {"success": True, "interviews": summaries}

    @app.get("/interviews/{session_id}")
    def interview(session_id: UUID, authorization: str = Header(None)):
        user = current_user(authorization)
        return {"success": True, "interview": owned("interview_sessions", session_id, user)}

    @app.get("/dashboard-summary")
    def dashboard(authorization: str = Header(None)):
        user = current_user(authorization)
        resumes = preparation_resumes(db, user)
        plans = db.table("roadmaps").select("*").eq("user_id", user).order(
            "created_at", desc=True).limit(1).execute().data
        interviews = db.table("interview_sessions").select("id,created_at,score,feedback,completed,transcript").eq(
            "user_id", user).order("created_at", desc=True).limit(10).execute().data
        interviews = [{**session, "score": session.get("score") if session.get("score") is not None
                       else (session.get("feedback") or {}).get("score")} for session in interviews]
        plan = plan_with_tasks(plans[0], user) if plans else None
        tasks = plan["tasks"] if plan else []
        next_task = next((t for t in tasks if not t["completed"]), None)
        if not resumes:
            action = {"title": "Start with your resume", "description": "Upload or build your resume to personalise your preparation.", "to": "/resume"}
        elif not plan:
            action = {"title": "Create your preparation plan", "description": "Choose a target role and turn your gaps into weekly tasks.", "to": "/roadmap"}
        elif next_task:
            action = {"title": next_task["title"], "description": f"Week {next_task['week_number']} · {next_task['focus_area']}", "to": f"/roadmap?plan={plan['id']}"}
        else:
            action = {"title": "Put your preparation to the test", "description": "Try a mock interview and review your feedback.", "to": "/interview"}
        return {"success": True, "is_admin": is_admin(user), "resume": resumes[0] if resumes else None,
                "roadmap": plan, "interviews": interviews, "next_action": action,
                "progress": {"total": len(tasks), "completed": sum(t["completed"] for t in tasks)},
                **dashboard_journey(db, user, resumes[0] if resumes else None, plan, interviews, action)}
