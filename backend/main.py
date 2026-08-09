import os
import json
from dotenv import load_dotenv
from supabase import create_client
from pydantic import BaseModel

load_dotenv()

SUPABASE_URL = os.environ.get("SUPABASE_URL")
SUPABASE_KEY = os.environ.get("SUPABASE_SECRET_KEY")

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

from google import genai

gemini_client = genai.Client(api_key=os.environ.get("GEMINI_API_KEY"))

from fastapi import FastAPI, Header, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from pypdf import PdfReader
import io

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173","https://prepmate-ruddy.vercel.app"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root():
    return {"message": "PrepMate backend is alive"}


@app.get("/test-supabase")
def test_supabase():
    return {"connected": True, "url": SUPABASE_URL}


class SignupRequest(BaseModel):
    email: str
    password: str


@app.post("/signup")
def signup(request: SignupRequest):
    try:
        response = supabase.auth.sign_up({
            "email": request.email,
            "password": request.password
        })

        user_id = response.user.id

        supabase.table("profiles").insert({
            "id": user_id,
            "full_name": None,
            "target_role": None
        }).execute()

        return {"success": True, "user_id": user_id}
    except Exception as e:
        return {"success": False, "error": str(e)}


class LoginRequest(BaseModel):
    email: str
    password: str


