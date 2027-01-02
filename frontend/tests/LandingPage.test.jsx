import {afterEach,expect,test} from 'vitest'
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import LandingPage from '../src/pages/LandingPage'

afterEach(()=>{cleanup();localStorage.clear()})

test('public practice provides feedback without an account and preserves interview examples',()=>{
  render(<MemoryRouter><LandingPage/></MemoryRouter>)
  expect(screen.getByRole('link',{name:'Try a question'}).getAttribute('href')).toBe('#practice')
  const sample=within(document.getElementById('practice'))
  fireEvent.click(sample.getByRole('button',{name:/3/}))
  expect(sample.getByRole('status').textContent).toMatch(/Try again/)
  fireEvent.click(sample.getByRole('button',{name:/2/}))
  expect(sample.getByRole('status').textContent).toMatch(/Correct!/)
  fireEvent.click(screen.getByRole('button',{name:'Improved answer'}))
  screen.getByText('What improved')
  fireEvent.click(screen.getByRole('button',{name:'First answer'}))
  screen.getByText('Practice tip')
  expect(screen.getByRole('link',{name:'Get started'}).getAttribute('href')).toBe('/login?mode=signup')
  expect(screen.getByRole('link',{name:'Sign in'}).getAttribute('href')).toBe('/login')
  expect(screen.getByRole('link',{name:'Take a timed mock'}).getAttribute('href')).toBe('/core?tab=mocks')
  expect(document.querySelector('.hero').textContent).not.toMatch(/TCS|Infosys/)
  screen.getByText(/Have a company in mind/)
})

test('a signed-in student is sent to the dashboard, not to sign up again',()=>{
  localStorage.setItem('access_token','test')
  render(<MemoryRouter><LandingPage/></MemoryRouter>)
  expect(screen.queryByText('Sign in')).toBeNull()
  expect(screen.getByRole('link',{name:'Open dashboard'}).getAttribute('href')).toBe('/dashboard')
  expect(document.querySelector('a[href*="signup"]')).toBeNull()
})
