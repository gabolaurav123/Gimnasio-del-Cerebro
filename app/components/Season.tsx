"use client";

import { useSyncExternalStore } from "react";
import s from "./Season.module.css";

function watch(update: () => void) {
  const timer = window.setInterval(update, 3600000);
  return () => window.clearInterval(timer);
}

function holidays() {
  const parts = new Intl.DateTimeFormat("es-AR", {
    timeZone: "America/Argentina/Tucuman", month: "2-digit", day: "2-digit",
  }).formatToParts(new Date());
  const month = Number(parts.find(p => p.type === "month")?.value);
  const day = Number(parts.find(p => p.type === "day")?.value);
  if (month === 12) return day <= 25 ? "navidad" : "fiestas";
  return month === 1 && day <= 6 ? "fiestas" : "";
}

function Crystal({className}:{className?:string}) {
  return <svg viewBox="0 0 60 60" fill="none" aria-hidden="true" className={className}>
    <g stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      {[0,60,120,180,240,300].map(a=><g transform={`rotate(${a} 30 30)`} key={a}>
        <path d="M30 30V3m-6 4 6 6 6-6m-14 8 8 7 8-7M30 30 24 20 30 17"/>
        <circle cx="30" cy="3" r="1.2" fill="currentColor"/>
      </g>)}
    </g>
  </svg>;
}

function Signal({footer=false}:{footer?:boolean}) {
  return <svg className={s.signal} viewBox="0 0 560 62" preserveAspectRatio="xMidYMid meet" fill="none" aria-hidden="true">
    <g stroke="currentColor" strokeWidth=".8">
      <path d="M0 31H121L146 47H229L265 14H320L361 31H560M61 31 121 11 170 31H232L247 46H410L448 31"/>
      <path d="M156 58 191 21 247 46 292 20 335 44 361 31 390 9 460 31 500 15" opacity=".54"/>
    </g>
    {[[120,31],[146,47],[265,14],[320,14],[361,31],[247,46],[390,9],[448,31],[191,21],[500,15]].map(([x,y],i)=>
      <circle cx={x} cy={y} r={i%3 ? 2 : 3} key={x} fill={i%2 ? "currentColor":"#ffd990"} className={s.dot} style={{animationDelay:-i*.81+"s"}}/>)}
    {footer && <path fill="#fff8cf" d="M291 6Q292 19 306 20 292 21 291 34 290 21 276 20 290 19 291 6"/>}
  </svg>;
}

// The spiral is projected in two halves so the back passes appear behind the star network.
const pi=Math.PI;
const polar = (i:number,shift=0) => {
  const t=i/300, turn=11*pi*t+shift;
  return [135+(7+104*t)*Math.cos(turn), 48+252*t+(1+12*t)*Math.sin(turn)];
};
const point = (i:number,shift=0) => polar(i,shift).map(n=>+n.toFixed(1)).join(",");
function arc(a:number,b:number,shift=0) {
  const line=[];
  for(let i=a;i<=b;i+=2) line.push(point(i,shift));
  return "M"+line.join(" ");
}
const spirals=Array.from({length:11},(_,i)=>arc(Math.round(300*i/11),Math.round(300*(i+1)/11)));
const mesh=Array.from({length:8},(_,i)=>{
  const low=i*33+40;
  return `M${point(low-33)} L${point(low)} ${point(low+17)} ${point(low-14)} Z M${point(low-33)} L${point(low+17)}`;
});

