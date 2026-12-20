"""Authenticated file adapters for provider-independent practice."""
from uuid import UUID

from fastapi import File, Header, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from communication_assessment import MAX_UPLOAD, decode_audio


def register_intelligence(app, db, current_user, control, extract):
    def private(**fields):
        return JSONResponse({'success': True, **fields}, headers={'Cache-Control': 'no-store'})

    @app.get('/intelligence/resumes/{identifier}')
    def resume(identifier: UUID, authorization: str = Header(None)):
        user = current_user(authorization)
        rows = db.table('resumes').select('raw_text').eq('user_id', user).eq(
            'id', str(identifier)).limit(1).execute().data
        if not rows:
            raise HTTPException(404, 'Resume not found.')
        text = rows[0].get('raw_text')
        if not text:
            raise HTTPException(422, 'No extracted text saved. Paste the resume text instead.')
        return private(text=text)

    @app.post('/intelligence/pdf')
    def pdf(file: UploadFile = File(...), authorization: str = Header(None)):
        user = current_user(authorization)
        control.security_slot('coach-pdf', user, 30, 3600)
        return private(text=extract(file))

    @app.post('/intelligence/delivery')
    def delivery(audio: UploadFile = File(...), authorization: str = Header(None)):
        user = current_user(authorization)
        control.security_slot('coach-audio', user, 30, 3600)
        _, metrics = decode_audio(audio.file.read(MAX_UPLOAD + 1))
        return private(metrics=metrics)