@app.post("/login")
def login(request: LoginRequest):
    try:
        response = supabase.auth.sign_in_with_password({
            "email": request.email,
            "password": request.password
        })
        return {
            "success": True,
            "access_token": response.session.access_token,
            "user_id": response.user.id
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/upload-resume")
async def upload_resume(file: UploadFile = File(...)):
    try:
        contents = await file.read()
        pdf_reader = PdfReader(io.BytesIO(contents))

        raw_text = ""
        for page in pdf_reader.pages:
            raw_text += page.extract_text()

        return {"success": True, "raw_text": raw_text}
    except Exception as e:
        return {"success": False, "error": str(e)}


@app.post("/parse-resume")
async def parse_resume(
    file: UploadFile = File(...),
    target_role: str = Form(None),
    authorization: str = Header(None)
):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        contents = await file.read()
        pdf_reader = PdfReader(io.BytesIO(contents))
        raw_text = ""
        for page in pdf_reader.pages:
            raw_text += page.extract_text()

        role_context = target_role if target_role else "a relevant software/tech role based on the candidate's background"

        prompt = f"""You are analyzing a resume, acting as both a resume parser and an experienced technical interviewer.

Extract structured information AND provide honest, constructive feedback, as if evaluating this candidate for {role_context}.

Return ONLY valid JSON, no other text, no markdown code fences, in exactly this format:
{{
  "name": "string or null",
  "email": "string or null",
  "skills": ["list", "of", "skills"],
  "projects": [{{"title": "string", "description": "string"}}],
  "experience": [{{"role": "string", "organization": "string", "description": "string"}}],
  "education": [{{"degree": "string", "institution": "string"}}],
  "analysis": {{
    "overall_impression": "2-3 sentence honest summary of resume quality",
    "scores": {{
      "overall": "number 0-100",
      "clarity": "number 0-10, how clear and well-organized the resume is",
      "technical_depth": "number 0-10, how well technical skills/projects are demonstrated",
      "ats_friendliness": "number 0-10, how well it would parse through automated screening",
      "impact": "number 0-10, how well achievements are quantified with metrics/results"
    }},
    "strengths": ["list", "of", "specific strengths"],
    "weaknesses": ["list", "of", "specific weaknesses or gaps"],
    "ats_tips": ["list", "of", "concrete formatting or wording improvements"],
    "recommended_roles": [
      {{
        "role": "string",
        "reason": "1-2 sentence reason this role fits their skills/experience",
        "what_it_involves": "2-3 sentence plain-language explanation of what someone in this role actually does day-to-day, written for a student who may not know this role exists"
      }}
    ],
    "interviewer_verdict": {{
      "would_shortlist": "Yes, No, or Maybe",
      "reason": "2-3 sentence honest explanation from an interviewer's perspective, specific to the role context given"
    }}
  }}
}}

For recommended_roles, suggest 2-4 specific job roles (e.g. "Backend Developer", "ML Engineer", "Data Analyst") that genuinely fit the skills and experience shown, based on real signal in the resume, not generic guesses.

Be strict and realistic with scores — most real resumes score 50-75, not 90+. Reserve high scores only for genuinely excellent, well-quantified resumes.

Be honest and specific, not generic. Base the verdict on real gaps or strengths visible in the resume, not vague encouragement.

Resume text:
{raw_text}
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=prompt
        )
        response_text = response.text.strip()

        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        parsed_data = json.loads(response_text.strip())

        insert_response = supabase.table("resumes").insert({
            "user_id": user_id,
            "raw_text": raw_text,
            "parsed_data": parsed_data
        }).execute()

        return {
            "success": True,
            "raw_text": raw_text,
            "parsed_data": parsed_data,
            "resume_id": insert_response.data[0]["id"]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


class RoadmapRequest(BaseModel):
    target_role: str


@app.post("/generate-roadmap")
async def generate_roadmap(request: RoadmapRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        resume_result = supabase.table("resumes") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("uploaded_at", desc=True) \
            .limit(1) \
            .execute()

        if not resume_result.data:
            return {"success": False, "error": "No resume found. Please upload one first."}

        resume = resume_result.data[0]
        parsed_data = resume["parsed_data"]

        prompt = f"""Based on this candidate's resume data and their target role, create a personalized 4-week preparation roadmap.

Target role: {request.target_role}

Resume data:
{json.dumps(parsed_data)}

Return ONLY valid JSON, no other text, no markdown code fences, in exactly this format:
{{
  "target_role": "string",
  "identified_gaps": ["list", "of", "skill gaps"],
  "weeks": [
    {{
      "week_number": 1,
      "focus_area": "string",
      "topics": ["list", "of", "topics"],
      "goal": "string"
    }}
  ]
}}
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=prompt
        )
        response_text = response.text.strip()

        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        roadmap_data = json.loads(response_text.strip())

        insert_response = supabase.table("roadmaps").insert({
            "user_id": user_id,
            "resume_id": resume["id"],
            "roadmap_data": roadmap_data
        }).execute()

        return {
            "success": True,
            "roadmap_data": roadmap_data,
            "roadmap_id": insert_response.data[0]["id"]
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


class PitchRequest(BaseModel):
    target_role: str = None


@app.post("/generate-pitch")
async def generate_pitch(request: PitchRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        resume_result = supabase.table("resumes") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("uploaded_at", desc=True) \
            .limit(1) \
            .execute()

        if not resume_result.data:
            return {"success": False, "error": "No resume found. Please upload one first."}

        parsed_data = resume_result.data[0]["parsed_data"]
        role_context = request.target_role if request.target_role else "a relevant tech role based on their background"

        prompt = f"""Based on this candidate's resume, write a natural-sounding 30-second "tell me about yourself" elevator pitch for a job interview, tailored for {role_context}.

Resume data:
{json.dumps(parsed_data)}

Return ONLY valid JSON, no other text, no markdown code fences, in exactly this format:
{{
  "pitch": "the full elevator pitch script, written in first person, natural spoken tone, roughly 80-120 words",
  "tips": ["2-3 short tips", "on how to deliver it well", "e.g. pacing, emphasis, eye contact"]
}}

Make it sound like natural spoken language, not a written bio. Avoid generic phrases like "I am a passionate individual." Be specific to their actual projects and skills.
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=prompt
        )
        response_text = response.text.strip()

        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        pitch_data = json.loads(response_text.strip())

        return {"success": True, "pitch_data": pitch_data}
    except Exception as e:
        return {"success": False, "error": str(e)}

class JDMatchRequest(BaseModel):
    job_description: str


@app.post("/match-jd")
async def match_jd(request: JDMatchRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        resume_result = supabase.table("resumes") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("uploaded_at", desc=True) \
            .limit(1) \
            .execute()

        if not resume_result.data:
            return {"success": False, "error": "No resume found. Please upload one first."}

        parsed_data = resume_result.data[0]["parsed_data"]

        prompt = f"""Compare this candidate's resume against the job description below. Act as a strict, honest technical recruiter.

Resume data:
{json.dumps(parsed_data)}

Job description:
{request.job_description}

Return ONLY valid JSON, no other text, no markdown code fences, in exactly this format:
{{
  "match_score": "number 0-100, how well this candidate matches this specific job",
  "summary": "2-3 sentence honest summary of the overall fit",
  "matched_requirements": ["list of specific requirements from the JD that the candidate clearly meets"],
  "missing_requirements": ["list of specific requirements from the JD that the candidate does not meet or show evidence of"],
  "suggestions": ["list of concrete, specific suggestions to improve fit for this exact job, e.g. reframing a project or highlighting a specific skill"]
}}

Be strict and specific — reference actual requirements from the job description and actual details from the resume, not generic statements. Most genuine candidates will have some gaps; do not inflate the score to be encouraging.

Resume text and job description above.
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=prompt
        )
        response_text = response.text.strip()

        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        match_data = json.loads(response_text.strip())

        return {"success": True, "match_data": match_data}
    except Exception as e:
        return {"success": False, "error": str(e)}
class StartInterviewRequest(BaseModel):
    target_role: str
    interview_type: str


@app.post("/start-interview")
async def start_interview(request: StartInterviewRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        resume_result = supabase.table("resumes") \
            .select("*") \
            .eq("user_id", user_id) \
            .order("uploaded_at", desc=True) \
            .limit(1) \
            .execute()

        if not resume_result.data:
            return {"success": False, "error": "No resume found. Please upload one first."}

        parsed_data = resume_result.data[0]["parsed_data"]

        prompt = f"""You are an experienced technical interviewer conducting a {request.interview_type} interview for the role of {request.target_role}.

Candidate's resume data:
{json.dumps(parsed_data)}

Ask your opening question. It should be natural, relevant to their background, and appropriate for a {request.interview_type} interview.

Return ONLY valid JSON, no other text, no markdown code fences, in this format:
{{
  "message": "your opening question, written conversationally as if speaking to the candidate"
}}
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=prompt
        )
        response_text = response.text.strip()
        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        opening = json.loads(response_text.strip())

        transcript = [{"role": "interviewer", "content": opening["message"]}]

        insert_response = supabase.table("interview_sessions").insert({
            "user_id": user_id,
            "transcript": transcript,
            "feedback": None,
            "score": None
        }).execute()

        session_id = insert_response.data[0]["id"]

        return {
            "success": True,
            "session_id": session_id,
            "transcript": transcript,
            "is_complete": False
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


class InterviewMessageRequest(BaseModel):
    session_id: str
    answer: str


MAX_EXCHANGES = 8


@app.post("/interview-message")
async def interview_message(request: InterviewMessageRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        session_result = supabase.table("interview_sessions") \
            .select("*") \
            .eq("id", request.session_id) \
            .eq("user_id", user_id) \
            .execute()

        if not session_result.data:
            return {"success": False, "error": "Interview session not found"}

        session = session_result.data[0]
        transcript = session["transcript"]

        transcript.append({"role": "candidate", "content": request.answer})

        interviewer_turns = len([m for m in transcript if m["role"] == "interviewer"])
        force_end = interviewer_turns >= MAX_EXCHANGES

        history_text = "\n".join(
            f"{m['role'].capitalize()}: {m['content']}" for m in transcript
        )

        if force_end:
            next_prompt = f"""This is a mock interview conversation so far:

{history_text}

The interview has reached its question limit. Return ONLY valid JSON, no markdown:
{{
  "message": "a brief, natural closing remark thanking the candidate",
  "should_end": true
}}
"""
        else:
            next_prompt = f"""This is a mock interview conversation so far:

{history_text}

This interview has had {interviewer_turns} interviewer question(s) so far. As the interviewer, respond with either a natural follow-up question based on their last answer, or move to a new relevant question.

IMPORTANT: Only set should_end to true if there have been at least 4 interviewer questions already. Otherwise always set should_end to false and continue asking a substantive question.

Return ONLY valid JSON, no other text, no markdown code fences, in this format:
{{
  "message": "your next question or closing remark",
  "should_end": true
}}
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=next_prompt
        )
        response_text = response.text.strip()
        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        next_turn = json.loads(response_text.strip())

        transcript.append({"role": "interviewer", "content": next_turn["message"]})

        supabase.table("interview_sessions").update({
            "transcript": transcript
        }).eq("id", request.session_id).execute()

        raw_should_end = next_turn.get("should_end", False)
        if isinstance(raw_should_end, str):
            is_complete = raw_should_end.strip().lower() == "true"
        else:
            is_complete = bool(raw_should_end)

        return {
            "success": True,
            "transcript": transcript,
            "is_complete": is_complete
        }
    except Exception as e:
        return {"success": False, "error": str(e)}


class EndInterviewRequest(BaseModel):
    session_id: str


@app.post("/end-interview")
async def end_interview(request: EndInterviewRequest, authorization: str = Header(None)):
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing or invalid token")

    token = authorization.replace("Bearer ", "")

    try:
        user_response = supabase.auth.get_user(token)
        user_id = user_response.user.id
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

    try:
        session_result = supabase.table("interview_sessions") \
            .select("*") \
            .eq("id", request.session_id) \
            .eq("user_id", user_id) \
            .execute()

        if not session_result.data:
            return {"success": False, "error": "Interview session not found"}

        transcript = session_result.data[0]["transcript"]
        history_text = "\n".join(
            f"{m['role'].capitalize()}: {m['content']}" for m in transcript
        )

        eval_prompt = f"""Review this complete mock interview transcript and provide honest, constructive final feedback.

Transcript:
{history_text}

Return ONLY valid JSON, no other text, no markdown code fences, in exactly this format:
{{
  "score": "number 0-100, overall interview performance",
  "overall_feedback": "3-4 sentence honest summary of how they did",
  "strengths": ["list", "of", "specific strengths shown in their answers"],
  "areas_to_improve": ["list", "of", "specific, actionable areas to improve"]
}}

Be honest and specific, referencing actual answers given, not generic encouragement.
"""

        response = gemini_client.models.generate_content(
            model="gemini-flash-latest",
            contents=eval_prompt
        )
        response_text = response.text.strip()
        if response_text.startswith("```"):
            response_text = response_text.split("```")[1]
            if response_text.startswith("json"):
                response_text = response_text[4:]

        feedback_data = json.loads(response_text.strip())

        supabase.table("interview_sessions").update({
            "feedback": feedback_data,
            "score": feedback_data.get("score")
        }).eq("id", request.session_id).execute()

        return {"success": True, "feedback": feedback_data}
    except Exception as e:
        return {"success": False, "error": str(e)}