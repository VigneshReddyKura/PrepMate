import {afterEach,expect,test} from 'vitest'
import {cleanup,fireEvent,render,screen,within} from '@testing-library/react'
import {MemoryRouter} from 'react-router-dom'
import LandingPage from '../src/pages/LandingPage'

afterEach(cleanup)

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
})
