import { test, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import PrivacyPage from '../src/pages/PrivacyPage'

test('names the AI provider and links its terms', () => {
  render(<MemoryRouter><PrivacyPage/></MemoryRouter>)
  expect(screen.getByText(/Google’s Gemini API\. This can include your resume/)).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Gemini API terms' }).getAttribute('href')).toBe('https://ai.google.dev/gemini-api/terms')
})
