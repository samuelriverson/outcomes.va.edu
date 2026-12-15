import {useEffect,useRef,useState,type PointerEvent} from 'react'
import {home,isDrag,pan,svgPoint,zoomBy,type Viewport} from './viewport'

type Gesture={id:number;target:Element;view:Viewport;cx:number;cy:number;inverse:DOMMatrix;dragged:boolean}
type Event=PointerEvent<SVGSVGElement>

export function useMapView(){
  const [view,setView]=useState(home)
  const [dragging,setDragging]=useState(false)
  const [hover,setHover]=useState<string>()
  const gesture=useRef<Gesture|null>(null)
  const suppress=useRef(false)
  function finish(){
    const g=gesture.current
    if(!g)return
    gesture.current=null
    if(g.target.hasPointerCapture(g.id))g.target.releasePointerCapture(g.id)
    setDragging(false)
    setHover(undefined)
  }
  useEffect(()=>{
    window.addEventListener('blur',finish)
    window.addEventListener('resize',finish)
    return ()=>{
      window.removeEventListener('blur',finish)
      window.removeEventListener('resize',finish)
      finish()
    }
  },[])
  function start(e:Event){
    if(!e.isPrimary){finish();suppress.current=true;return}
    if(e.button!==0)return
    suppress.current=false
    if(view.k===1)return
    const inverse=e.currentTarget.getScreenCTM()?.inverse()
    if(!inverse||!Number.isFinite(inverse.a))return
    const target=e.target as Element
    target.setPointerCapture(e.pointerId)
    gesture.current={id:e.pointerId,target,view,cx:e.clientX,cy:e.clientY,inverse,dragged:false}
  }
  function move(e:Event){
    const g=gesture.current
    if(!g||g.id!==e.pointerId)return
    if(!g.dragged&&!isDrag(e.clientX-g.cx,e.clientY-g.cy))return
    g.dragged=suppress.current=true
    setDragging(true)
    setHover(undefined)
    const from=svgPoint(g.inverse,g.cx,g.cy)
    const to=svgPoint(g.inverse,e.clientX,e.clientY)
    setView(pan(g.view,to.x-from.x,to.y-from.y))
  }
  function end(e:Event){
    if(e.pointerId===gesture.current?.id)finish()
  }
  function update(next:Viewport){finish();setView(next);setHover(undefined)}
  return {view,hover,setHover,dragging,zoomBy:(step:number)=>update(zoomBy(view,step)),
    reset:()=>update(home),shift:(dx:number,dy:number)=>update(pan(view,dx,dy)),
    events:{onPointerDown:start,onPointerMove:move,onPointerUp:(e:Event)=>{move(e);end(e)},
      onPointerCancel:end,onLostPointerCapture:end,onPointerLeave:()=>setHover(undefined),
      onClickCapture:(e:React.MouseEvent)=>{
        if(suppress.current&&e.detail>0){e.preventDefault();e.stopPropagation();suppress.current=false}
      }}
  }
}
