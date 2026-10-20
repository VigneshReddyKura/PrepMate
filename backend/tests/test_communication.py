"""Offline scoring, real decoder and authenticated persistence checks."""
import copy
import io
import math
import struct
import subprocess
import unittest
import wave
from datetime import datetime, timezone
from types import SimpleNamespace
from unittest.mock import Mock, patch
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from pydantic import ValidationError
from postgrest.exceptions import APIError
from communication_assessment import (CATEGORIES, ContentFeedback, MAX_UPLOAD,
    RUBRIC_VERSION, assess_audio, compare_attempts, decode_audio, ground_evidence)
from communication_routes import register_communication_routes

USER, OTHER = str(uuid4()), str(uuid4())
TEXT = 'I built a study planner for our team. We tested it with five classmates and used their feedback to simplify the weekly schedule.'


def wav_bytes(seconds=10, silent=False):
    frames = bytes(int(seconds * 16000) * 2) if silent else b''.join(
        struct.pack('<h', int(math.sin(i * 2 * math.pi * 220 / 16000) * 5000)) for i in range(int(seconds * 16000)))
    result = io.BytesIO()
    with wave.open(result, 'wb') as output:
        output.setnchannels(1); output.setsampwidth(2); output.setframerate(16000); output.writeframes(frames)
    return result.getvalue()


def feedback():
    result = {'summary': 'A relevant example.', 'strengths': ['You explained the user feedback.']}
    for key, _, maximum in CATEGORIES:
        result[key] = {'points': maximum - 3, 'explanation': 'A clear example supports your main point.',
                       'evidence': [{'segment_index': 0, 'quote': 'We tested it with five classmates'}],
                       'improvement': 'Add a clear closing sentence.'}
    return result


def generator():
    return Mock(side_effect=[{'usable': True, 'language': 'en', 'reason': 'Clear speech.',
        'segments': [{'start_seconds': 0.0, 'end_seconds': 9.0, 'text': TEXT}]}, feedback()])


