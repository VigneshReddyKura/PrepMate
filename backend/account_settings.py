"""Student-managed data export and explicitly confirmed account removal."""
from datetime import datetime, timezone
from typing import Literal

from fastapi import Header, HTTPException
from fastapi.responses import JSONResponse
from pydantic import BaseModel, ConfigDict, Field
from supabase_auth.errors import AuthApiError

from pilot import context, is_admin

# Only student work and preferences. No provider payloads, credentials or admin flags.
SECTIONS = {
    'profiles': ['id'], 'preparation_settings': ['user_id'],
    'resume_preferences': ['user_id'], 'resumes': ['id'], 'resume_builders': ['id'],
    'roadmaps': ['id'], 'roadmap_task_progress': ['roadmap_id', 'task_key'],
    'interview_sessions': ['id'], 'communication_attempts': ['id'],
    'target_jobs': ['id'], 'cover_letters': ['id'], 'user_reports': ['id'],
}


class Removal(BaseModel):
    model_config = ConfigDict(extra='forbid')
    password: str = Field(min_length=1, max_length=128, repr=False)
    confirmation: Literal['DELETE']


def export_work(db, user):
    result = {}
    for table, keys in SECTIONS.items():
        owner = 'id' if table == 'profiles' else 'user_id'
        result[table] = []
        for offset in range(0, 5000, 250):
            query = db.table(table).select('*').eq(owner, user)
            for key in keys:
                query = query.order(key)
            rows = query.range(offset, offset + 249).execute().data
            result[table].extend(rows)
            if len(rows) < 250:
                break
        else:
            raise HTTPException(413, 'Your export is large. Contact support for a complete copy.')
    return result


def register_account(app, db, current_user, control, auth_client):
    @app.get('/account/export')
    def download(authorization: str = Header(None)):
        user = current_user(authorization)
        control.security_slot('account-export', user, 5, 3600)
        return JSONResponse({'success': True, 'exported_at': datetime.now(timezone.utc).isoformat(),
                             'work': export_work(db, user)}, headers={'Cache-Control': 'no-store'})

    @app.post('/account/delete')
    def remove(request: Removal, authorization: str = Header(None)):
        user = current_user(authorization)
        if is_admin(user):
            raise HTTPException(403, 'Transfer project ownership before deleting an owner account.')
        control.security_slot('account-removal', user, 4, 3600)
        # Resolve both identity and email server-side. Never accept a target ID or email.
        account = db.auth.admin.get_user_by_id(user).user
        if not account or account.id != user or not account.email:
            raise HTTPException(403, 'Could not confirm account ownership.')
        try:
            check = auth_client().auth.sign_in_with_password(
                {'email': account.email, 'password': request.password})
        except AuthApiError:
            raise HTTPException(403, 'Check your current password and try again.') from None
        if not check.user or check.user.id != user or not check.session:
            raise HTTPException(403, 'Could not confirm account ownership.')
        db.auth.admin.delete_user(user)
        # No request row referencing an account that just ceased to exist.
        if context.get():
            context.get().user_id = None
        return {'success': True}
