export const home={k:1,x:0,y:0}
export type Viewport=typeof home
export const width=865,height=440
export function pan({x,y,k}:Viewport,dx:number,dy:number){
  const bound=(v:number,size:number)=>Math.max(size*(1-k),Math.min(0,v))
  return {k,x:bound(x+dx,width),y:bound(y+dy,height)}
}
export function zoomBy(view:Viewport,step:number){
  const k=Math.max(1,Math.min(1.65,Math.round((view.k+step)*100)/100))
  if(k===1)return home
  const scale=(v:number,size:number)=>size/2+(v-size/2)*k/view.k
  return pan({k,x:scale(view.x,width),y:scale(view.y,height)},0,0)
}
export const isDrag=(dx:number,dy:number)=>Math.hypot(dx,dy)>=5
export function svgPoint(inverse:DOMMatrix,x:number,y:number){
  return {x:x*inverse.a+y*inverse.c+inverse.e,y:x*inverse.b+y*inverse.d+inverse.f}
}
