"""Only the main-branch GitHub Actions retention job may request this operation."""
from functools import lru_cache

import jwt
from fastapi import Header, HTTPException

from pilot_maintenance import maintain

ISSUER = "https://token.actions.githubusercontent.com"
AUDIENCE = "https://prepmate-backend-wjn4.onrender.com/maintenance/retention"
REPO = "VigneshReddyKura/PrepMate"
REF = "refs/heads/main"


@lru_cache(maxsize=1)
def signing_keys():
    return jwt.PyJWKClient(ISSUER + "/.well-known/jwks", timeout=8)


def authorized_event(token):
    try:
        if len(token) > 12000 or jwt.get_unverified_header(token).get("alg") != "RS256":
            raise ValueError()
        key = signing_keys().get_signing_key_from_jwt(token).key
        claims = jwt.decode(token, key, algorithms=["RS256"], audience=AUDIENCE, issuer=ISSUER,
                            options={"require": ["exp", "iat", "sub", "nbf"]})
        expected = {
            "repository_id": "1298027536", "repository_owner_id": "247121392",
            "repository": REPO, "ref": REF,
            "workflow_ref": f"{REPO}/.github/workflows/retention.yml@{REF}",
        }
        if any(claims.get(k) != v for k, v in expected.items()):
            raise ValueError()
        if claims.get("event_name") not in ("schedule", "workflow_dispatch"):
            raise ValueError()
        return claims["event_name"]
    except jwt.PyJWKClientConnectionError:
        raise HTTPException(503, "Workflow verification temporarily unavailable.") from None
    except (jwt.PyJWTError, ValueError):
        raise HTTPException(403, "Invalid maintenance identity.") from None


def register_retention(app, db):
    @app.post("/maintenance/retention", include_in_schema=False)
    def retention(x_workflow_token: str = Header(default="")):
        # Manual dispatch can only preview. The signed event determines the mode.
        event = authorized_event(x_workflow_token)
        return maintain(db, apply=event == "schedule")
