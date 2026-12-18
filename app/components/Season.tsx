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

// Highlights sit on the star and the bulbs of the photographed tree.
const lights = [[50,7],[51,14],[44,17],[57,20],[42,27],[54,30],[36,33],[48,35],[64,36],[39,41],[64,44],[46,48],[28,49],[57,53],[75,52],[38,60],[61,60],[22,61],[60,65],[80,69],[25,72],[47,75],[70,76],[16,82],[75,84]];

function Fir() {
  return <div className={s.fir} aria-hidden="true">
    {lights.map(([x,y],i)=><i key={i} style={{
      left:x+"%", top:y+"%", animationDuration:(2.9+(i%4)*.65)+"s", animationDelay:-(i*1.63)%5+"s"
    }}/>)}
  </div>;
}

export function Season({place="header"}:{place?:"header"|"hero"|"footer"}) {
  const season=useSyncExternalStore(watch, holidays, () => "");
  if (!season) return null;
  if (place==="header") return <div className={s.circuit} data-winter={season} aria-hidden="true">
    <Signal/><Crystal className={s.emblem}/><Signal/>
  </div>;
  if (place==="footer") return <div className={s.goodwill}>
    <Signal footer/><div><span>Felices fiestas</span><small>Gimnasio del Cerebro</small></div><Signal footer/>
  </div>;
  return <div className={s.galaxy} data-season={season}>
    <div className={s.aurora}/>
    <div className={s.sky} aria-hidden="true">
      {Array.from({length:46},(_,i)=><i key={i} style={{left:(i*37.1)%100+"%",top:(i*53.7)%92+"%",animationDuration:(i%5)+8+"s",animationDelay:-(i*2.29)%11+"s"}}/>)}
      <Crystal/><Crystal/><Crystal/><Crystal/><Crystal/>
    </div>
    <div className={s.greeting}><Crystal/>{season==="navidad"?"Feliz Navidad":"Felices fiestas"}<span/></div>
    <Fir/>
  </div>;
}