function Constellation() {
  return <svg className={s.tree} viewBox="0 0 270 355" fill="none" aria-hidden="true">
    <defs>
      <linearGradient id="gdc-ice" x1="0" y1="0" x2="1" y2=".5">
        <stop stopColor="#55c7ff"/><stop offset=".4" stopColor="#e4ffff"/><stop offset=".74" stopColor="#69ecff"/><stop offset="1" stopColor="#6599ff"/>
      </linearGradient>
      <radialGradient id="gdc-star">
        <stop stopColor="#fffde3"/><stop offset=".11" stopColor="#ffe7a5"/><stop offset=".32" stopColor="#ffba576b"/><stop offset="1" stopColor="#f5bc4800"/>
      </radialGradient>
      <radialGradient id="gdc-trunk">
        <stop stopColor="#35e7ff" stopOpacity=".88"/><stop offset=".3" stopColor="#0273fe" stopOpacity=".38"/><stop offset="1" stopColor="#0164de" stopOpacity="0"/>
      </radialGradient>
      <path id="gdc-pulse" d="M0-9Q.7-.8 7 0Q.7.8 0 9Q-.7.8-7 0Q-.7-.8 0-9" fill="#fff4d1"/>
    </defs>
    <ellipse cx="135" cy="315" rx="134" ry="36" fill="url(#gdc-trunk)"/>
    <ellipse cx="135" cy="315" rx="95" ry="10" stroke="#97f8ff" strokeOpacity=".6"/>
    <path d="M135 43 21 297Q135 340 248 297Z" fill="#014696" fillOpacity=".14"/>
    <g stroke="#7bdeff" strokeWidth=".88" opacity=".54">{mesh.map((d,i)=><path key={i} d={d}/>)}</g>
    <g stroke="url(#gdc-ice)" strokeLinecap="round">
      {spirals.map((d,i)=><path key={d} d={d} opacity={i%2?.4:.96} strokeWidth={i%2?1.1:2.4}/>)}
    </g>
    <path d={arc(0,300,.36)} stroke="#8bdafa" strokeWidth=".85"/>
    <path d={arc(0,300,-.5)} stroke="#ffd98c" strokeWidth="1.6" strokeDasharray="1 5" strokeLinecap="round"/>
    <path d={arc(0,300)} className={s.comet} stroke="white" strokeWidth="3" strokeLinecap="round" strokeDasharray="28 450"/>
    {Array.from({length:44},(_,i)=>{
      const [x,y]=polar(i*6.75,i%3?.08:-.5);
      return <g key={i} transform={`translate(${x.toFixed(2)} ${y.toFixed(2)})`} className={s.node} style={{animationDelay:-i*.56+"s"}}>
        <circle r={i%3?10:14} fill={i%3?"url(#gdc-trunk)":"url(#gdc-star)"}/>
        <circle r={i%3?1.9:2.8} fill={i%3?"#f3ffff":"#ffeaac"}/>
        {i%5===0 && <use href="#gdc-pulse"/>}
      </g>;
    })}
    <g className={s.beacon}>
      <circle cx="135" cy="36" r="44" fill="url(#gdc-star)"/>
      <path d="M135 10 141 28 161 29 145 41 151 59 135 48 119 59 125 41 109 29 129 28Z" fill="#ffdf85" stroke="#fff6db" strokeWidth="1.5"/>
      <path d="M135 10V36L129 28ZM161 29 135 36 141 28ZM151 59 135 36 145 41ZM119 59 135 36 135 48ZM109 29 135 36 125 41Z" fill="#fffbe2"/>
    </g>
    {[[47,169],[185,77],[217,132],[87,111],[239,210],[27,238],[51,289],[191,301],[146,198],[166,119],[121,156],[196,233]].map(([x,y],i)=>
      <use key={x} href="#gdc-pulse" x={x} y={y} className={s.spark} style={{animationDelay:-i*.32+"s"}}/>)}
  </svg>;
}

export function Season({place="header"}:{place?:"header"|"hero"|"footer"}) {
  const season=useSyncExternalStore(watch, holidays, () => "");
  if (!season) return null;
  if (place==="header") return <div className={s.circuit} aria-hidden="true">
    <Signal/><Crystal className={s.emblem}/><Signal/>
  </div>;
  if (place==="footer") return <div className={s.goodwill}>
    <Signal footer/><div><Crystal/>Felices fiestas de parte de Gimnasio del Cerebro</div><Signal footer/>
  </div>;
  return <div className={s.galaxy} data-season={season}>
    <div className={s.aurora}/>
    <div className={s.sky} aria-hidden="true">
      {Array.from({length:46},(_,i)=><i key={i} style={{left:(i*37.1)%100+"%",top:(i*53.7)%92+"%",animationDuration:(i%5)+8+"s",animationDelay:-(i*2.29)%11+"s"}}/>)}
      <Crystal/><Crystal/><Crystal/><Crystal/><Crystal/>
    </div>
    <div className={s.greeting}><Crystal/>{season==="navidad"?"Feliz Navidad":"Felices fiestas"}<span/></div>
    <Constellation/>
  </div>;
}