class AudioTests(unittest.TestCase):
    def test_real_decoder_normalises_wav_and_measures_duration(self):
        wav, metrics = decode_audio(wav_bytes())
        self.assertEqual(metrics['duration_seconds'], 10)
        self.assertEqual(metrics['long_pauses'], [])
        with wave.open(io.BytesIO(wav)) as audio:
            self.assertEqual((audio.getframerate(), audio.getnchannels()), (16000, 1))

    def test_browser_containers_decode_with_real_ffmpeg(self):
        import imageio_ffmpeg
        source = wav_bytes()
        for format_name, codec, extra in [('webm','libopus',[]), ('ogg','libopus',[]), ('mp4','aac',['-movflags','frag_keyframe+empty_moov'])]:
            with self.subTest(format=format_name):
                result = subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), '-nostdin','-loglevel','error','-f','wav','-i','pipe:0','-c:a',codec,*extra,'-f',format_name,'pipe:1'],input=source,capture_output=True,timeout=15,check=True,creationflags=getattr(subprocess,'CREATE_NO_WINDOW',0))
                _, metrics = decode_audio(result.stdout)
                self.assertAlmostEqual(metrics['duration_seconds'],10,delta=0.2)

    def test_silence_and_short_audio_are_rejected_before_model(self):
        for data in [wav_bytes(silent=True), wav_bytes(1), b'not audio', b'RIFFxxxxWAVEbad']:
            generate = Mock()
            with self.subTest(size=len(data)), self.assertRaises(HTTPException):
                assess_audio(data, 'Explain a project', generate)
            generate.assert_not_called()

    def test_oversize_rejected(self):
        with self.assertRaises(HTTPException) as caught:
            decode_audio(b'x' * (MAX_UPLOAD + 1))
        self.assertEqual(caught.exception.status_code, 413)

    def test_real_decoder_measures_internal_pause_not_leading_or_trailing_quiet(self):
        tone = wav_bytes()
        with wave.open(io.BytesIO(tone)) as source:
            pcm = source.readframes(source.getnframes())
        result = io.BytesIO()
        with wave.open(result, 'wb') as output:
            output.setnchannels(1); output.setsampwidth(2); output.setframerate(16000)
            output.writeframes(bytes(32000) + pcm[:160000] + bytes(64000) + pcm[:160000] + bytes(32000))
        _, metrics = decode_audio(result.getvalue())
        self.assertEqual(metrics['long_pauses'], [{'start_seconds': 6.0, 'duration_seconds': 2.0}])

    def test_total_is_computed_and_all_quotes_are_grounded(self):
        result = assess_audio(wav_bytes(), 'Explain a project', generator())
        self.assertEqual(result['score'], sum(item['points'] for item in result['categories']))
        self.assertEqual(sum(item['maximum'] for item in result['categories']), 100)
        self.assertEqual(result['categories'][0]['evidence'][0]['start_seconds'], 0)
        self.assertEqual(result['metrics']['word_count'], 23)

    def test_invented_quotes_and_paraphrases_are_rejected(self):
        for field, value in [('quote', 'I invented a rocket'), ('quote', 'We tested it with ten classmates')]:
            generate = generator()
            bad = feedback(); bad['clarity']['evidence'][0][field] = value
            first = {'usable': True, 'language': 'en', 'reason': 'Clear.', 'segments': [{'start_seconds': 0., 'end_seconds': 9., 'text': TEXT}]}
            generate.side_effect = [first, bad]
            with self.subTest(field=field), self.assertRaises(ValueError):
                assess_audio(wav_bytes(), 'Project', generate)

    def test_punctuation_and_segment_corrections_use_actual_transcript_spans(self):
        segments = [{'text': 'We tested it, with five classmates.', 'start_seconds': 2., 'end_seconds': 5.}]
        result = ground_evidence({'quote': 'we tested it with five classmates', 'segment_index': 99}, segments)
        self.assertEqual(result['quote'], 'We tested it, with five classmates')
        self.assertEqual(result['segment_index'], 0)
        self.assertEqual(result['start_seconds'], 2.)

    def test_no_score_for_non_speech_wrong_language_or_too_few_words(self):
        for usable, language, text in [(False, 'en', TEXT), (True, 'other', TEXT), (True, 'en', 'hello there')]:
            generate = Mock(return_value={'usable': usable, 'language': language, 'reason': 'Fixture.',
                'segments': [{'start_seconds': 0., 'end_seconds': 9., 'text': text}]})
            with self.subTest(usable=usable, language=language), self.assertRaises(HTTPException):
                assess_audio(wav_bytes(), 'Project', generate)
            self.assertEqual(generate.call_count, 1)

    def test_out_of_audio_timestamps_are_rejected(self):
        generate = Mock(return_value={'usable': True, 'language': 'en', 'reason': 'Clear.',
            'segments': [{'start_seconds': 0., 'end_seconds': 30., 'text': TEXT}]})
        with self.assertRaises(ValueError):
            assess_audio(wav_bytes(), 'Project', generate)

    def test_rubric_rejects_string_boolean_or_out_of_range_points(self):
        for value in ['20', True, 26]:
            bad = feedback(); bad['relevance']['points'] = value
            with self.subTest(value=value), self.assertRaises(ValidationError):
                ContentFeedback.model_validate(bad)
        bad = feedback(); bad['supporting_examples']['points'] = 16
        with self.assertRaises(ValidationError):
            ContentFeedback.model_validate(bad)

    def test_comparison_uses_actual_scores_and_same_rubric(self):
        result = assess_audio(wav_bytes(), 'Project', generator())
        previous = {'id': str(uuid4()), 'assessment': copy.deepcopy(result)}
        previous['assessment']['score'] -= 4
        self.assertEqual(compare_attempts(result, previous)['score_change'], 4)
        previous['assessment']['rubric_version'] = 'old'
        self.assertIsNone(compare_attempts(result, previous))


class Query:
    def __init__(self, db): self.db, self.filters, self.action, self.payload = db, [], 'select', None
    def select(self, fields): return self
    def eq(self, key, value): self.filters.append((key, value)); return self
    def order(self, *args, **kwargs): return self
    def limit(self, number): return self
    def insert(self, payload): self.action, self.payload = 'insert', payload; return self
    def update(self, payload): self.action, self.payload = 'update', payload; return self
    def execute(self):
        selected = [row for row in self.db.rows if all(row.get(k) == v for k,v in self.filters)]
        if self.action == 'insert':
            if any(row['id']==self.payload['id'] or (row.get('user_id')==self.payload['user_id'] and row.get('status')=='processing') for row in self.db.rows):
                raise APIError({'code':'23505','message':'duplicate','details':None,'hint':None})
            selected = [{'created_at': datetime.now(timezone.utc).isoformat(), 'assessment': None, 'error': None, **self.payload}]
            self.db.rows.extend(copy.deepcopy(selected))
        elif self.action == 'update':
            for row in selected: row.update(copy.deepcopy(self.payload))
        return SimpleNamespace(data=copy.deepcopy(selected))


