"""Validated model outputs and deterministic roadmap progress helpers."""
from typing import Annotated, Literal
from pydantic import BaseModel, ConfigDict, Field, StrictBool

Text = Annotated[str, Field(min_length=1, max_length=30000)]
Score = Annotated[float, Field(ge=0, le=100, allow_inf_nan=False, strict=True)]
Dimension = Annotated[float, Field(ge=0, le=10, allow_inf_nan=False, strict=True)]


class Output(BaseModel):
    model_config = ConfigDict(extra="ignore")


class Project(Output):
    title: Text
    description: Text


class Experience(Output):
    role: Text
    organization: Text
    description: Text


class Education(Output):
    degree: Text
    institution: Text


class Scores(Output):
    overall: Score
    clarity: Dimension
    technical_depth: Dimension
    ats_friendliness: Dimension
    impact: Dimension


class RecommendedRole(Output):
    role: Text
    reason: Text
    what_it_involves: Text


class Verdict(Output):
    would_shortlist: Literal["Yes", "No", "Maybe"]
    reason: Text


class Analysis(Output):
    overall_impression: Text
    scores: Scores
    strengths: list[Text]
    weaknesses: list[Text]
    ats_tips: list[Text]
    recommended_roles: list[RecommendedRole]
    interviewer_verdict: Verdict


class BuiltResume(Output):
    name: str | None = None
    email: str | None = None
    skills: list[Text]
    projects: list[Project]
    experience: list[Experience]
    education: list[Education]
    summary: Text


class ParsedResume(Output):
    name: str | None = None
    email: str | None = None
    skills: list[Text]
    projects: list[Project]
    experience: list[Experience]
    education: list[Education]
    analysis: Analysis


class Week(Output):
    week_number: Annotated[int, Field(ge=1, le=4, strict=True)]
    focus_area: Text
    topics: Annotated[list[Text], Field(min_length=1, max_length=30)]
    goal: Text


class Roadmap(Output):
    target_role: Text
    identified_gaps: list[Text]
    weeks: Annotated[list[Week], Field(min_length=4, max_length=4)]

    def model_post_init(self, context):
        if sorted(w.week_number for w in self.weeks) != [1, 2, 3, 4]:
            raise ValueError("Roadmap must contain weeks 1 through 4 exactly once")


class Opening(Output):
    message: Text


class InterviewTurn(Opening):
    should_end: StrictBool


class BuilderTurn(Opening):
    ready_to_generate: StrictBool


class Feedback(Output):
    # The existing interview_sessions.score column is PostgreSQL integer.
    score: Annotated[int, Field(strict=True, ge=0, le=100)]
    overall_feedback: Text
    strengths: list[Text]
    areas_to_improve: list[Text]


class Pitch(Output):
    pitch: Text
    tips: list[Text]


class TailoredBullet(Output):
    original: Text
    tailored: Text
    reason: Text


class Match(Output):
    match_score: Score
    summary: Text
    matched_requirements: list[Text]
    missing_requirements: list[Text]
    suggestions: list[Text]
    tailored_bullets: list[TailoredBullet]


class CoverLetter(Output):
    cover_letter: Text


def roadmap_tasks(roadmap, progress=()):
    """Stable keys reference immutable generated topics; legacy plans also work."""
    completed = {p["task_key"] for p in progress if p.get("completed")}
    tasks = []
    for wi, week in enumerate(roadmap.get("weeks", [])):
        for ti, topic in enumerate(week.get("topics", [])):
            key = f"{wi}:{ti}"
            tasks.append({"key": key, "title": topic,
                          "week_number": week.get("week_number", wi + 1),
                          "focus_area": week.get("focus_area", ""),
                          "completed": key in completed})
    return tasks
