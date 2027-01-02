"""Password recovery uses Supabase user-scoped sessions, never admin password updates."""
import logging
import os
import re
from typing import Annotated
from urllib.parse import urlparse
from fastapi import HTTPException
from pydantic import BaseModel, Field, model_validator
from pilot import context

log=logging.getLogger(__name__)
# Short passwords are fine unless they are the ones guessed first. Keep in step with frontend/src/signIn.js.
EASY_WORDS = set('password passwd passcode qwerty qwertyuiop asdfgh asdfghjkl zxcvbnm abcd abcde abcdef abcdefgh letmein welcome iloveyou admin prepmate'.split())


def easy_password(password, email=''):
    word = re.sub('[^a-z]', '', password.lower())
    name = re.sub('[^a-z]', '', email.lower().split('@')[0])
    return not word or len(set(password)) < 5 or word in EASY_WORDS or (len(name) > 3 and word == name)


def check_easy_password(password, email=''):
    if easy_password(password, email):
        raise HTTPException(400, 'This password is too easy to guess. Add a word or two.')


class ForgotPassword(BaseModel):
    email:str=Field(min_length=3,max_length=254)

class ResetPassword(BaseModel):
    password:str=Field(min_length=8,max_length=128)
    token_hash:str|None=Field(default=None,min_length=20,max_length=1000)
    access_token:str|None=Field(default=None,min_length=20,max_length=10000)
    refresh_token:str|None=Field(default=None,min_length=10,max_length=10000)
    @model_validator(mode='after')
    def one_grant(self):
        if bool(self.token_hash)==bool(self.access_token or self.refresh_token):raise ValueError('Use exactly one recovery grant')
        if not self.token_hash and not(self.access_token and self.refresh_token):raise ValueError('Incomplete recovery session')
        if self.password.isspace():raise ValueError('Choose a password')
        return self

def reset_redirect():
    base=os.environ.get('FRONTEND_BASE_URL','https://prepmate-ruddy.vercel.app').rstrip('/')
    parsed=urlparse(base)
    if parsed.scheme not in ('http','https') or not parsed.netloc or parsed.username or parsed.password or parsed.query or parsed.fragment or parsed.path not in ('','/'):
        raise HTTPException(503,'Password recovery is not configured yet. Please contact the project owner.')
    if parsed.scheme!='https' and parsed.hostname not in ('localhost','127.0.0.1'):raise HTTPException(503,'Password recovery requires a secure website address.')
    return base+'/reset-password'

def sign_in_redirect():
    return reset_redirect().removesuffix('/reset-password') + '/login'


def sent_moments_ago(error):
    # Supabase uses one code for two limits. This one only means that this address
    # was emailed within the last minute, so that message is still on its way.
    return (getattr(error, 'code', None) == 'over_email_send_rate_limit'
            and 'security purposes' in str(error).lower())


def check_mail_delivery(error):
    """Report failures that affect everyone's email. Address-specific ones stay private."""
    check_mail_capacity(error)
    if getattr(error, 'code', None) == 'email_address_not_authorized':
        log.error('Email refused: custom SMTP is not set up in Supabase, so only team addresses get mail')
    elif not str(getattr(error, 'status', '')).startswith('5'):
        return
    raise HTTPException(503, 'We could not send the email. This is a problem on our side, not with your details. '
                             'Please try again later or contact support.')


def check_mail_capacity(error):
    # Only the provider-wide quota has a distinct public response.
    # Unknown accounts and address-specific failures stay indistinguishable.
    if getattr(error, 'code', None) == 'over_email_send_rate_limit':
        log.warning('Transactional email quota exhausted')
        raise HTTPException(429, 'Email delivery is temporarily limited. Contact support if you need help.',
                            headers={'Retry-After': '3600'})


def password_problem(error):
    # Fixed wording only: provider messages can carry private details.
    code = getattr(error, 'code', None)
    if code == 'weak_password':
        return 'Choose a stronger password. Make it longer, or add a number and a symbol.'
    if code == 'same_password':
        return 'Your new password must be different from your current one.'
    return None

def check_password_rules(error):
    problem = password_problem(error)
    if problem:raise HTTPException(400, problem)


def register_recovery(app,control,auth_client):
    @app.post('/resend-confirmation')
    def resend_confirmation(request: ForgotPassword):
        email = request.email.strip().lower()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+', email):
            raise HTTPException(422, 'Enter a valid email address.')
        control.security_slot('confirmation-email', email, 3, 3600)
        destination = sign_in_redirect()
        try:
            auth_client().auth.resend({'type': 'signup', 'email': email,
                                      'options': {'email_redirect_to': destination}})
        except Exception as error:
            if not sent_moments_ago(error):
                check_mail_delivery(error)
            log.warning('Confirmation resend not confirmed (%s)', type(error).__name__)
        return {'success': True, 'message': 'If confirmation is pending, check your inbox and spam folder for the link.'}

    @app.post('/forgot-password')
    def forgot_password(request:ForgotPassword):
        email=request.email.strip().lower()
        if not re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email):raise HTTPException(422,'Enter a valid email address.')
        control.security_slot('recovery-email',email,3,3600)
        destination=reset_redirect()
        try:auth_client().auth.reset_password_for_email(email,{'redirect_to':destination})
        except Exception as error:
            if not sent_moments_ago(error):
                check_mail_delivery(error)
            log.warning('Recovery request not confirmed (%s)',type(error).__name__)
        return {'success':True,'message':'If an account exists for this email, a recovery link will be sent. Check your inbox and spam folder. Delivery may take a few minutes.'}

    @app.post('/reset-password')
    def reset_password(request:ResetPassword):
        # Checked first, because using the link consumes it.
        check_easy_password(request.password)
        ctx=context.get()
        control.security_slot('recovery-submit',ctx.ip if ctx else 'unknown',60,3600)
        client=auth_client()
        try:
            if request.token_hash:
                result=client.auth.verify_otp({'token_hash':request.token_hash,'type':'recovery'})
            else:
                result=client.auth.set_session(request.access_token,request.refresh_token)
            if not result.session or not result.user:raise ValueError('No recovery session')
        except Exception:
            raise HTTPException(400,'This recovery link is invalid or expired. Request a new link. If you already submitted a new password, try signing in with it.')
        try:client.auth.update_user({'password':request.password})
        except Exception as error:
            problem=password_problem(error)
            # The link was consumed above, so another attempt needs a new one.
            if problem:raise HTTPException(400,problem+' Request a new recovery link to try again.')
            raise HTTPException(400,'The password could not be updated. Request a fresh recovery link and try a different password.')
        try:client.auth.sign_out({'scope':'global'})
        except Exception as error:log.warning('Recovery session sign-out unavailable (%s)',type(error).__name__)
        return {'success':True,'message':'Password updated. Sign in with your new password.'}
