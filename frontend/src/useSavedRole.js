import {useEffect} from 'react'
import {requestJSON} from './api'

// Fill in the goal the student already saved, unless they have typed something first.
export function useSavedRole(setRole,wanted){
  useEffect(()=>{
    if(!wanted)return
    let live=true
    requestJSON('/preparation-settings').then(data=>{
      const saved=data?.settings?.target_role
      if(live&&saved)setRole(current=>current||saved.slice(0,200))
    }).catch(()=>{/* Typing a role still works. */})
    return ()=>{live=false}
  },[setRole,wanted])
}
