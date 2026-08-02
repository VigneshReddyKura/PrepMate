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

from fastapi import FastAPI, Header, HTTPException, UploadFile, File
from fastapi.middleware.cors import CORSMiddleware
from pypdf import PdfReader
import io

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173"],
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


from fastapi import Form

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