let ctx=null,master=null,amb=null,on=true;
function init(){if(ctx)return;ctx=new (window.AudioContext||window.webkitAudioContext)();master=ctx.createGain();master.gain.value=0.6;master.connect(ctx.destination)}
function noiseBuf(sec=1){const b=ctx.createBuffer(1,ctx.sampleRate*sec,ctx.sampleRate);const d=b.getChannelData(0);for(let i=0;i<d.length;i++)d[i]=Math.random()*2-1;return b}
let nb=null;
export function unlock(){init();if(ctx.state==='suspended')ctx.resume();if(!nb)nb=noiseBuf(2);startAmb();loadAll()}
// real recorded sounds (CC0, freesound.org) + radio voice lines
const FILES={boom:['boom','boomd'],big:['huge','boom2'],gun:['mg'],jet:['jet','jet2'],missile:['missile','missile2'],aa:['aa','aa2'],art:['art'],build:['hammer','drill','hammer','cons'],siren:['siren'],tank:['tank']};
const VOL={boom:0.9,big:1,gun:0.7,jet:0.8,missile:0.85,aa:0.85,art:0.8,build:0.7,siren:0.45,tank:0.6};
const RADIO=['r_hit','r_launch','r_jets','r_intercept','r_down','r_capture','r_retreat','r_build','r_incoming','r_attack'];
const buf={};let loading=false;
function loadAll(){if(loading)return;loading=true;const names=new Set([...Object.values(FILES).flat(),...RADIO]);
  for(const n of names)fetch('sfx/'+n+'.mp3').then(r=>r.ok?r.arrayBuffer():Promise.reject()).then(b=>new Promise((res,rej)=>ctx.decodeAudioData(b,res,rej))).then(d=>{buf[n]=d}).catch(()=>{})}
function play(n,vol=1,rate=1){const b=buf[n];if(!b)return false;const s=ctx.createBufferSource();s.buffer=b;s.playbackRate.value=rate;const g=ctx.createGain();g.gain.value=vol;s.connect(g).connect(master);s.start();return true}
let radioUntil=0;
export function radio(n){if(!ctx||!on)return;const now=ctx.currentTime;if(now<radioUntil||!buf[n])return;play(n,1.15);radioUntil=now+buf[n].duration+0.25}
export function setSound(v){on=v;if(master)master.gain.value=v?0.6:0}
function env(g,t,a,d,v){g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(v,t+a);g.gain.exponentialRampToValueAtTime(0.001,t+a+d)}
export function sfx(type){if(!ctx||!on)return;const t=ctx.currentTime;
  const list=FILES[type];if(list){const n=list[Math.floor(Math.random()*list.length)];if(play(n,VOL[type]??1,0.93+Math.random()*0.14))return}
  if(type==='click'){const o=ctx.createOscillator(),g=ctx.createGain();o.type='triangle';o.frequency.setValueAtTime(900,t);o.frequency.exponentialRampToValueAtTime(500,t+0.06);env(g,t,0.002,0.08,0.25);o.connect(g).connect(master);o.start(t);o.stop(t+0.1)}
  else if(type==='boom'||type==='big'){const s=ctx.createBufferSource();s.buffer=nb;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.setValueAtTime(type==='big'?900:1400,t);f.frequency.exponentialRampToValueAtTime(60,t+1.2);const g=ctx.createGain();env(g,t,0.005,type==='big'?1.8:1.0,type==='big'?1.2:0.8);s.connect(f).connect(g).connect(master);s.start(t,Math.random());s.stop(t+2);
    const o=ctx.createOscillator(),g2=ctx.createGain();o.frequency.setValueAtTime(90,t);o.frequency.exponentialRampToValueAtTime(30,t+0.6);env(g2,t,0.005,0.6,0.7);o.connect(g2).connect(master);o.start(t);o.stop(t+0.7)}
  else if(type==='gun'){for(let k=0;k<6;k++){const tt=t+k*0.09+Math.random()*0.03;const s=ctx.createBufferSource();s.buffer=nb;const f=ctx.createBiquadFilter();f.type='bandpass';f.frequency.value=1800;const g=ctx.createGain();env(g,tt,0.001,0.07,0.45);s.connect(f).connect(g).connect(master);s.start(tt,Math.random());s.stop(tt+0.1)}}
  else if(type==='jet'){const s=ctx.createBufferSource();s.buffer=nb;const f=ctx.createBiquadFilter();f.type='bandpass';f.Q.value=2;f.frequency.setValueAtTime(300,t);f.frequency.exponentialRampToValueAtTime(2500,t+1.4);const g=ctx.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(0.6,t+0.9);g.gain.linearRampToValueAtTime(0,t+1.8);s.connect(f).connect(g).connect(master);s.start(t);s.stop(t+1.9)}
  else if(type==='build'){for(let k=0;k<3;k++){const tt=t+k*0.16;const o=ctx.createOscillator(),g=ctx.createGain();o.type='square';o.frequency.value=180+k*20;env(g,tt,0.001,0.06,0.18);o.connect(g).connect(master);o.start(tt);o.stop(tt+0.08);const s=ctx.createBufferSource();s.buffer=nb;const g2=ctx.createGain();env(g2,tt,0.001,0.05,0.25);s.connect(g2).connect(master);s.start(tt,Math.random());s.stop(tt+0.06)}}
  else if(type==='coin'){[880,1320].forEach((fq,k)=>{const o=ctx.createOscillator(),g=ctx.createGain();o.type='sine';o.frequency.value=fq;env(g,t+k*0.08,0.005,0.2,0.22);o.connect(g).connect(master);o.start(t+k*0.08);o.stop(t+k*0.08+0.25)})}
  else if(type==='alarm'){const o=ctx.createOscillator(),g=ctx.createGain();o.type='sawtooth';o.frequency.setValueAtTime(500,t);o.frequency.linearRampToValueAtTime(800,t+0.4);o.frequency.linearRampToValueAtTime(500,t+0.8);env(g,t,0.02,0.8,0.15);o.connect(g).connect(master);o.start(t);o.stop(t+0.9)}
  else if(type==='march'){for(let k=0;k<4;k++){const tt=t+k*0.25;const s=ctx.createBufferSource();s.buffer=nb;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=300;const g=ctx.createGain();env(g,tt,0.002,0.12,0.6);s.connect(f).connect(g).connect(master);s.start(tt,Math.random());s.stop(tt+0.15)}}
}
function startAmb(){if(amb)return;const s=ctx.createBufferSource();s.buffer=nb;s.loop=true;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=380;const g=ctx.createGain();g.gain.value=0.05;s.connect(f).connect(g).connect(master);s.start();
  // slow pad music
  const pad=ctx.createGain();pad.gain.value=0.035;pad.connect(master);const notes=[110,138.6,164.8,220];notes.forEach((fq,k)=>{const o=ctx.createOscillator();o.type='sine';o.frequency.value=fq;const lfo=ctx.createOscillator();lfo.frequency.value=0.05+k*0.02;const lg=ctx.createGain();lg.gain.value=0.5;const og=ctx.createGain();og.gain.value=0.5;lfo.connect(lg).connect(og.gain);o.connect(og).connect(pad);o.start();lfo.start()});amb={s,g}}
export function ambience(kind){if(!amb)return;amb.g.gain.setTargetAtTime(kind==='province'?0.08:0.05,ctx.currentTime,0.5)}
