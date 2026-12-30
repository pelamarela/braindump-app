import { __late } from './late.js'
import { tok, fam, FAMILIES } from '../design/tokens.js'

/* folders.js - folder designs + configurator. Exposes window.FOLDER. No dependencies. */
(function(){
'use strict';

const COLORS=[...FAMILIES.filter(f=>f!=='grey').flatMap(f=>[fam(f,'dark'),fam(f,'base')]),tok('ink'),tok('card')];
const heart=(x,y,s,c)=>`<path transform="translate(${x} ${y}) scale(${s})" d="M0 -1 C-3 -4.2 -6.4 0 0 4.4 C6.4 0 3 -4.2 0 -1Z" fill="${c}"/>`;
function star(cx,cy,r,n,ir){let p=[];for(let i=0;i<n*2;i++){const a=Math.PI*i/n-Math.PI/2,rr=i%2?ir:r;p.push((cx+rr*Math.cos(a)).toFixed(2)+','+(cy+rr*Math.sin(a)).toFixed(2))}return p.join(' ')}
const st=(x,y,r,c,n=5)=>`<polygon points="${star(x,y,r,n,r*(n==5?.45:.6))}" fill="${c}"/>`;
function rnd(seed){let s=seed;return()=>{s=(s*16807)%2147483647;return s/2147483647}}
function speckle(bg,fg){const r=rnd(7);let o=`<rect width="60" height="50" fill="${bg}"/>`;for(let i=0;i<120;i++){const x=r()*60,y=r()*50,rx=.5+r()*1.3,ry=.5+r()*1.5,a=r()*180;o+=`<ellipse cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" transform="rotate(${a.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})" fill="${fg}"/>`}return o}

// [label, usesDesignColour, tile function (bg, fg) -> [w,h,content], noScale]
const PATS=[
 ['Plain',false,(b,f)=>[8,8,`<rect width="8" height="8" fill="${b}"/>`]],
 ['Big dots',true,(b,f)=>[26,26,`<rect width="26" height="26" fill="${b}"/><circle cx="7" cy="7" r="6" fill="${f}"/><circle cx="20" cy="20" r="6" fill="${f}"/>`]],
 ['Small dots',true,(b,f)=>[8,8,`<rect width="8" height="8" fill="${b}"/><circle cx="2" cy="2" r="1.4" fill="${f}"/><circle cx="6" cy="6" r="1.4" fill="${f}"/>`]],
 ['Hearts',true,(b,f)=>[16,14,`<rect width="16" height="14" fill="${b}"/>${heart(4,4,.9,f)}${heart(12,10.5,.9,f)}`]],
 ['Stars',true,(b,f)=>[22,22,`<rect width="22" height="22" fill="${b}"/>${st(5,5,2.8,f)}${st(16,11,2.4,f)}${st(8,17,2,f)}`]],
 ['Stripes',true,(b,f)=>[8,8,`<rect width="8" height="8" fill="${b}"/><rect width="4" height="8" fill="${f}"/>`]],
 ['Bands',true,(b,f)=>[10,10,`<rect width="10" height="10" fill="${b}"/><rect y="5" width="10" height="5" fill="${f}"/>`]],
 ['Checks',true,(b,f)=>[16,16,`<rect width="16" height="16" fill="${b}"/><rect width="8" height="8" fill="${f}"/><rect x="8" y="8" width="8" height="8" fill="${f}"/>`]],
 ['Waves',true,(b,f)=>[20,12,`<rect width="20" height="12" fill="${b}"/><path d="M0 6 Q5 0 10 6 T20 6" fill="none" stroke="${f}" stroke-width="2.2"/>`]],
 ['Zigzag',true,(b,f)=>[16,10,`<rect width="16" height="10" fill="${b}"/><path d="M0 5 L4 1 L8 5 L12 1 L16 5" fill="none" stroke="${f}" stroke-width="1.6"/>`]],
 ['Diamonds',true,(b,f)=>[16,12,`<rect width="16" height="12" fill="${b}"/><polygon points="8,0 14,6 8,12 2,6" fill="${f}"/>`]],
 ['Daisies',true,(b,f)=>{let d=(x,y)=>{let o=`<g transform="translate(${x} ${y})">`;for(let i=0;i<8;i++)o+=`<ellipse cx="0" cy="-3.2" rx="1.5" ry="3" transform="rotate(${i*45})" fill="${f}"/>`;return o+`<circle r="1.6" fill="${b}"/></g>`};return [26,24,`<rect width="26" height="24" fill="${b}"/>${d(7,7)}${d(20,17)}`]}],
 ['Speckle',true,(b,f)=>[60,50,speckle(b,f)]],
 ['Corner stars',true,(b,f)=>[64,52,`<rect width="64" height="52" fill="${b}"/>${st(51,27,7,f)}${st(41,38,4.6,f)}${st(52,42,5.6,f)}`,true]],
];

function confetti(seed,n,w,h){const cols=['#E8452C','#2B4BA8','#F2B632','#2E8C5A','#C9458A','#1b1b1b'];const r=rnd(seed);let o=`<rect width="${w}" height="${h}" fill="#F6EDDC"/>`;for(let i=0;i<n;i++){o+=`<circle cx="${(r()*w).toFixed(1)}" cy="${(r()*h).toFixed(1)}" r="${(1+r()*1.8).toFixed(1)}" fill="${cols[Math.floor(r()*cols.length)]}"/>`}return o}
function checksM(cols,cell,rows,colsN,bg){let o=`<rect width="${cell*colsN}" height="${cell*rows}" fill="${bg}"/>`;for(let y=0;y<rows;y++)for(let x=0;x<colsN;x++){const c=cols[(x*3+y*5+(x*y))%cols.length];if(c)o+=`<rect x="${x*cell}" y="${y*cell}" width="${cell}" height="${cell}" fill="${c}"/>`}return o}
const mush=(x,y,s)=>`<g transform="translate(${x} ${y}) scale(${s})"><rect x="-1.2" y="0" width="2.4" height="5" rx="1.2" fill="#F6BFAF"/><path d="M-6 0 A6 5.4 0 0 1 6 0Z" fill="#E8452C"/><circle cx="-2.4" cy="-2.2" r=".9" fill="#fff"/><circle cx="1.8" cy="-3.2" r=".8" fill="#fff"/><circle cx="3" cy="-.9" r=".7" fill="#fff"/></g>`;
const flower=(x,y,s)=>{let o=`<g transform="translate(${x} ${y}) scale(${s})">`;for(let i=0;i<5;i++)o+=`<ellipse cx="0" cy="-3.1" rx="1.9" ry="2.6" transform="rotate(${i*72})" fill="#F3A5B8"/>`;return o+`<circle r="1.1" fill="#F6EEDB"/></g>`};

// premade: [name, back, front (colour or [w,h,content,transform]), overlay]
const PRE=[
 ['Heart face','#F2A6BE','#F8CAD8',`<path transform="translate(32 33.5) scale(2.7)" d="M0 -1 C-3 -4.2 -6.4 0 0 4.4 C6.4 0 3 -4.2 0 -1Z" fill="#FF1E8E"/><ellipse cx="27.6" cy="32.6" rx="2" ry="1.5" fill="#fff"/><circle cx="27.9" cy="32.8" r=".85" fill="#111"/><ellipse cx="36.6" cy="32.6" rx="2" ry="1.5" fill="#fff"/><circle cx="36.3" cy="32.8" r=".85" fill="#111"/>`],
 ['Plain face','#E4E1DC','#F0EEEA',`<ellipse cx="21" cy="31" rx=".95" ry="1.25" fill="#111"/><ellipse cx="43" cy="31" rx=".95" ry="1.25" fill="#111"/><g fill="#111"><ellipse cx="32" cy="37" rx="2.1" ry=".8" transform="rotate(35 32 37)"/><ellipse cx="32" cy="37" rx="2.1" ry=".8" transform="rotate(-35 32 37)"/></g>`],
 ['Flower checker','#9BB083',[16,16,'<rect width="16" height="16" fill="#F2E8C9"/><rect width="8" height="8" fill="#A3B98C"/><rect x="8" y="8" width="8" height="8" fill="#A3B98C"/>','rotate(8)'],`${flower(14,24,1)}${flower(44,32,1.2)}${flower(24,44,1)}${flower(56,20,.9)}`],
 ['Harlequin','#F0E2C8',[36,24,'<rect width="36" height="24" fill="#F6E9D3"/><polygon points="9,0 15,6 9,12 3,6" fill="#D4565A"/><polygon points="27,0 33,6 27,12 21,6" fill="#EDB837"/><polygon points="0,12 6,18 0,24 -6,18" fill="#F2A39F"/><polygon points="18,12 24,18 18,24 12,18" fill="#A9BE95"/><polygon points="36,12 42,18 36,24 30,18" fill="#3F7BA6"/>']],
 ['Mushrooms','#D9739A',[32,28,`<rect width="32" height="28" fill="#EFA3C6"/>${mush(8,9,1)}${mush(24,21,1)}<circle cx="20" cy="6" r=".7" fill="#fff"/><circle cx="4" cy="22" r=".7" fill="#fff"/><circle cx="29" cy="12" r=".7" fill="#fff"/>`]],
 ['Wavy stars','#D7D44A',[34,30,`<rect width="34" height="30" fill="#fff"/><g fill="none" stroke="#E6DF4F" stroke-width="1.3"><polygon points="${star(17,15,13,5,6)}"/><polygon points="${star(17,15,9,5,4)}"/><polygon points="${star(17,15,5,5,2.4)}"/></g>`]],
 ['Stars on bands','#8E1B1B',[26,36,`<rect width="26" height="6" fill="#A3121A"/><rect y="6" width="26" height="6" fill="#E8892B"/><rect y="12" width="26" height="6" fill="#E24A86"/><rect y="18" width="26" height="6" fill="#C8156A"/><rect y="24" width="26" height="6" fill="#F0A4C8"/><rect y="30" width="26" height="6" fill="#E8892B"/>${st(6,9,3.2,'#F6D54A')}${st(19,21,3.2,'#F6D54A')}${st(8,33,3,'#F6D54A')}${st(21,5,2.6,'#F6D54A')}`]],
 ['Checker multi','#8A8A80',[60,60,checksM(['#9AA03A','','#D79AD2','','','#E8892B','','#6D2B5C','#B3261E','','#9AA03A','','','#D79AD2','','#E8892B'],5,12,12,'#F8E9DA')]],
 ['Star checker','#C8505E',[24,24,`<rect width="24" height="24" fill="#F7B6C6"/><rect width="12" height="12" fill="#E5484D"/><rect x="12" y="12" width="12" height="12" fill="#E5484D"/>${st(6,6,4.6,'#F6D54A')}${st(18,18,4.6,'#F6D54A')}`]],
 ['Sea stripes','#E58BA0',[10,8,`<rect width="10" height="8" fill="#6EC3C7"/><rect y="4" width="10" height="4" fill="#9AA64A"/>`]],
 ['Red stripes','#7A1618',[8,8,`<rect width="8" height="8" fill="#E3A0AD"/><rect width="4" height="8" fill="#9B1B1E"/>`]],
 ['Plaid','#4A2A1C',[22,22,`<rect width="22" height="22" fill="#EBC3C8"/><rect x="3" width="5" height="22" fill="#4C76B2" fill-opacity=".6"/><rect x="13" width="3" height="22" fill="#F4D27A" fill-opacity=".8"/><rect y="4" width="22" height="5" fill="#7C2F4D" fill-opacity=".55"/><rect y="15" width="22" height="3" fill="#F4F0E4" fill-opacity=".85"/>`]],
 ['Tartan','#1E4D37',[24,24,`<rect width="24" height="24" fill="#3E7D5A"/><rect x="4" width="6" height="24" fill="#12362a" fill-opacity=".6"/><rect y="4" width="24" height="6" fill="#12362a" fill-opacity=".6"/><rect x="16" width="2" height="24" fill="#F2D27A"/><rect y="16" width="24" height="2" fill="#F2D27A"/>`]],
 ['Confetti','#B89A6A',[60,40,confetti(11,70,60,40)]],
 ['Night stars','#141C4A',[22,22,`<rect width="22" height="22" fill="#1D2B6B"/>${st(5,5,2.4,'#F6D54A')}${st(16,11,2,'#F6D54A')}${st(8,17,1.6,'#F6D54A')}${st(18,2,1.2,'#fff')}`]],
 ['Gold stars','#F08AA8','#F8BFD0',`${st(51,26,7,'#D9B04A')}${st(41,37,4.6,'#D9B04A')}${st(52,41,5.6,'#D9B04A')}`],
];
 // a brand guidebook starts with this one
PRE.push(['Brand sheet','#6b6b65','#1d1d1b','<rect x="21" y="22" width="13" height="9" fill="#fff"/><rect x="36" y="22" width="7" height="9" fill="#e1afa1"/><rect x="21" y="33" width="7" height="9" fill="#e1afa1"/><rect x="30" y="33" width="13" height="9" fill="#fff"/>']);

const FALLBACK=fam('blue','base');
const DEFAULTS=[
 {p:'Plain',bg:fam('pink','dark'),fg:fam('pink','dark'),sc:100},
 {p:'Plain',bg:fam('pink','base'),fg:fam('pink','base'),sc:100},
 {p:'Plain',bg:fam('green','base'),fg:fam('green','base'),sc:100},
 {p:'Plain',bg:fam('yellow','base'),fg:fam('yellow','base'),sc:100},
 {p:'Plain',bg:fam('blue','base'),fg:fam('blue','base'),sc:100},
 {p:'Hearts',bg:'#EFE2D2',fg:'#8E1B1B',sc:100}
];

let uid=0;
function hex(v,fb){
  if(typeof v!=='string')return fb;
  let s=v.trim();
  if(/^#[0-9a-f]{3}$/i.test(s))s='#'+s.slice(1).split('').map(c=>c+c).join('');
  return /^#[0-9a-f]{6}$/i.test(s)?s:fb;
}
function norm(d){
  d=(d&&typeof d==='object')?d:{};
  const p=typeof d.p==='string'?d.p:'Plain';
  const bg=hex(d.bg,FALLBACK);
  let sc=Number(d.sc);if(!isFinite(sc)||sc<=0)sc=100;
  return {p:p,bg:bg,fg:hex(d.fg,bg),sc:sc};
}
function dk(h,f){
  f=f||.78;h=h.replace('#','');
  const c=[0,2,4].map(i=>Math.round(parseInt(h.substr(i,2),16)*f));
  return '#'+c.map(x=>x.toString(16).padStart(2,'0')).join('');
}
const PATH_B='M4 8a4 4 0 0 1 4-4h14l6 6h28a4 4 0 0 1 4 4v28a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z',
      PATH_F='M4 20a4 4 0 0 1 4-4h48a4 4 0 0 1 4 4v24a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4z';

function svg(design){
  const c=norm(design),id='fcp'+(uid++);
  if(c.p.indexOf('pre:')===0){
    const d=PRE.find(x=>x[0]===c.p.slice(4))||PRE[0],fr=d[2],isP=Array.isArray(fr);
    const pat=isP?`<pattern id="${id}" patternUnits="userSpaceOnUse" width="${fr[0]}" height="${fr[1]}"${fr[3]?` patternTransform="${fr[3]}"`:''}>${fr[2]}</pattern>`:'';
    return `<svg viewBox="0 0 64 52" class="fsvg" aria-hidden="true" focusable="false"><defs>${pat}</defs><path d="${PATH_B}" fill="${d[1]}"/><path d="${PATH_F}" fill="${isP?`url(#${id})`:fr}"/>${d[3]||''}</svg>`;
  }
  const P=PATS.find(p=>p[0]===c.p)||PATS[0],t=P[2](c.bg,c.fg),k=c.sc/100;
  return `<svg viewBox="0 0 64 52" class="fsvg" aria-hidden="true" focusable="false"><defs><pattern id="${id}" patternUnits="userSpaceOnUse" width="${t[0]}" height="${t[1]}" patternTransform="scale(${P[3]?1:k})">${t[2]}</pattern></defs><path d="${PATH_B}" fill="${dk(c.bg)}"/><path d="${PATH_F}" fill="url(#${id})"/></svg>`;
}
function defaultDesign(i){
  i=Math.floor(Number(i));if(!isFinite(i))i=0;
  const n=DEFAULTS.length;
  return Object.assign({},DEFAULTS[((i%n)+n)%n]);
}
function repColor(design){
  const c=norm(design);
  if(c.p.indexOf('pre:')===0){const d=PRE.find(x=>x[0]===c.p.slice(4));return d?d[1]:PRE[0][1]}
  return c.bg;
}
function fgFor(bg){const b=bg.toLowerCase();return b===tok('ink')||b==='#2a2a2a'?fam('pink','base'):tok('ink')}
const isPre=S=>S.p.indexOf('pre:')===0;

window.FOLDER={
  svg:svg,
  defaultDesign:defaultDesign,
  repColor:repColor,
  COLORS:COLORS,PATS:PATS,PRE:PRE,norm:norm,hex:hex,fgFor:fgFor,
  PATTERNS:PATS.map(p=>p[0]),
  PREMADE:PRE.map(d=>d[0])
};
})();

export {  }