class RouteTests(unittest.TestCase):
    def setUp(self):
        self.db = SimpleNamespace(rows=[])
        self.db.table = lambda _: Query(self.db)
        def current_user(auth):
            if not auth: raise HTTPException(401, 'Sign in')
            return USER if auth == 'Bearer alice' else OTHER
        app = FastAPI()
        register_communication_routes(app, self.db, current_user, Mock())
        self.client = TestClient(app)
        self.headers = {'Authorization': 'Bearer alice'}
        self.result = {'rubric_version': RUBRIC_VERSION, 'score': 70, 'categories': [], 'next_action': 'Use an example.'}
        self.assess = patch('communication_routes.assess_audio', return_value=self.result)
        self.worker = self.assess.start(); self.addCleanup(self.assess.stop)

    def submit(self, identifier=None, **overrides):
        data = {'attempt_id': identifier or str(uuid4()), 'topic': 'Explain a project', 'category': 'interview',
                'target_duration': '60', 'preparation_seconds': '15', **overrides}
        return self.client.post('/communication/attempts', headers=self.headers, data=data,
                                files={'audio': ('test.wav', b'synthetic', 'audio/wav')})

    def test_routes_require_authentication(self):
        self.assertEqual(self.client.get('/communication/attempts').status_code, 401)
        self.headers = {}
        self.assertEqual(self.submit().status_code, 401)
        self.worker.assert_not_called()

    def test_history_and_detail_are_owner_scoped(self):
        own = self.submit().json()['attempt']
        self.client.headers['Authorization'] = 'Bearer bob'
        self.assertEqual(self.client.get('/communication/attempts').json()['attempts'], [])
        self.assertEqual(self.client.get('/communication/attempts/' + own['id']).status_code, 404)

    def test_duplicate_upload_reuses_saved_result_without_model_call(self):
        identifier = str(uuid4())
        first, second = self.submit(identifier).json(), self.submit(identifier).json()
        self.assertEqual(first['attempt']['id'], second['attempt']['id'])
        self.assertEqual(self.worker.call_count, 1)
        self.assertEqual(len(self.db.rows), 1)
        self.assertNotIn('audio_hash', first['attempt'])

    def test_same_id_with_different_topic_is_rejected(self):
        identifier = str(uuid4()); self.submit(identifier)
        self.assertEqual(self.submit(identifier, topic='Different').status_code, 409)
        self.assertEqual(self.worker.call_count, 1)

    def test_failure_saves_no_score_and_does_not_expose_provider_error(self):
        self.worker.side_effect = ValueError('Private model output')
        response = self.submit().json()['attempt']
        self.assertEqual(response['status'], 'failed')
        self.assertIsNone(response['assessment'])
        self.assertNotIn('Private', response['error'])

    def test_foreign_previous_attempt_is_rejected(self):
        first = self.submit().json()['attempt']
        self.headers = {'Authorization': 'Bearer bob'}
        self.assertEqual(self.submit(previous_attempt_id=first['id']).status_code, 404)
        self.assertEqual(self.worker.call_count, 1)

    def test_changed_topic_or_duration_cannot_be_compared(self):
        first = self.submit().json()['attempt']
        for overrides in [{'topic': 'Other'}, {'target_duration': '120'}, {'preparation_seconds': '0'}]:
            self.assertEqual(self.submit(previous_attempt_id=first['id'], **overrides).status_code, 409)

    def test_stale_processing_attempt_recovers_to_failed(self):
        self.db.rows.append({'id':str(uuid4()), 'user_id':USER, 'status':'processing', 'created_at':'2020-01-01T00:00:00+00:00'})
        response = self.client.get('/communication/attempts', headers=self.headers).json()
        self.assertEqual(response['attempts'][0]['status'], 'failed')

    def test_second_active_assessment_is_rejected_without_model_work(self):
        self.db.rows.append({'id':str(uuid4()),'user_id':USER,'status':'processing','created_at':datetime.now(timezone.utc).isoformat()})
        self.assertEqual(self.submit().status_code,429)
        self.worker.assert_not_called()


if __name__ == '__main__': unittest.main()
