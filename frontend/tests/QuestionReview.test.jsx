import {test,expect,vi,afterEach} from 'vitest'
import {cleanup,fireEvent,render,screen} from '@testing-library/react'
import QuestionReview from '../src/components/QuestionReview'
import {requestJSON} from '../src/api'

vi.mock('../src/api',()=>({requestJSON:vi.fn()}))
afterEach(()=>{cleanup();vi.resetAllMocks()})
const question={id:'sql-5',options:['3','18','9','2']}
const solution={answer:3,explanation:'Two numbers are present.',reasons:['Counts every row','Adds values','Computes mean',null]}

test('shows the chosen misconception and sends only question metadata and student text',async()=>{
  requestJSON.mockRejectedValueOnce(new Error('Offline')).mockResolvedValueOnce({success:true})
  render(<QuestionReview question={question} solution={solution} choice={1}/>)
  screen.getByText(/Why your choice missed/)
  fireEvent.click(screen.getByText('Compare all options'))
  screen.getByText(/Computes mean/)
  fireEvent.click(screen.getByText(/Report a question/))
  fireEvent.change(screen.getByLabelText('Issue'),{target:{value:'Unclear wording'}})
  fireEvent.change(screen.getByRole('textbox'),{target:{value:'Please clarify the column.'}})
  const send=()=>fireEvent.click(screen.getByRole('button',{name:'Send question report'}))
  send()
  await screen.findByText('Offline')
  send()
  await screen.findByText(/Report saved for sql-5/)
  const [[path,first],[,second]]=requestJSON.mock.calls
  expect(path).toBe('/feedback')
  expect(first.body).toEqual(second.body)
  expect(JSON.parse(second.body)).toEqual({id:expect.any(String),category:'problem',feature:'core',message:'[Core v1 · sql-5] Unclear wording — Please clarify the column.'})
})
test('a skip and an older explanation can be reported without inventing an answer',()=>{
  render(<QuestionReview question={question} solution={{answer:3}} choice={null}/>)
  expect(screen.queryByText(/Why your choice/)).toBeNull()
  expect(screen.queryByText('Compare all options')).toBeNull()
  screen.getByText(/Report a question/)
})
