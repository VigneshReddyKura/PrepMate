import {useState} from 'react'
import {Link} from 'react-router-dom'
import Brand from '../components/Brand'

// Unscored examples kept separate from the assessment bank and private records.
const sets={
  Fundamentals:[
    ['Which structure removes the most recently added item first?', ['Queue','Stack','Set','Heap'],1,'A stack uses last in, first out. Undo history is a common example.'],
    ['How many distinct values can three bits represent?', ['3','6','8','9'],2,'Each of three positions has two choices. 2 × 2 × 2 = 8.'],
    ['Which HTTP method normally retrieves a resource without changing it?', ['GET','DELETE','PATCH','PUT'],0,'GET is intended for reading a resource.'],
    ['Which operation returns only elements shared by two sets?', ['Union','Difference','Complement','Intersection'],3,'An intersection includes an element only if it belongs to both sets.'],
    ['What does a database foreign key help enforce?', ['Sorting','Referential integrity','Compression','Encryption'],1,'A foreign key checks references to a key in the referenced table.']
  ],
  Aptitude:[
    ['A shop discounts a ₹600 backpack by 15%. What is the new price?', ['₹510','₹540','₹550','₹585'],0,'15% of ₹600 is ₹90. Subtract ₹90 from the original price.'],
    ['Three equal machines pack 90 boxes in 5 minutes. How many can two machines pack in 10 minutes?', ['60','90','100','120'],3,'Each machine packs 6 boxes per minute. Two machines working for 10 minutes pack 120.'],
    ['What is the median of 4, 10, 2, 7 and 12?', ['4','7','8','10'],1,'Sort the five values. The third value is 7.'],
    ['An interview starts at 11:25 and lasts 50 minutes. When does it end?', ['11:55','12:05','12:15','12:25'],2,'35 minutes takes you to noon. Add the remaining 15 minutes.'],
    ['A bag has 6 green and 4 red tokens. What is the probability of drawing a green token at random?', ['2/3','3/5','1/2','2/5'],1,'Six of the ten equally likely outcomes are green. Reduce 6/10 to 3/5.']
  ]
}

export default function PracticePage(){
  const [topic,setTopic]=useState('Fundamentals')
  const [answers,setAnswers]=useState([])
  const [index,setIndex]=useState(0)
  function reset(next){
    setTopic(next)
    setAnswers([])
    setIndex(0)
  }
  const questions=sets[topic]
  const [prompt,options,key,explanation]=questions[index]||[]
  const choice=answers[index]
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-9">
    <div className="pm"><Brand/></div>
    <div><h1 className="text-3xl font-bold">Quick practice</h1>
      <p className="mt-2 text-gray-600">Practise without signing in or connecting to the API. Answers stay on this page and do not count toward your saved plan.</p></div>
    <div className="flex gap-3">{Object.keys(sets).map(name=><button key={name} aria-pressed={topic===name} className="rounded-xl px-4 py-3 bg-white aria-pressed:bg-indigo-700 aria-pressed:text-white" onClick={()=>{if(topic!==name)reset(name)}}>{name}</button>)}</div>
    <section className="rounded-2xl border border-gray-200 bg-white p-6 space-y-4" aria-live="polite">
      {prompt?<>
        <p className="text-sm text-indigo-700">Question {index+1} of {questions.length}</p>
        <h2 className="text-xl font-semibold">{prompt}</h2>
        <div className="grid sm:grid-cols-2 gap-2">{options.map((option,i)=><button key={option} disabled={choice!=null}
          className={'text-left border rounded-xl p-4 '+(choice==null?'hover:bg-indigo-50':i===key?'bg-green-50 border-green-700':choice===i?'bg-amber-50':'border-gray-200')}
          onClick={()=>setAnswers([...answers,i])}>{option}</button>)}</div>
        {choice!=null&&<><p role="status"><strong>{choice===key?'Correct.':'Answer · '+options[key]+'.'}</strong> {explanation}</p>
          <button className="bg-indigo-700 text-white px-5 py-3 rounded-xl" onClick={()=>setIndex(index+1)}>{index+1===questions.length?'See results':'Next question'}</button></>}
      </>:<><h2 className="text-xl font-bold">{answers.filter((a,i)=>questions[i][2]===a).length} of {questions.length} correct</h2>
        <button className="text-indigo-700 underline" onClick={()=>reset(topic)}>Try again</button></>}
    </section>
    <div className="flex flex-wrap gap-5 font-semibold text-indigo-700"><Link to="/dashboard">Open my plan</Link><Link to="/help">Get help</Link><a href="/guides.html">Free guides</a></div>
  </main>
}
