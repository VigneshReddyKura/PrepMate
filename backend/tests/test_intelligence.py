from unittest import TestCase
from unittest.mock import patch
from uuid import uuid4

import test_milestone as fixture
from test_communication import wav_bytes
from test_milestone import AUTH, USER, main


class IntelligenceTests(TestCase):
    def setUp(self):
        fixture.MilestoneTests.setUp(self)

    def test_raw_resume_is_private_and_uncached(self):
        key=str(uuid4())
        self.db.rows['resumes']=[dict(id=key,user_id=USER,raw_text='Skills: Python',parsed_data={'private':1})]
        path='/intelligence/resumes/'+key
        self.assertEqual(self.client.get(path).status_code,401)
        self.assertEqual(self.client.get(path,headers={'Authorization':'Bearer bob'}).status_code,404)
        result=self.client.get(path,headers=AUTH)
        self.assertEqual(result.json(),{'success':True,'text':'Skills: Python'})
        self.assertEqual(result.headers['cache-control'],'no-store')

    def test_audio_without_gemini(self):
        path='/intelligence/delivery'
        with patch.object(main,'gemini_client',None),patch.object(main.pilot,'generate') as generate:
            audio=wav_bytes()
            files={'audio':('sample.wav',audio)}
            self.assertEqual(self.client.post(path,files=files).status_code,401)
            response=self.client.post(path,files=files,headers=AUTH)
            metrics=response.json()['metrics']
            self.assertAlmostEqual(metrics['duration_seconds'],10,places=1)
            self.assertEqual(metrics['long_pauses'],[])
            self.assertNotIn('transcript',response.json())
            self.assertEqual(self.client.post(path,files={'audio':('x',b'bad')},headers=AUTH).status_code,422)
            self.assertFalse(self.db.rows.get('ai_calls'))
            generate.assert_not_called()

    def test_pdf_without_gemini(self):
        path='/intelligence/pdf'
        files={'file':('resume.pdf',b'%PDF-mock')}
        self.assertEqual(self.client.post(path,files=files).status_code,401)
        self.assertEqual(self.client.post(path,files={'file':('x',b'bad')},headers=AUTH).status_code,400)
        with patch.object(main,'gemini_client',None),patch.object(main,'PdfReader') as reader:
            reader.return_value.is_encrypted=False
            reader.return_value.pages[0].extract_text.return_value='TEST'
            reader.return_value.pages=[reader.return_value.pages[0]]
            self.assertEqual(self.client.post(path,files=files,headers=AUTH).json()['text'],'TEST')
        self.assertFalse(self.db.rows.get('resumes'))
        self.assertFalse(self.db.rows.get('ai_calls'))
