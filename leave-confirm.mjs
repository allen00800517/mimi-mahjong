// v1.88 · 「這場還沒打完喔」 (mockup A, agreed 2026-12-22): starting a new match throws the one in progress away, so the
// player is asked first, with where the match stands. It opens inside the title cover (turning with it) or over the
// table. 「繼續這場」 is the main button; tapping beside the card or Escape changes nothing.
import {SELECT_INFO} from './char-select.mjs';
const WIND=['東','南','西','北'];
// What would be lost, or null when there is nothing worth asking about: no match, a finished one, or one just dealt.
export function matchAtRisk(match,character){
 if(match?.status!=='playing')return null;const game=match.game;
 if(!match.history.length&&!game.players.some(p=>p.river.length))return null;
 const me=match.standings().find(p=>p.seat===0),score=game.scores[0];
 return {character,round:WIND[match.progress.roundWind]+'風圈・第 '+match.progress.handInRound+' 莊',score,scoreText:(score>0?'+':'')+score,rank:me.rank};
}
export class LeaveConfirm{
 constructor(){this.el=null;this.onKey=e=>{if(e.key==='Escape'){e.stopPropagation();this.dismiss();}};}
 get open(){return !!this.el;}
 show(host,risk,{table=false,onKeep,onLeave,onDismiss}={}){
  this.close();this.onDismiss=onDismiss;
  const id=SELECT_INFO[risk.character]?risk.character:'mimi',el=document.createElement('div');el.className='leave-confirm'+(table?' table':'');
  el.setAttribute('role','alertdialog');el.setAttribute('aria-modal','true');el.setAttribute('aria-label','這場還沒打完');
  el.innerHTML='<div class="lc-card"><img src="./assets/cast-v23/'+id+'-chibi.webp" alt="" draggable="false"><h2>這場還沒打完喔</h2>'+
   '<p>'+risk.round+'<b>'+risk.scoreText+'　第 '+risk.rank+' 名</b></p><p>開新的一場，這場就不能再繼續了。</p>'+
   '<div class="lc-buttons"><button type="button" class="lc-keep">繼續這場</button><button type="button" class="lc-leave">開新的一場</button></div></div>';
  // Taps stay inside: the title and the table underneath must not react to them.
  el.addEventListener('click',e=>{e.stopPropagation();if(e.target===el)this.dismiss();});
  el.querySelector('.lc-keep').onclick=()=>{this.close();onKeep?.();};el.querySelector('.lc-leave').onclick=()=>{this.close();onLeave?.();};
  host.append(el);this.el=el;addEventListener('keydown',this.onKey,true);el.querySelector('.lc-keep').focus({preventScroll:true});
 }
 dismiss(){const cb=this.onDismiss;this.close();cb?.();}
 close(){this.el?.remove();this.el=null;removeEventListener('keydown',this.onKey,true);}
}
