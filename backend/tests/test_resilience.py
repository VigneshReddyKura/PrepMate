import json
import time
import unittest
from types import SimpleNamespace
from unittest.mock import patch, Mock

import httpx
import jwt
from cryptography.hazmat.primitives.asymmetric import rsa
from fastapi import HTTPException
import test_milestone as fixture
import main
import retention_route as route
from interview_learning import assess_interview


class ResilienceTests(unittest.TestCase):
    @patch("main.time.sleep")
    def test_metered_transient_retries(self, sleep):
        error = RuntimeError()
        error.code = 502
        with patch.object(main.pilot, "generate", side_effect=[error, httpx.ReadTimeout("timeout"), "ok"]) as calls:
            self.assertEqual(main.provider_request("model", "text", {}), "ok")
            self.assertEqual(calls.call_count, 3)
            self.assertEqual(sleep.call_count, 2)

    @patch("main.time.sleep")
    def test_exhaustion_and_nonretryable_failures(self, sleep):
        for error, count, status in [(TimeoutError(), 3, 503), (HTTPException(429), 1, 429)]:
            with patch.object(main.pilot, "generate", side_effect=error) as calls:
                with self.assertRaises(HTTPException) as exc:
                    main.provider_request("model", "text", {})
                self.assertEqual(exc.exception.status_code, status)
                self.assertEqual(calls.call_count, count)
        with patch.object(main.pilot, "generate", side_effect=ValueError("503 in unrelated text")) as calls:
            with self.assertRaises(ValueError):
                main.provider_request("model", "text", {})
            calls.assert_called_once()

    def test_invalid_assessment_repaired_once(self):
        valid = fixture.assessment_data()
        answer = {"transcript": [{"role":"interviewer","content":"Explain SQL"},
                                 {"role":"candidate","content":"My answer"}]}
        generate = Mock(side_effect=[SimpleNamespace(text=None), SimpleNamespace(text=json.dumps(valid))])
        report = assess_interview(answer, generate, main.parse_json_response)
        self.assertEqual(len(report["reviews"]), 1)
        self.assertEqual(generate.call_count, 2)

    def test_signed_workflow_boundary(self):
        private = rsa.generate_private_key(public_exponent=65537,key_size=2048)
        now = int(time.time())
        base = dict(iss=route.ISSUER,aud=route.AUDIENCE,sub="job",iat=now,nbf=now,exp=now+300,
                    repository=route.REPO,repository_id="1298027536",repository_owner_id="247121392",
                    ref=route.REF,event_name="schedule",
                    workflow_ref=f"{route.REPO}/.github/workflows/retention.yml@{route.REF}")
        with patch.object(route, "signing_keys") as keys, patch.object(route, "maintain",return_value={}) as run:
            keys.return_value.get_signing_key_from_jwt.return_value.key = private.public_key()
            with fixture.TestClient(main.app) as client:
                def send(**overrides):
                    token = jwt.encode({**base,**overrides},private,algorithm="RS256")
                    return client.post("/maintenance/retention?apply=true",headers={"X-Workflow-Token":token})
                for bad in [dict(aud="wrong"),dict(event_name="push"),dict(repository_id="0"),
                            dict(ref="refs/heads/other"),dict(workflow_ref="other"),dict(exp=now-1)]:
                    self.assertEqual(send(**bad).status_code,403)
                run.assert_not_called()
                self.assertEqual(send(event_name="workflow_dispatch").status_code,200)
                run.assert_called_with(main.supabase,apply=False)
                self.assertEqual(send().status_code,200)
                run.assert_called_with(main.supabase,apply=True)
