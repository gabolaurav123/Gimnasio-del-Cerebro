"use client";

import { useSyncExternalStore } from "react";
import s from "./Season.module.css";

function watch(update:()=>void) {
  const timer=window.setInterval(update,3600000);
  return ()=>window.clearInterval(timer);
}
function holidays() {
  const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Argentina/Tucuman",month:"2-digit",day:"2-digit"}).formatToParts(new Date());
  const day=Number(parts.find(p=>p.type==="month")?.value)*100 + Number(parts.find(p=>p.type==="day")?.value);
  return day>=1201 || day<=106;
}
const twigs=[[0,0,1],[14,-26,.84],[28,19,.8],[48,-20,.64],[69,4,.54],[78,-10,.42]];
function Corner({right=false}:{right?:boolean}) {
  const id=right?"right":"left";
  return <svg className={right?s.right:s.left} viewBox="0 0 148 92" fill="none">
    <defs>
      <radialGradient id={"bauble-"+id} cx=".32" cy=".23" r=".82">
        <stop stopColor="#ffac8c"/><stop offset=".34" stopColor="#dc4943"/><stop offset=".8" stopColor="#aa1c2f"/><stop offset="1" stopColor="#70172d"/>
      </radialGradient>
      <linearGradient id={"gold-"+id} x2=".7" y2="1"><stop stopColor="#fff3ba"/><stop offset=".45" stopColor="#f0bc60"/><stop offset="1" stopColor="#b07632"/></linearGradient>
    </defs>
    <g strokeLinecap="round">
      {twigs.map(([x,r,scale],index)=><g key={index} transform={`translate(${x-6} ${index===0?15:9}) rotate(${r+14}) scale(${scale})`}>
        <path d="M0 0Q39 3 80 0" stroke="#494e34" strokeWidth="2"/>
        {Array.from({length:18},(_,i)=><g key={i} transform={`translate(${i*4} 1)`}>
          <path d={`M0 0 Q6 -4 ${14-i*.3} ${-14+i*.54} Q6 -1 0 0`} fill={i%2?"#316a51":"#1c563f"}/>
          <path d={`M0 0 Q5 2 ${18-i*.5} ${15-i*.54} Q6 6 0 0`} fill={i%3?"#1f4738":"#518254"}/>
          <path d={`M0 0 l${18-i*.34} ${i%2?5:-6}`} stroke={i%3?"#427958":"#759460"} strokeWidth="1.4"/>
        </g>)}
      </g>)}
    </g>
    <path d="M35 18V52 M77 15V32" stroke="#b0833c" strokeWidth="1.2"/>
    <g className={s.ornament}>
      <rect x="31" y="47" width="8" height="7" rx="1.5" fill={`url(#gold-${id})`}/>
      <circle cx="35" cy="65" r="14.5" fill={`url(#bauble-${id})`}/>
      <path d="M22 63q13 9 26 0M22 67q13 9 26 0" stroke="#ffedb9" strokeWidth="1.2"/>
      <path d="M26 59q2-4 7-5" stroke="white" strokeWidth="2" opacity=".65" strokeLinecap="round"/>
    </g>
    <path d="m77 29 3 8 9 .6-7 6 2.3 9-7.3-5-7.3 5 2.3-9-7-6 9-.6z" fill={`url(#gold-${id})`} stroke="#ffe5a5"/>
    <g fill={`url(#bauble-${id})`}><circle cx="22" cy="22" r="5"/><circle cx="31" cy="17" r="5"/><circle cx="32" cy="26" r="4.5"/></g>
    <path d="M104 30q0 8 7 8-7 0-7 8 0-8-7-8 7 0 7-8M58 56q0 6 6 6-6 0-6 6 0-6-6-6 6 0 6-6" fill="#ffdc84" className={s.spark}/>
  </svg>;
}

export function Season({gym=false}:{gym?:boolean}) {
  const active=useSyncExternalStore(watch,holidays,()=>false);
  if(!active)return null;
  return <div data-season="navidad" data-gym={gym} className={s.season} aria-hidden="true">
    <div className={s.lights}>{Array.from({length:12},(_,i)=><svg key={i} viewBox="0 0 200 24" preserveAspectRatio="none">
      <path d="M0 1 Q100 22 200 1" fill="none" stroke="currentColor" strokeWidth="1.2"/>
      {[24,74,126,176].map((x,j)=><g key={j} transform={`translate(${x} ${j===1||j===2?11:5}) rotate(${j%2?-12:12})`}>
        <rect x="-2" y="0" width="4" height="3" rx="1" fill="currentColor"/>
        <ellipse className={s.bulb} cx="0" cy="6" rx="3" ry="4.4" fill={["#ffd372","#ed695c","#ffdf8f",gym?"#7ee6f4":"#77bb81"][j]}/>
      </g>)}
    </svg>)}</div>
    <Corner/><Corner right/>
  </div>;
}
