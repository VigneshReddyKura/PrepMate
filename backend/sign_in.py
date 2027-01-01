"""Email confirmation by code or link, and optional Google sign-in."""
import logging
import re
import threading
import time
from typing import Annotated
from urllib.parse import urlencode

import httpx
from fastapi import HTTPException
from pydantic import BaseModel, ConfigDict, Field, StringConstraints, model_validator
from supabase_auth.errors import AuthApiError

from auth_recovery import sign_in_redirect

log = logging.getLogger(__name__)


class ConfirmEmail(BaseModel):
    model_config = ConfigDict(extra='forbid', hide_input_in_errors=True)
    email: str | None = Field(default=None, min_length=3, max_length=254)
    code: Annotated[str, StringConstraints(strip_whitespace=True, pattern=r'^[0-9]{6,10}$')] | None = None
    token_hash: str | None = Field(default=None, min_length=20, max_length=1000)

    @model_validator(mode='after')
    def one_proof(self):
        if bool(self.token_hash) == bool(self.email or self.code):
            raise ValueError('Use a code or a link')
        if not self.token_hash and not (self.email and self.code):
            raise ValueError('A code needs its email address')
        return self


class GoogleReturn(BaseModel):
    model_config = ConfigDict(extra='forbid', hide_input_in_errors=True)
    code: str = Field(min_length=8, max_length=2000)
    verifier: str = Field(min_length=43, max_length=128, pattern=r'^[A-Za-z0-9._~-]+$')


class GoogleStatus:
    """Ask Supabase whether Google is on, so the button never leads to an error."""
    def __init__(self, url, key):
        self.url, self.key = url, key
        self.lock = threading.Lock()
        self.value, self.expires = False, 0

    def fetch(self):
        result = httpx.get(self.url + '/auth/v1/settings', headers={'apikey': self.key}, timeout=5)
        result.raise_for_status()
        return result.json().get('external', {}).get('google') is True

    def enabled(self):
        with self.lock:
            if time.monotonic() >= self.expires:
                try:
                    self.value, wait = self.fetch(), 600
                except Exception as error:
                    log.warning('Sign-in options unavailable (%s)', type(error).__name__)
                    wait = 30
                self.expires = time.monotonic() + wait
            return self.value


def session_body(result):
    return {'success': True, 'access_token': result.session.access_token,
            'refresh_token': result.session.refresh_token,
            'expires_at': result.session.expires_at, 'user_id': result.user.id}


def ensure_profile(db, user_id):
    # Keeps any profile the student already has.
    db.table('profiles').upsert({'id': user_id, 'full_name': None, 'target_role': None},
                                on_conflict='id', ignore_duplicates=True).execute()


def provider_busy(error):
    status = str(getattr(error, 'status', ''))
    if status == '429':
        raise HTTPException(429, 'Sign-in service is busy. Please wait before trying again.', headers={'Retry-After': '60'})
    if not isinstance(error, AuthApiError) or status.startswith('5'):
        raise HTTPException(503, 'Sign-in is temporarily unavailable. Please try again shortly.')


def register_sign_in(app, db, control, auth_client, google, supabase_url):
    @app.get('/auth-options')
    def options():
        url = None
        if google.enabled():
            url = supabase_url + '/auth/v1/authorize?' + urlencode(
                {'provider': 'google', 'redirect_to': sign_in_redirect()})
        return {'success': True, 'email_code': True, 'google_url': url}

    @app.post('/confirm-email')
    def confirm(request: ConfirmEmail):
        if request.token_hash:
            proof = {'token_hash': request.token_hash, 'type': 'signup'}
        else:
            email = request.email.strip().lower()
            if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
                raise HTTPException(422, 'Enter a valid email address.')
            # A short code must not be guessable. The emailed link keeps working.
            control.security_slot('confirm-code', email, 10, 3600)
            proof = {'email': email, 'token': request.code, 'type': 'signup'}
        try:
            result = auth_client().auth.verify_otp(proof)
        except Exception as error:
            provider_busy(error)
            what = 'link' if request.token_hash else 'code'
            raise HTTPException(400, f'This {what} is wrong, expired or already used. Use the newest email, '
                                     'or sign in if you have already confirmed.') from None
        if not result.session or not result.user:
            raise HTTPException(400, 'Your email is confirmed. Sign in with your password.')
        try:
            ensure_profile(db, result.user.id)
        except Exception as error:
            # Signup already saved the profile, and this code cannot be used twice.
            log.warning('Profile check unavailable after confirmation (%s)', type(error).__name__)
        return session_body(result)

    @app.post('/auth/google')
    def google_return(request: GoogleReturn):
        try:
            result = auth_client().auth.exchange_code_for_session(
                {'auth_code': request.code, 'code_verifier': request.verifier})
        except Exception as error:
            provider_busy(error)
            raise HTTPException(400, 'Google sign-in did not finish. Please try again.') from None
        if not result.session or not result.user:
            raise HTTPException(400, 'Google sign-in did not finish. Please try again.')
        try:
            ensure_profile(db, result.user.id)
        except Exception as error:
            log.error('Profile setup failed after Google sign-in (%s)', type(error).__name__)
            raise HTTPException(503, 'Could not finish setting up your account. Please try Google again.') from None
        return session_body(result)
