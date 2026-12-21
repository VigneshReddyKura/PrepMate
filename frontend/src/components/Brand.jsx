import { Link } from 'react-router-dom'
import icons from './icons.json'

export function Icon({name,size=19}) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" width={size} height={size} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    {icons[name].map(([Shape,attrs],i)=><Shape key={i} {...attrs}/>)}
  </svg>
}

export default function Brand({to='/'}) {
  return <Link className="brand" to={to}><img src="/mark.svg" alt="" width="39" height="36"/>PrepMate</Link>
}
