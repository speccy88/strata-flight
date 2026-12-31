import {tilePaths} from './surfaces.js'
import {missions} from './mine.js'
const $=id=>document.getElementById(id)
const originals=await (await fetch('reference/index.json')).json()
const titles={floor:'Grating',wall:'Wall',armor:'Armor',shutter:'Hatch',rock:'Rock',tech:'Utilities',trim:'Trim',hazard:'Caution',apron:'Landing pad',hull:'Hull',beam:'Beam',crate:'Cargo',tower:'Tower',pilot:'Cockpit',machine:'Drone',sky:'Sky'}
let active='floor'
const menu=$('mission')
missions.forEach((m,i)=>menu.add(new Option('0'+(i+1)+' / '+m.name,i)))
const grid=$('grid')
function choose(k){
 active=k
 const path=tilePaths(+menu.value)[k]
 const stem=path.slice(6,-5)
 const orig=originals[stem]
 for(const el of grid.children)el.setAttribute('aria-pressed',String(el.dataset.key===k))
 $('originalSize').textContent=orig.w+' × '+orig.h
 $('old').src='reference/'+stem+'.png'
 $('name').textContent=titles[k]
 $('file').textContent=orig.name
 $('newSize').textContent=''
 $('fresh').onload=()=>{$('newSize').textContent=$('fresh').naturalWidth+' × '+$('fresh').naturalHeight}
 $('fresh').src=path
 $('save').href=path;$('save').download='Strata-'+stem+'.webp'
}
function show(){
 const paths=tilePaths(+menu.value)
 grid.replaceChildren()
 for(const [k,title] of Object.entries(titles)){
  const cell=document.createElement('button'),img=new Image()
  cell.dataset.key=k;img.alt='';img.src=paths[k]
  cell.append(img,title);cell.onclick=()=>choose(k)
  grid.append(cell)
 }
 choose(active)
}
menu.onchange=show
show()
