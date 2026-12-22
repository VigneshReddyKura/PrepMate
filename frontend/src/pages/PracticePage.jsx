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
  ],
  SQL:[
    ['Which clause filters rows before grouping?', ['ORDER BY','HAVING','WHERE','LIMIT'],2,'WHERE filters input rows. HAVING filters groups after aggregation.'],
    ['Which expression finds missing phone numbers stored as NULL?', ['phone = NULL','phone IS NULL','phone = 0','phone IS FALSE'],1,'Use IS NULL to test for missing values.'],
    ['Which join keeps every row from the left table even without a match?', ['INNER JOIN','CROSS JOIN','RIGHT JOIN','LEFT JOIN'],3,'A left join supplies NULL for the missing right side.'],
    ['Which keyword removes duplicate rows from a SELECT result?', ['DISTINCT','UNION ALL','AS','BETWEEN'],0,'SELECT DISTINCT returns each combination of selected values once.'],
    ['A column contains 4, NULL and 8. What does AVG return?', ['4','12','6','8'],2,'AVG ignores NULL, so divide 12 by two.']
  ],
  Python:[
    ['What does len("prep") return?', ['3','4','5','0'],1,'Each of the four letters counts once.'],
    ['What is list(range(2, 8, 2))?', ['[2, 4, 6]','[2, 4, 6, 8]','[4, 6, 8]','[2, 8]'],0,'Start at 2, add 2 each time and stop before 8.'],
    ['Which expression returns the last item of a nonempty list a?', ['a[0]','a[len(a)]','a[1]','a[-1]'],3,'Negative indices count from the end, starting at −1.'],
    ['Which built-in collection stores unique elements without preserving a sequence?', ['list','tuple','set','str'],2,'A set keeps distinct elements and has no positional indexing.'],
    ['After a = [1], b = a and b.append(2), what is a?', ['[1]','[1, 2]','[2]','None'],1,'Both names refer to the same mutable list.']
  ]
}

export default function PracticePage(){
  const [topic,setTopic]=useState('Fundamentals')
  const [sessions,setSessions]=useState({})
  const {questions=sets[topic],index=0,answers=[],retry=false}=sessions[topic]||{}
  function update(changes){
    setSessions(previous=>({...previous,[topic]:{...previous[topic],...changes}}))
  }
  const related=topic==='Fundamentals'?'structures':topic.toLowerCase()
  const missed=questions.filter((q,i)=>answers[i]!==q[2])
  const [prompt,options,key,explanation]=questions[index]||[]
  const choice=answers[index]
  return <main className="mx-auto max-w-2xl space-y-6 px-5 py-9">
    <div className="pm"><Brand/></div>
    <div><h1 className="text-3xl font-bold">Quick practice</h1>
      <p className="mt-2 text-gray-600">No account needed. Switch topics without losing your place. Leaving or reloading clears your answers. Guest scores stay separate from your saved plan.</p></div>
    <div className="flex flex-wrap gap-2">{Object.keys(sets).map(name=><button key={name} aria-pressed={topic===name} className="rounded-xl px-4 py-3 border border-gray-200 bg-white aria-pressed:bg-indigo-700 aria-pressed:text-white" onClick={()=>setTopic(name)}>{name}</button>)}</div>
    <section className="rounded-2xl border border-gray-200 bg-white p-6 space-y-4" aria-live="polite">
      {prompt?<><p className="text-sm text-indigo-700">{retry?'Retry · ':''}Question {index+1} of {questions.length}</p>
        <h2 className="text-xl font-semibold">{prompt}</h2>
        <div className="grid sm:grid-cols-2 gap-2">{options.map((option,i)=><button key={option} disabled={choice!=null}
          className={'text-left border rounded-xl p-4 '+(choice==null?'hover:bg-indigo-50':i===key?'bg-green-50 border-green-700':choice===i?'bg-amber-50':'border-gray-200')}
          onClick={()=>update({answers:[...answers,i]})}>{option}</button>)}</div>
        {choice!=null&&<><p role="status"><strong>{choice===key?'Correct.':'Answer · '+options[key]+'.'}</strong> {explanation}</p>
          <button className="bg-indigo-700 text-white px-5 py-3 rounded-xl" onClick={()=>update({index:index+1})}>{index+1===questions.length?'See results':'Next question'}</button></>}
      </>:<>
        <h2 className="text-xl font-bold">{retry?'Retry · ':''}{questions.length-missed.length} of {questions.length} correct</h2>
        {!!missed.length && <button className="bg-indigo-700 text-white px-5 py-3 rounded-xl" onClick={()=>update({questions:missed,answers:[],index:0,retry:true})}>Retry mistakes ({missed.length})</button>}
        <div className="rounded-xl bg-teal-50 p-4 space-y-1">
          <Link className="font-semibold text-teal-900 underline" to={'/core?tab=bank&topic='+related}>Study {topic==='Fundamentals'?'data structures':topic} in Core →</Link>
          <p className="text-sm text-teal-950">Sign in for worked answers and a new quiz. This guest score stays separate.</p>
        </div>
        {questions.map(([question,choices,correct,why],i)=><details className="border-t pt-3" key={question}>
          <summary className="cursor-pointer"><strong>{answers[i]===correct?'Correct':'Review'}</strong> · {question}</summary>
          <p className="mt-2">You chose {choices[answers[i]]}. Correct answer · {choices[correct]}</p><p>{why}</p>
        </details>)}
        <button className="text-indigo-700 underline" onClick={()=>update({questions:sets[topic],answers:[],index:0,retry:false})}>Try again</button>
      </>}
    </section>
    <div className="flex flex-wrap gap-5 font-semibold text-indigo-700"><Link to="/dashboard">Open my plan</Link><Link to="/help">Get help</Link><a href="/guides.html">Free guides</a></div>
  </main>
}
