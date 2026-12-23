import {organizeTableMenu} from './table-menu.mjs';
import {rectOf,viewSize,wantsForcedLandscape,applyScreenSize,homeScreenApp} from './viewport.mjs';
import {CharacterActors} from './character-actors.mjs';
import {CHARACTER_MEDIA} from './character-media.mjs';
import {SessionStorage} from './session-storage.mjs';
import {foregroundFor} from './table-layout.mjs';
import {isKan,meldDisplay} from './meld-layout.mjs';
import {responseHandIndices,settlementGroups} from './presentation-model.mjs';
import {createTablePresenter} from './table-presentation.mjs';
import {computerDelay} from './action-sequence.mjs';
import {PlayableTable} from './playable-table.mjs';
import {SettlementClock} from './settlement-clock.mjs';
import {Match} from './match.mjs';
import {restoreCurrent,restoreBackup,createBackup,tableSnapshot,restoreHistory} from './session.mjs';
import {MatchHistory} from './match-history.mjs';
import {offerFile} from './file-export.mjs';
import {drawSeats} from './seating.mjs';
import {Game,trainingGame,chooseAction,STATE_NAMES} from './engine.mjs';
import {tileLabel,sortTiles} from './scoring.mjs';
import {waitPreview} from './wait-preview.mjs';
import {actionBandModel} from './action-band.mjs';
import {MusicPlayer,musicTrackFor,MUSIC_TRACKS} from './music.mjs';
import {tileFace,tileFaceNode,concealedFace,setFlowerSkin} from './tiles.mjs';
import {TableSound} from './sound.mjs';
import {DiceShow,diceBadgeText,DICE_TIMING} from './dice-show.mjs';
import {DealShow,DEAL_START_AFTER_DICE} from './deal-show.mjs';
import {sealChars,winTaiTotal,tallyRows,winGrade,winPortraits,stampWord,winCaption,revealPlan,WIN_TIMING,WIN_COLORS,WIN_ART,WIN_ANIM,YAKU_ART,YAKU_SHOW,YAKU_PAD,yakuWords,yakuUrl,yakuSpan,CUTIN_TIMING,cutinFor,cutinCrop,taiNumeral,bigHand,bigPlan,BIG_ART,BIG_POSE,BIG_CLIP,bigClipRect,bigWordUrl,bigWordHeight,BIG_SEAL,BIG_PRIORITY,SETTLE_ART,settleMood,settleFace,SETTLE_BODY_H,PODIUM} from './win-show.mjs';
import {TsumoShow,CLIP_MAX_MS} from './tsumo-show.mjs';
import {CutinShow,CUTIN_CLIPS} from './cutin-show.mjs';
import {ChromaVideo} from './chroma-video.mjs';
import {CharSelect,rosterFor} from './char-select.mjs';
import {LeaveConfirm,matchAtRisk} from './leave-confirm.mjs';
import {TitleScreen,TITLE_ART,titleLang} from './title-screen.mjs';
import {unseenWaitCounts} from './table-views.mjs';
import {bindHandInput} from './hand-input.mjs';
import {freshSeed,newGameSeed} from './new-game.mjs';
import {MIX_KINDS,loadMixLevels,setMixLevel,mixLevels} from './mixer.mjs';
const $=id=>document.getElementById(id);
// Status messages are written to the menu's #feedback; mirror them on the table so a closed menu never hides them.
const toast={timer:null,pending:null,pendingAt:0,persistText:null};
function showToast(text,{action=null,persist=false}={}){
 const el=$('table-toast');clearTimeout(toast.timer);if(!text){el.hidden=true;toast.persistText=null;return;}
 $('table-toast-text').textContent=text;const b=$('table-toast-action');b.hidden=!action;if(action){b.textContent=action.label;b.onclick=action.run;}
 toast.persistText=persist?text:null;el.hidden=false;if(!persist)toast.timer=setTimeout(()=>{el.hidden=true;},5200);
}
new MutationObserver(()=>{const text=$('feedback').textContent.trim();if(!text||text===toast.persistText)return;if($('settings-dialog').open){toast.pending=text;toast.pendingAt=performance.now();}else showToast(text);}).observe($('feedback'),{childList:true,characterData:true,subtree:true});
$('settings-dialog').addEventListener('close',()=>{const text=toast.pending;toast.pending=null;if(text&&performance.now()-toast.pendingAt<2000)showToast(text);});
$('table-toast').addEventListener('click',e=>{if(!e.target.closest('#table-toast-action'))showToast('');});
// Practice layouts load in memory from the menu; they never overwrite the saved match.
// v1.28 · Title first. The table art (~13 MB) and the opponents' motion sheets (~20 MB) used to start downloading at once
// with the title, so on a phone the title cover, logo, theme and sounds queued behind ~50 MB (blank title, long waits).
// They now wait for the start gate: opened once the title has its cover, logo, theme and table sounds (at most 8 s).
// v1.64 · character-lab preview: index.html?show=<id>[&key=<show>] seats that character, skips the title, saves nothing
// and opens the 角色演出 menu on the real table (the menu has no in-game button any more).
const PREVIEW_ARGS=new URLSearchParams(location.search),PREVIEW=PREVIEW_ARGS.get('show')||null;
let openStartGate;globalThis.mimiStartGate=new Promise(r=>{openStartGate=()=>{if(globalThis.mimiStartGateOpen)return;globalThis.mimiStartGateOpen=true;r();};setTimeout(()=>openStartGate(),8000);});
const tableView=new PlayableTable($('table-canvas'),$('table-motion-canvas'));
tableView.onReady=()=>{globalThis.mimiTableReady=true;render();};tableView.onUnavailable=()=>{clearTimeout(timer);clearEffects();syncCharacters();};$('table-retry').onclick=()=>location.reload();
const CAST={mimi:['蜜蜜','蜜蜜'],gondo:['權藤','權藤龍藏'],ichika:['莓香','春日莓香'],harumi:['珍美','金田珍美'],jinying:['珍英','金田珍英'],genji:['源治','浜田源治']};
// The resident table cast uses the approved full-body chibis. Cinematic callers
// explicitly request 'front', keeping the original-proportion performance assets.
const characterSprite=(seat,variant='chibi')=>'./assets/cast-v23/'+PORTRAITS[seat]+'-'+variant+(variant==='chibi'?'.webp':'.png'); // v1.28 · chibi as WebP (1.1 MB → 0.2 MB)
// v1.71 · the pose shown for your own 吃／碰／槓／聽: the peak frame of that call's Q-version motion (pose-<kind>.webp).
const callPose=(seat,kind)=>{const m=CHARACTER_MEDIA[PORTRAITS[seat]]?.motion;return m&&kind?m.base+'/pose-'+kind+'.webp':null;};
let PORTRAITS=['mimi','gondo','ichika','harumi'],NAMES=[],FULL_NAMES=[],nextCharacters=[];
const POSE_CACHE=[];function preloadCallPoses(){const id=PORTRAITS[0];if(POSE_CACHE.id===id)return;POSE_CACHE.id=id;POSE_CACHE.length=0;for(const k of ['chi','pon','kan','ready']){const u=callPose(0,k);if(u){const i=new Image();i.decoding='async';i.src=u;POSE_CACHE.push(i);}}}
function syncCast(){NAMES=PORTRAITS.map(k=>CAST[k][0]);FULL_NAMES=PORTRAITS.map(k=>CAST[k][1]);nextCharacters=[...PORTRAITS];for(let s=0;s<4;s++)$('character-'+s).value=PORTRAITS[s];;preloadCallPoses();}
const sound=new TableSound({sampleBase:'./assets/sfx-v1/'});const tsumoShow=new TsumoShow({sound});const cutinShow=new CutinShow({sound});
// v0.96 · add ?mem=1 to the address to see how much character art is decoded (for testing on a phone).
if(/[?&]mem=1/.test(location.search)){const box=document.createElement('div');box.id='mem-debug';box.style.cssText='position:fixed;left:4px;top:4px;z-index:99999;background:rgba(0,0,0,.72);color:#9f9;font:11px/1.35 monospace;padding:4px 6px;border-radius:6px;pointer-events:none;white-space:pre';document.body.append(box);let peak=0;setInterval(()=>{try{const a=JSON.parse(document.getElementById('table').dataset.characterAudit||'{}'),m=a.memory||[],total=m.reduce((n,x)=>n+(x.mb||0),0);peak=Math.max(peak,total);box.textContent='角色圖 '+total.toFixed(0)+'MB（最高 '+peak.toFixed(0)+'）\n'+m.map(x=>x.id+' '+(x.mb||0)+'MB 等待'+(x.misses||0)).join('\n');}catch{}},1000);}
const characterActors=new CharacterActors(sound);
let preferences={speed:750,motion:true,sound:true,flowerSkin:'character',confirmButton:false,music:'auto'};
try{Object.assign(preferences,JSON.parse(localStorage.getItem('mimi-tw-preferences-4')||'{}'));}catch{}
// v1.02 · sound became on by default (the title tap starts the theme). Older saves stored sound:false even when the
// player never touched it, so it is switched on once; after that the player's own choice is kept.
if(preferences.soundDefault!=='v102'){preferences.sound=true;preferences.soundDefault='v102';}
if(Array.isArray(preferences.characters)&&preferences.characters.length===4&&new Set(preferences.characters).size===4&&preferences.characters.every(k=>typeof k==='string'&&Object.hasOwn(CAST,k)))PORTRAITS=[...preferences.characters];syncCast();
// Manual computer pause is a temporary debugging control, not a play preference.
// Ignore legacy saved `auto:false` left behind by a presentation failure.
$('auto').checked=true;
$('confirm-button').checked=preferences.confirmButton===true;
$('music-choice').value=['auto','east','south','west','north','off'].includes(preferences.music)?preferences.music:'auto';
$('speed').value=[250,750,1300].includes(Number(preferences.speed))?String(preferences.speed):'750';
$('motion').checked=preferences.motion!==false;
sound.enabled=preferences.sound!==false;
$('flower-skin').value=setFlowerSkin(preferences.flowerSkin);
// v1.81 · three volume sliders (音樂／音效／角色語音), saved with the other preferences. Releasing a slider plays a
// short sample of that channel so the player hears the new level (music is already playing).
{const lv=loadMixLevels(preferences.volumes);for(const k of MIX_KINDS){const input=$('vol-'+k),out=$('vol-'+k+'-out');input.value=lv[k];out.textContent=lv[k];
 input.oninput=()=>{setMixLevel(k,input.value);out.textContent=input.value;};
 input.onchange=()=>{setMixLevel(k,input.value);savePreferences();if(!sound.enabled)return;if(k==='sfx')sound.play('discard');else if(k==='voice')characterActors.line(PORTRAITS[0],'pon');};}}
function renderFlowerPreview(){$('flower-preview').innerHTML=Array.from({length:8},(_,i)=>'<button class="flower-preview-tile" data-flower="'+(i+1)+'f" aria-label="放大'+tileLabel((i+1)+'f')+'">'+tileFace((i+1)+'f')+'</button>').join('');}
renderFlowerPreview();
const reduced=()=>!$('motion').checked||matchMedia('(prefers-reduced-motion: reduce)').matches;
function savePreferences(){preferences={music:$('music-choice').value,confirmButton:$('confirm-button').checked,speed:Number($('speed').value),motion:$('motion').checked,sound:sound.enabled,soundDefault:'v102',flowerSkin:$('flower-skin').value,characters:[...PORTRAITS],volumes:mixLevels()};try{localStorage.setItem('mimi-tw-preferences-4',JSON.stringify(preferences));}catch{}}
// Background music follows the master sound switch, the menu choice and page visibility.
const music=new MusicPlayer({context:()=>sound.context,enabled:()=>sound.enabled&&$('music-choice').value!=='off'&&!document.hidden});globalThis.mimiMusic=music; // read-only handle for QA (which track is actually playing)
// v1.35 · musicOverride: 'hush' from the cut-in on (the table music fades out), 'big3'/'big4' on the big-hand screen and
// through its settlement; a real big hand keeps its theme until the next hand is dealt, a preview until the menu returns.
let musicOverride=null;
// 流局 show state (declared here because syncMusic reads drawShow).
let pendingDrawShow=null,drawShow=null,drawHold=null;
function syncMusic(){try{/* v1.76 · any override (also 'hush') ends once no show is running and a hand is in play — a 流局 left 'hush' on and every later hand was silent */if(musicOverride&&!winPresentation&&!drawShow&&!['ended','review'].includes(game.phase))musicOverride=null;
 if(musicOverride){if(musicOverride==='hush')music.hush();else music.want(musicOverride);$('table').dataset.music=musicOverride+'/'+(music.active?.id||'');return;}
 // v1.67 · lab preview: no table music, only the win shows' own themes
 if(PREVIEW||!$('page-overlay').hidden){music.hush();$('table').dataset.music='preview';return;} // v1.68 · also while the lab (or any page) is open over the table
 music.want(musicTrackFor({phase:game.phase,players:game.players,roundWind:game.roundWind,rounds:match?.rounds??null,seed:match?.seed??0,choice:$('music-choice').value,title:titleScreen.open||charSelect.open}));$('table').dataset.music=(music.wanted||'')+'/'+(music.active?.id||'');}catch(e){if(!(e instanceof ReferenceError))console.error(e);}}
$('music-choice').onchange=()=>{savePreferences();if(sound.enabled&&sound.state!=='running')sound.unlock().then(syncMusic);else syncMusic();};
function syncSound(){const b=$('sound-toggle');b.innerHTML='<img src="./assets/icons/'+(sound.enabled?'volume-2':'volume-x')+'.svg" alt="">';b.setAttribute('aria-label',sound.enabled?'音效開啟，點擊靜音':'音效關閉，點擊開啟');b.title=sound.enabled?'音效開':'音效關';b.setAttribute('aria-pressed',String(sound.enabled));b.dataset.audioState=sound.state;b.dataset.played=String(sound.played);b.dataset.samples=String(sound.samples?.size||0);syncMusic();}
$('sound-toggle').onclick=async()=>{await sound.toggle();if(sound.enabled)await characterActors.prepareVoices();else characterActors.stopVoices();sound.play('select');savePreferences();syncSound();};
const unlockAudio=()=>{if(sound.enabled&&sound.state!=='running')sound.unlock().then(()=>characterActors.prepareVoices()).then(syncSound);};
for(const type of ['pointerdown','pointerup','touchend','click','keydown'])document.addEventListener(type,unlockAudio,{passive:true,capture:true});
const diceShow=new DiceShow($('game-shell')),charSelect=new CharSelect($('game-shell')),leaveConfirm=new LeaveConfirm(),titleScreen=new TitleScreen(document.body,{version:(document.querySelector('#settings-dialog footer')?.textContent.match(/v\d+(?:\.\d+)+/)||[''])[0]});let pendingDice=false,dealTimer=null;
// v0.94 · the deal after the dice: opponents grow through a hand-count mask, your hand flips and sorts in place.
const dealShow=new DealShow({backSrc:()=>concealedFace().match(/src="([^"]+)"/)[1],onSound:k=>sound.play(k),
 onStep:()=>{document.body.classList.toggle('deal-hide-flowers',dealShow.running&&!dealShow.flowersShown());tableView.update(tableGame(),$('flower-skin').value,lastEffect);}});
function tableGame(){if(!dealShow.running)return game;const v=Object.create(game);v.players=game.players.map((p,s)=>({...p,hand:p.hand.slice(0,dealShow.handCount(s)),flowers:dealShow.flowersShown()?p.flowers:[]}));return v;}
let lastEffect=null,presentation=null,selectedIndex=null,stickerTimer=null;
function clearEffects(){tableView.cancelMotion({redraw:false});presentation=null;document.querySelectorAll('.motion-arrival').forEach(e=>e.classList.remove('motion-arrival'));document.querySelectorAll('.hand .tile').forEach(e=>e.getAnimations().forEach(a=>a.cancel()));$('effects').getAnimations({subtree:true}).forEach(a=>a.cancel());$('effects').replaceChildren();document.body.classList.remove('moving-tiles','discard-in-flight');}
const presenter=createTablePresenter({tableView,getGame:()=>game,getSelectedIndex:()=>selectedIndex,getPresentation:()=>presentation,setPresentation:value=>{presentation=value;},clearTimer:()=>clearTimeout(timer),clearEffects,render,reduced,paused:()=>paused(),sound,syncSound,names:()=>NAMES,characterSprite,positionCallout,callPose,animatedResident:s=>characterActors.resident(s)&&!reduced()});
function meldMarkup(m,s,i,compact=true){
 const hidden=m.kind==='concealedKan'&&s!==0,hasSource=Number.isInteger(m.from)&&m.calledTile;
 const label=m.kind==='concealedKan'?'暗槓':hasSource?(m.kind==='sequence'?'吃':'碰／槓')+' '+tileLabel(m.calledTile)+'，來自'+FULL_NAMES[m.from]:'副露（原紀錄未保存來源）';
 const shown=[...m.tiles];
 // Source is retained in the snapshot; all displayed cards stand in their owner's direction.
 const calledIndex=hasSource?(m.kind==='sequence'?shown.indexOf(m.calledTile):1):-1;
 const cards=compact?meldDisplay(m,s):shown.map((face,index)=>({face,index,back:hidden}));
 return '<div class="meld'+(compact&&isKan(m)?' compact-kan':'')+'" data-meld-index="'+i+'"'+(hasSource?' data-from="'+m.from+'"':'')+' title="'+label+'" aria-label="'+label+'">'+cards.map(({face,index,back,raised})=>{
  const cls=(hasSource&&index===calledIndex?'claimed-in-meld ':'')+(raised?'kan-top ':'')+(back?'concealed-card':'');
  return back?'<span class="tile small-tile '+cls+'"'+(s===0?' data-tile="'+face+'"':'')+' aria-label="暗槓牌背">'+(s===0?concealedFace():'')+'</span>':tile(face,cls,s!==0);
 }).join('')+'</div>';
}
const seatNode=s=>document.getElementById(['south','east','north','west'][s]);
function bounds(el){if(!el)return null;const r=rectOf(el);return {x:r.x,y:r.y,width:r.width,height:r.height};}
function captureTable(s,id){return presenter.capture(s,id);}
function presentTable(before,seat,id){return presenter.present(before,seat,id);}

for(const id of ['dealer','wall','deal-info'])$('table').append($(id));
// Response source is presented beside the central action choices.
function ownMeldMarkup(p,s){
 if(s!==0)return p.melds.map((m,i)=>'<div class="table-set" style="--set-units:'+ (m.tiles.length) +'">'+meldMarkup(m,s,i)+'</div>').join('');
 const perRow=5;let html='';for(let i=0;i<p.melds.length;i+=perRow)html+='<div class="meld-row">'+p.melds.slice(i,i+perRow).map((m,j)=>meldMarkup(m,s,i+j).replace('<div class="','<div role="button" tabindex="0" class="')).join('')+'</div>';return html;
}

function inspectMelds(){if(portrait()||winPresentation)return;const d=$('meld-dialog');$('meld-summary').innerHTML=game.players[0].melds.map((m,i)=>'<section><p>'+escape(m.from!==undefined?FULL_NAMES[m.from]+' · '+(m.kind==='sequence'?'吃':m.kind==='triplet'?'碰':'槓'):m.kind==='concealedKan'?'暗槓':'吃碰槓牌組')+'</p>'+meldMarkup(m,0,i,false)+'</section>').join('');clearTimeout(timer);clearEffects();d.showModal();render();}
function fitTableUI(){fitPrototypeUI();tableView.update(tableGame(),$('flower-skin').value,lastEffect);}
const statusCopy=document.querySelector('.controls .control-copy'),statusDetails=document.createElement('details');statusDetails.id='table-status';statusDetails.innerHTML='<summary>本局狀態與聽牌提示</summary>';statusDetails.append(statusCopy);document.querySelector('#settings-dialog .menu-options').after(statusDetails);organizeTableMenu();
$('chow-close').onclick=()=>$('chow-dialog').close();$('meld-close').onclick=()=>$('meld-dialog').close();for(const id of ['chow','meld'])$(id+'-dialog').addEventListener('close',()=>{if(!presentation)render();});
$('self-meld-dock').addEventListener('click',e=>{if(e.target.closest('.meld'))inspectMelds();});$('self-meld-dock').addEventListener('keydown',e=>{if((e.key==='Enter'||e.key===' ')&&e.target.closest('.meld')){e.preventDefault();inspectMelds();}});
$('header-count').append($('round-wind-token'),$('round-label'),$('wall'));
let resultDismissed=false,winPresentation=null,cinemaTimer=null;
// v1.74 · 流局: the silver-grey brush 流局 lands on the dimmed table with a gong, holds, then the settlement opens.
// Only for a draw that happens now (not one restored from a save). The table music fades out with it.
const DRAW_SHOW_MS=2600;
function startDrawShow(){
 pendingDrawShow=null;drawHold=null;if(reduced()||document.hidden){sound.play('liuju');syncSound();return;}
 const el=document.createElement('div');el.id='liuju-show';el.innerHTML='<div class="liuju-dim"></div><img class="liuju-stamp" src="./assets/win-v1/liuju-brush.webp" alt="流局" draggable="false">';$('table').append(el);
 drawShow={revision:game.revision,el};musicOverride='hush';syncMusic();
 setTimeout(()=>{if(drawShow?.el===el){sound.play('liuju');syncSound();}},260);
 drawShow.timer=setTimeout(()=>{if(drawShow?.el!==el)return;el.classList.add('out');setTimeout(()=>{el.remove();if(drawShow?.el===el){drawShow=null;if(musicOverride==='hush')musicOverride=null;render();}},380);},DRAW_SHOW_MS-380);
}
function stopDrawShow(){if(!drawShow)return;clearTimeout(drawShow.timer);drawShow.el.remove();drawShow=null;if(musicOverride==='hush')musicOverride=null;}
function finishWinCinema(){
 if(!winPresentation)return;const preview=winPresentation.preview;if(musicOverride==='hush'||preview)musicOverride=null;clearTimeout(cinemaTimer);clearYakuBeats();tsumoShow.stop();cutinShow.stop();winPresentation=null;stopBigClip();$('win-cinema').hidden=true;$('win-cinema').classList.remove('big');$('win-cinema').getAnimations({subtree:true}).forEach(a=>a.cancel());$('game-shell').inert=portrait();render();
 // v1.14 · a show played from the character menu returns to it, on the same character and button.
 if(preview&&!portrait()){openActorMenu(preview.id,preview.key);return;}
 if(!portrait()&&!document.hidden)document.querySelector('.close-result')?.focus();
}
// v0.97 · tier-1 win moment: table dims, the winning tile lights up, the winner's portrait slides in on a colour band
// and the 胡／自摸 stamp lands. 自摸 is a stronger version (gold, bigger, longer). Tap anywhere to skip.
function startWinCinema(r=game.result,preview=false){
 if(r?.kind!=='win'||reduced()||portrait()||document.hidden)return false;
 winPresentation={revision:game.revision,winner:r.winner,preview};clearTimeout(timer);clearEffects();
 // v1.12 · tier 2+: the cut-in comes first (eyes + line), then the 胡／自摸 stamp and the pattern words; no 自摸 clip.
 // v1.13 · a character with a cut-in clip plays it (band opening to full screen, ending on a white flash); the
 // others keep the still placeholder. Either way the stamp and the pattern words follow.
 const ci=cutinFor(r),cid=PORTRAITS[r.winner],clip=!!ci&&cutinShow.canPlay(cid);
 if(ci&&showCutin(cid,ci.shape,clip)){
  // v1.36 · the hand's theme starts right here with the cut-in. v1.37 · every cut-in has music: tier 2 gets its own.
  {const b=bigHand(r);musicOverride=b?(b.tier>=4?'big4':'big3'):'big2';syncMusic();}
  $('win-cinema').hidden=false;$('game-shell').inert=true;$('result').hidden=true;$('cinema-skip').focus();syncSettlement();
  let went=false;
  const toStamp=white=>{if(went||!winPresentation)return;went=true;cutinShow.stop();clearTimeout(cinemaTimer);sound.play('win',{method:r.method});
   // v1.34 · tier 3/4: the big-hand screen instead of the stamp; it waits for a tap, then the settlement.
   if(bigHand(r)){showBigWin(r,white);return;}
   const still=buildWinStamp(r,false),sp=yakuSpan(yakuWords(r));if(white)still.insertAdjacentHTML('beforeend','<div class="wc-white"></div>');yakuBeats(still,STILL_LAND);
   cinemaTimer=setTimeout(finishWinCinema,sp?STILL_LAND+sp:WIN_TIMING.ron);};
  const placeholder=()=>{showCutin(cid,ci.shape,false);clearTimeout(cinemaTimer);cinemaTimer=setTimeout(()=>toStamp(false),CUTIN_TIMING.ms);};
  if(clip&&cutinShow.start({id:cid,stage:$('win-cinema').querySelector('.wc-stage'),onEnd:()=>toStamp(true),onFail:()=>{if(winPresentation){sound.play('cutin');placeholder();}}}))
   cinemaTimer=setTimeout(()=>toStamp(true),cutinShow.clip(cid).ms+2000);
  else cinemaTimer=setTimeout(()=>toStamp(false),CUTIN_TIMING.ms);
  return true;}
 // v1.00 · 自摸 with a clip: rise, glide left, stamp at the clip's moment, hand off to the settlement portrait.
 const id=PORTRAITS[r.winner],anim=r.method==='tsumo'&&tsumoShow.canPlay(id);
 const stage=buildWinStamp(r,anim),span=yakuSpan(yakuWords(r,{anim}));let stampedAt=null;
 // v1.08 · with pattern words the moment lasts until the last word has landed and been seen (YAKU_SHOW.hold).
 const yakuWait=()=>span&&stampedAt!==null?Math.max(150,stampedAt+span-performance.now()):150;
 $('win-cinema').hidden=false;$('game-shell').inert=true;$('result').hidden=true;
 $('cinema-skip').focus();syncSettlement();
 if(anim&&tsumoShow.start({id,stage,before:stage.querySelector('.wc-stamp'),
  onStamp:()=>{stampedAt=performance.now();stage.classList.add('stamped');sound.play('stamp');yakuBeats(stage,0);},
  onEnd:()=>{clearTimeout(cinemaTimer);cinemaTimer=setTimeout(finishWinCinema,yakuWait());},
  onFail:()=>{if(!winPresentation)return;const still=buildWinStamp(r,false);sound.play('stamp');const sp=yakuSpan(yakuWords(r));yakuBeats(still,STILL_LAND);clearTimeout(cinemaTimer);cinemaTimer=setTimeout(finishWinCinema,sp?STILL_LAND+sp:3000);}})){
  cinemaTimer=setTimeout(finishWinCinema,CLIP_MAX_MS+500+span);return true;}
 const still=anim?buildWinStamp(r,false):stage,sp=yakuSpan(yakuWords(r));yakuBeats(still,STILL_LAND);
 cinemaTimer=setTimeout(finishWinCinema,sp?STILL_LAND+sp:r.method==='tsumo'?WIN_TIMING.tsumo:WIN_TIMING.ron);return true;
}
function playWinSound(r){
 // a cut-in clip carries its own sound; the placeholder cut-in gets the swoosh
 if(cutinFor(r)&&!reduced()){if(!cutinShow.canPlay(PORTRAITS[r.winner]))sound.play('cutin');return;}
 sound.play('win',{method:r.method,anim:r.method==='tsumo'&&!reduced()&&tsumoShow.canPlay(PORTRAITS[r.winner])});
 // v1.48 · an ordinary win off a discard: the winner calls ロン in their own voice (cut-ins and 自摸 clips carry their own)
 if(r.method!=='tsumo'&&r.method!=='flower')characterActors.line(PORTRAITS[r.winner],'ron');
}
// The cut-in stage: dimmed table with speed lines, the shape (band, or the wide band for tier 3+) slides in with the face slowly pushing
// in and a glint in the eye, then slides out. buildWinStamp replaces it when the stamp comes.
function showCutin(id,shape,clip=false){
 const crop=cutinCrop(id,shape);if(!crop&&!clip)return false;
 const c=$('win-cinema');c.querySelector('.wc-stage')?.remove();c.classList.remove('special','tsumo');
 const st=document.createElement('div');st.className='wc-stage wc-ci ci-'+shape;
 if(clip){st.innerHTML='<div class="ci-dim"></div>';c.prepend(st);return true;} // cutinShow.start fills it
 const px=n=>n.toFixed(1)+'px';
 st.innerHTML='<div class="ci-dim"></div><div class="ci-slide"><div class="ci-edge"></div><div class="ci-frame"><div class="ci-face" style="background-image:url('+crop.url+');background-size:'+px(crop.size[0])+' '+px(crop.size[1])+';background-position:'+px(crop.pos[0])+' '+px(crop.pos[1])+';transform-origin:'+px(crop.at[0])+' '+px(crop.at[1])+'"></div></div><div class="ci-glint" style="left:'+px(crop.glint[0])+';top:'+px(crop.glint[1])+'"></div></div>';
 c.prepend(st);return true;
}
// v1.14 · 角色演出 menu (the ☺ button): one place to see every character's win shows — pick a character, then a
// show. Each sample is played by that character's seat, nothing in the game changes, and the menu comes back after.
// New shows (big-hand illustrations, more clips) are added to ACTOR_SHOWS as they are made.
const ACTOR_SHOWS=[
 {group:'胡牌',items:[
  {key:'ron',label:'放槍胡',method:'ron',rows:[['門清',1]]},
  {key:'tsumo',label:'自摸',method:'tsumo',rows:[['門清自摸',3]],art:id=>WIN_ANIM[id]?'動畫':'靜態'}]},
 {group:'牌型（第 2 級）',items:[
  {key:'y1',label:'混一色',method:'tsumo',rows:[['混一色',4]]},
  {key:'y2',label:'碰碰胡＋混一色',method:'ron',rows:[['碰碰胡',4],['混一色',4]]},
  {key:'y3',label:'三個牌型',method:'tsumo',rows:[['槓上開花',1],['碰碰胡',4],['四暗刻',5]]}],art:id=>CUTIN_CLIPS[id]?'cut-in 動畫':'cut-in 暫代'},
 {group:'大牌（第 3、4 級）',items:[
  {key:'t3',label:'清一色＋碰碰胡',method:'tsumo',rows:[['碰碰胡',4],['清一色',8]]},
  {key:'t3b',label:'大三元',method:'ron',rows:[['大三元',8]]},
  {key:'t4',label:'天胡',method:'tsumo',rows:[['天胡',24]]},
  {key:'t4b',label:'雙大牌：大三元＋字一色',method:'ron',rows:[['大三元',8],['字一色',8]]}],art:id=>CUTIN_CLIPS[id]?'cut-in 動畫 · 大圖':'暫代 · 大圖'},
];
let actorSel=null;
function openActorMenu(id=PORTRAITS[0],focusKey=null){
 if(portrait()||winPresentation)return;actorSel=PORTRAITS.includes(id)?id:PORTRAITS[0];
 const seat=PORTRAITS.indexOf(actorSel);
 $('actor-tabs').innerHTML=PORTRAITS.map((pid,s)=>'<button role="tab" data-actor="'+pid+'" aria-selected="'+(pid===actorSel)+'"><img src="'+characterSprite(s,'chibi')+'" alt=""><span>'+escape(FULL_NAMES[s])+(s===0?'<small>你</small>':'')+'</span></button>').join('');
 $('actor-own').hidden=true; // v1.64 · 角色亮相 retired with the in-game ☺ button
 $('actor-shows').innerHTML=ACTOR_SHOWS.map(g=>'<section><h3>'+escape(g.group)+'</h3><div>'+g.items.map(it=>{const tag=(it.art||g.art)?.(actorSel);return '<button data-show="'+it.key+'">'+escape(it.label)+(tag?'<small>'+escape(tag)+'</small>':'')+'</button>';}).join('')+'</div></section>').join('');
 const d=$('sticker-dialog');if(!d.open){clearTimeout(timer);clearEffects();d.showModal();}
 (focusKey&&d.querySelector('[data-show="'+focusKey+'"]')||d.querySelector('[aria-selected="true"]'))?.focus();
}
// v1.69 · the first tap on a fresh page (the lab preview has no title tap) only starts unlocking audio; wait briefly
// for the character lines to decode so the opening ロン／ツモ is not lost.
let actorShowBusy=false;
async function playActorShow(key){
 const it=ACTOR_SHOWS.flatMap(g=>g.items).find(x=>x.key===key);if(!it||winPresentation||actorShowBusy)return;
 const seat=PORTRAITS.indexOf(actorSel);if(seat<0)return;
 if(sound.enabled&&(sound.state!=='running'||!characterActors.voices?.get(actorSel)?.buffers?.size)){actorShowBusy=true;try{await Promise.race([sound.unlock().then(()=>characterActors.prepareVoices()),new Promise(r=>setTimeout(r,1500))]);}catch{}actorShowBusy=false;syncSound();}
 if(winPresentation)return;
 const r={kind:'win',winner:seat,method:it.method,tile:null,payments:[],score:{rows:it.rows.map(([name,tai])=>({name,tai}))}};
 $('sticker-dialog').close();playWinSound(r);
 if(!startWinCinema(r,{id:actorSel,key}))$('feedback').textContent='目前的設定（減少動態效果）不播放演出。';
}
// v1.02 · The brush stamps are fetched once at start-up and kept, so the stamp shows the brush art from its first
// frame; while an image is still loading the typeset fallback stays hidden (it used to flash 胡 before the art).
const STAMP_CACHE=[WIN_ART.stamp,WIN_ART.stampTsumo].map(u=>{const i=new Image();i.decoding='async';i.src=u;return i;});
// v1.06 · pattern words under the stamp (tier 2+). Art is fetched a few seconds after start-up so it is cached by the
// first big hand; a word without art (or whose art fails) is typeset in the same gold.
setTimeout(()=>Object.keys(YAKU_ART).forEach(n=>{const i=new Image();i.decoding='async';i.src=yakuUrl(n);STAMP_CACHE.push(i);}),6000);
// v1.08 · each word lands on its own beat with a stamp thud and a small shake of the stage; the last one hits harder.
// Times come from the word list (ms after the 胡／自摸 stamp lands; the still stamp lands STILL_LAND after it appears).
const STILL_LAND=500;let yakuTimers=[];
function clearYakuBeats(){yakuTimers.forEach(clearTimeout);yakuTimers=[];}
function yakuBeats(stage,offset){
 clearYakuBeats();const words=[...stage.querySelectorAll('.wc-yw')];
 words.forEach(el=>{const at=offset+(+el.dataset.delay)+YAKU_SHOW.land,last=el.classList.contains('last');yakuTimers.push(setTimeout(()=>{if(!stage.isConnected)return;sound.play('yaku');
  // v1.09 · shake only what floats over the table (words, character clip, caption): moving the whole stage let the
  // table's edge show at the screen border.
  const k=last?5:3,frames=[{translate:'0 0'},{translate:k+'px '+(-k)+'px'},{translate:(-k)+'px '+k+'px'},{translate:(k/2)+'px 0'},{translate:'0 0'}];
  stage.querySelectorAll('.wc-yaku,.wc-video,.wc-caption').forEach(t=>t.animate(frames,{duration:last?260:170,easing:'ease-out'}));},at));});
}
function yakuRow(r,anim){
 const words=yakuWords(r,{anim});if(!words.length)return '';
 return '<div class="wc-yaku">'+words.map((w,i)=>'<span class="wc-yw'+(w.url?' art':'')+(w.last?' last':'')+'" data-delay="'+w.delay+'" style="--d:'+w.delay+'ms;--r:'+(i%2?2.5:-4)+'deg;height:'+w.height+'px;font-size:'+Math.round(w.height*.8)+'px">'+(w.url?'<img alt="" draggable="false" src="'+w.url+'" style="height:'+(w.height*(1+2*YAKU_PAD)).toFixed(1)+'px;margin:'+(-w.height*YAKU_PAD).toFixed(1)+'px">':'')+'<b>'+escape(w.name)+'</b></span>').join('')+'</div>';
}
// v1.34 · Big-hand screen (tier 3/4): background per tier, 龍鳳柱, the winner's big-win figure, the leading pattern,
// the other patterns, a 雙大牌 seal, the three losers' meltdown faces, then 「點一下繼續」. Times come from bigPlan.
let bigWinLoaded=false;const bigClipUrls=new Map();let bigClipRun=null;
// v1.38 · living big-win figures: the clip is fetched as a blob after the table is ready, played muted and keyed live
// over the still (which stays underneath until the first frame is drawn); it plays once and keeps its last frame.
function playBigClip(st,id){
 const url=bigClipUrls.get(id),r=bigClipRect(id),img=st.querySelector('.bw-who');if(!url||!r||!img)return;
 const v=document.createElement('video');v.muted=true;v.playsInline=true;v.setAttribute('playsinline','');v.setAttribute('muted','');v.preload='auto';
 v.style.cssText='position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';v.setAttribute('aria-hidden','true');document.body.append(v);v.src=url;
 const cv=document.createElement('canvas');cv.className='bw-who bw-clip';cv.style.cssText='left:'+r.left.toFixed(1)+'px;top:'+r.top.toFixed(1)+'px;width:'+r.width.toFixed(1)+'px;height:'+r.height.toFixed(1)+'px';
 img.after(cv);const chroma=new ChromaVideo(cv,v),run={v,raf:0,done:false,chroma};bigClipRun=run;
 const tick=()=>{if(bigClipRun!==run)return;if(chroma.draw()&&img.style.visibility!=='hidden')img.style.visibility='hidden';if(v.ended){run.done=true;img.style.visibility='';cv.remove();chroma.release();return;} /* v1.48 · back to the still on the last frame (same pose) so anything a clip trimmed at its edge returns */run.raf=requestAnimationFrame(tick);};
 v.play().then(()=>{if(bigClipRun===run)run.raf=requestAnimationFrame(tick);}).catch(()=>{cv.remove();stopBigClip();});
}
function stopBigClip(){const run=bigClipRun;bigClipRun=null;if(!run)return;cancelAnimationFrame(run.raf);run.chroma?.release();const v=run.v;try{v.pause();v.removeAttribute('src');v.load();}catch{}v.remove();}
// v1.51 · load order on a first visit: the table art and the opponents' motion sheets come first (needed at once);
// the win clips (自摸, cut-ins, big-win figures ~16 MB) follow a few seconds later instead of competing with them.
let winClipsAt=0;
function preloadWinClips(){const go=()=>{tsumoShow.preload(PORTRAITS);cutinShow.preload(PORTRAITS);};if(!winClipsAt)winClipsAt=performance.now()+8000;const wait=winClipsAt-performance.now();if(wait>0)setTimeout(go,wait);else go();}
function preloadBigWin(){if(bigWinLoaded)return;bigWinLoaded=true;setTimeout(()=>{music.prefetch('big2');music.prefetch('big3');music.prefetch('big4');for(const [id,c] of Object.entries(BIG_CLIP))fetch(c.video).then(r=>r.ok?r.blob():null).then(b=>{if(b)bigClipUrls.set(id,URL.createObjectURL(b));}).catch(()=>{});},PREVIEW?0:14000);setTimeout(()=>[BIG_ART.bg(3),BIG_ART.bg(4),BIG_SEAL,...Object.keys(BIG_POSE).flatMap(id=>[BIG_ART.portrait(id),BIG_ART.crash(id),SETTLE_ART.happyFace(id)]),...BIG_PRIORITY.map(bigWordUrl).filter(Boolean)].forEach(u=>{const i=new Image();i.decoding='async';i.src=u;STAMP_CACHE.push(i);}),3000);}
function showBigWin(r,white){
 const b=bigHand(r),plan=bigPlan(b),c=$('win-cinema'),id=PORTRAITS[r.winner],p=BIG_POSE[id]||BIG_POSE.mimi,t=b.tier>=4?4:3;
 c.querySelector('.wc-stage')?.remove();c.classList.remove('special','tsumo');c.classList.add('big');
 const st=document.createElement('div');st.className='wc-stage wc-big t'+t;
 const taiTag=n=>n?taiNumeral(n)+'台':'';
 const word=escape(b.main.name),losers=PORTRAITS.filter((x,s)=>s!==r.winner);
 st.innerHTML='<div class="bw-bg" style="background-image:url('+BIG_ART.bg(t)+')"></div>'
  +'<img class="bw-who" alt="" draggable="false" src="'+BIG_ART.portrait(id)+'" style="left:'+p.left+'px;top:'+p.top+'px;height:'+p.h+'px">'
  +'<div class="bw-ttl"><div class="bw-main'+(bigWordUrl(b.main.name)?' art':'')+'" style="--d:'+plan.main+'ms">'+(bigWordUrl(b.main.name)?'<img alt="" draggable="false" src="'+bigWordUrl(b.main.name)+'" style="height:'+bigWordHeight(b.main.name)+'px">':'')+'<i>'+word+'</i><b>'+word+'</b></div>'
  +(b.main.tai?'<div class="bw-tai" style="--d:'+plan.tai+'ms">'+taiTag(b.main.tai)+'</div>':'')
  +b.subs.map((s,i)=>'<div class="bw-sub" style="--d:'+plan.subs[i]+'ms">'+escape(s.name)+(s.tai?'　'+taiTag(s.tai):'')+'</div>').join('')
  +(b.double?'<div class="bw-seal art" style="--d:'+plan.seal+'ms"><img alt="" draggable="false" src="'+BIG_SEAL+'"><span>雙大牌</span></div>':'')+'</div>'
  +'<div class="bw-lose">'+losers.map((x,i)=>'<div style="--d:'+plan.faces[i]+'ms"><img alt="" draggable="false" src="'+BIG_ART.crash(x)+'"></div>').join('')+'</div>'
  +'<div class="bw-tap">點一下繼續</div><div class="bw-pl l"></div><div class="bw-pl r"></div>'+(white?'<div class="wc-white"></div>':'');
 // a word or seal whose art fails to load falls back to the typeset version
 st.querySelectorAll('.bw-main.art img,.bw-seal.art img').forEach(im=>{im.onerror=()=>{im.parentNode.classList.remove('art');im.remove();};});
 c.prepend(st);playBigClip(st,id);
 clearYakuBeats();
 const beat=(at,name,hard)=>yakuTimers.push(setTimeout(()=>{if(!st.isConnected)return;sound.play(name);
  const k=hard?6:3,frames=[{translate:'0 0'},{translate:k+'px '+(-k)+'px'},{translate:(-k)+'px '+k+'px'},{translate:(k/2)+'px 0'},{translate:'0 0'}];
  st.querySelectorAll('.bw-ttl,.bw-who,.bw-lose').forEach(e=>e.animate(frames,{duration:hard?280:170,easing:'ease-out'}));},at));
 beat(plan.main,'pillar',true);plan.subs.forEach(at=>beat(at,'yaku'));if(plan.seal!==null)beat(plan.seal,'yaku');
 winPresentation.big={stage:st,ready:false};
 yakuTimers.push(setTimeout(()=>bigReady(false),plan.ready));
}
function bigReady(skip){
 const b=winPresentation?.big;if(!b||b.ready)return;b.ready=true;
 if(skip){clearYakuBeats();b.stage.classList.add('ff');}
 b.stage.classList.add('ready');
}
function buildWinStamp(r,anim=false){
 const c=$('win-cinema'),id=PORTRAITS[r.winner],tsumo=r.method==='tsumo',word=stampWord(r);
 c.querySelector('.wc-stage')?.remove();c.classList.remove('special');c.classList.toggle('tsumo',tsumo);c.dataset.tier=winGrade(r)?.tier??1;
 const stage=document.createElement('div');stage.className='wc-stage'+(anim?' anim':'');stage.style.setProperty('--wc-color',WIN_COLORS[id]||'#c9963c');
 let glow='';
 if(!tsumo){const payer=r.payments?.find(p=>p.to===r.winner)?.from,el=payer!==undefined?$('river-'+payer)?.lastElementChild:null;
  if(el&&el.style.display!=='none'){const sr=rectOf($('game-shell')),b=rectOf(el),k=sr.width/854||1;glow='<div class="wc-glow" style="left:'+((b.left+b.width/2-sr.left)/k).toFixed(1)+'px;top:'+((b.top+b.height/2-sr.top)/k).toFixed(1)+'px"></div>';}}
 // v0.98 · No portrait here: it only flashed for a moment and the settlement shows the same picture right after.
 stage.innerHTML='<div class="wc-dim"></div>'+glow+(tsumo&&r.tile&&!anim?'<div class="wc-tile">'+tileFace(r.tile)+'</div>':'')+'<div class="wc-stamp"><img alt="" draggable="false"><span>'+word+'</span></div>'+yakuRow(r,anim)+'<div class="wc-caption">'+escape(winCaption(r,NAMES))+'</div>';
 if(stage.querySelector('.wc-yaku'))stage.classList.add('has-yaku');
 stage.querySelectorAll('.wc-yw img').forEach(im=>{im.onerror=()=>{im.parentNode.classList.remove('art');im.remove();};});
 const st=stage.querySelector('.wc-stamp img'),art=word==='胡'?WIN_ART.stamp:word==='自摸'?WIN_ART.stampTsumo:null;if(!art)st.remove();else{const box=stage.querySelector('.wc-stamp');box.classList.toggle('wide',word==='自摸');box.classList.add('loading');const ready=()=>{box.classList.remove('loading');box.classList.add('art');};st.onload=ready;st.onerror=()=>{box.classList.remove('loading');st.remove();};st.src=art;if(st.complete&&st.naturalWidth)ready();}
 c.prepend(stage);return stage;
}
// v1.34 · on the big-hand screen the first tap only skips to its finished state; the next one continues.
$('win-cinema').addEventListener('click',e=>{if(!winPresentation||e.target.id==='cinema-skip')return;const b=winPresentation.big;if(b&&!b.ready){bigReady(true);return;}finishWinCinema();});
$('cinema-skip').onclick=finishWinCinema;
// Phones held upright no longer pause: the page rotates into forced landscape (viewport.mjs), so nothing is 'portrait-blocked'.
const portrait=()=>false;
const overlayOpen=()=>!$('page-overlay').hidden;
const paused=()=>titleScreen.open||charSelect.open||diceShow.running||dealShow.running||leaveConfirm.open||!tableView.ready||portrait()||document.hidden||overlayOpen()||winPresentation!==null||presentation!==null||Array.from(document.querySelectorAll('dialog')).some(d=>d.open)||!!PREVIEW||drawShow!==null;
function syncCharacters(){if(tableView.ready&&!titleScreen.open&&!charSelect.open){preloadWinClips();preloadBigWin();}try{characterActors.sync(game,PORTRAITS,{blocked:titleScreen.open||leaveConfirm.open||!tableView.ready||portrait()||document.hidden||overlayOpen()||winPresentation!==null||Array.from(document.querySelectorAll('dialog')).some(d=>d.open),reduced:reduced()});}catch(error){characterActors.disable();console.warn('角色動畫暫停，保留靜態圖',error);}}



let match=null,game,selected=null,declaring=false,timer=null,archives=[]; try {const savedArchives=JSON.parse(localStorage.getItem('mimi-tw-archives-5')||'[]');archives=Array.isArray(savedArchives)?savedArchives.slice(-20).filter(x=>x?.format==='mimi-tw-prototype-3'):[];}catch{}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function tile(t,cls='',flat=false){return '<span class="tile small-tile '+t[1]+' '+cls+(flat?' flat-card':'')+'" data-tile="'+t+'" title="'+tileLabel(t)+'">'+(flat?'':tileFace(t))+'</span>';}
function archiveCurrent(){archives.push(game.snapshot());archives=archives.slice(-20);try{localStorage.setItem('mimi-tw-archives-5',JSON.stringify(archives));return true;}catch{$('feedback').textContent='無法保存歷史紀錄，請下載牌局紀錄留存。';return false;}}
const sessionStore=new SessionStorage({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)});
const matchHistory=new MatchHistory({getItem:key=>localStorage.getItem(key),setItem:(key,value)=>localStorage.setItem(key,value)});
function saveLocal(){if(PREVIEW)return true;/* v1.87 · finished matches are saved apart, only when they change; if that fails they travel with the table save as before */const apart=matchHistory.write(completedMatches);if(sessionStore.write(sessionSnapshot(apart?[]:completedMatches)))return true;$('feedback').textContent='無法自動保存，請下載牌局紀錄留存。';return false;}
let seating=null,completedMatches=[],suspendedTable=null;
function sessionSnapshot(history=completedMatches){return tableSnapshot(match??game,PORTRAITS,match?seating:null,history,match?null:suspendedTable);}
function adoptSession(restored){match=restored.match;game=restored.game;seating=restored.seating??null;completedMatches=restored.completedMatches??completedMatches;suspendedTable=restored.match?null:restored.suspended??null;if(restored.characters){PORTRAITS=[...restored.characters];syncCast();}}
function restoreSession(data){adoptSession(restoreCurrent(data));}
function newMatch(seed){
 const roster=Array.from({length:4},(_,s)=>$('character-'+s).value),draw=drawSeats(seed,roster);
 const next=new Match({seed,rounds:Number($('rounds').value),starter:draw.starter});
 archiveCompletedMatch();
 match=next;pendingDice=true;suspendedTable=null;game=match.game;seating=draw;PORTRAITS=[...draw.seats];syncCast();$('auto').checked=true;
}
function clearPracticeLink(){
 try{const url=new URL(location.href);if(url.searchParams.has('scene')){for(const key of ['scene','case','auto'])url.searchParams.delete(key);history.replaceState(null,'',url.pathname+url.search+url.hash);}}catch{}
 try{sessionStorage.removeItem('mimi-v35-active-practice');}catch{}
}
function archiveCompletedMatch(){if(match?.status!=='completed')return;const row={current:match.snapshot(),characters:[...PORTRAITS],seating:structuredClone(seating)};if(JSON.stringify(completedMatches.at(-1))===JSON.stringify(row))return;/* already filed (page closed between the two saves) */completedMatches=[...completedMatches,row].slice(-20);}
function settleTable(){clearEffects();lastEffect=null;resultDismissed=false;selected=null;selectedIndex=null;declaring=false;saveLocal();$('settings-dialog').close();render();}
// Practice is separate from the match: a match in progress is suspended intact and can be resumed.
function enterPractice(nextGame){
 archiveCurrent();
 if(match?.status==='playing')suspendedTable=tableSnapshot(match,PORTRAITS,seating,[]);
 else archiveCompletedMatch();
 match=null;seating=null;game=nextGame;clearPracticeLink();settleTable();
}
function resumeMatch(){
 if(!suspendedTable)return;
 try{const r=restoreCurrent({...suspendedTable,completedMatches:[]});if(!r.match)throw Error('暫停的整場紀錄不完整');
  match=r.match;game=r.game;seating=r.seating;PORTRAITS=[...r.characters];syncCast();suspendedTable=null;settleTable();$('feedback').textContent='已返回整場。';
 }catch(e){$('feedback').textContent='無法返回整場：'+e.message;}
}
const savedSession=sessionStore.read();completedMatches=restoreHistory(matchHistory.read());
let firstLaunch=false;
try{if(savedSession!==null){const kept=completedMatches,data=JSON.parse(savedSession);restoreSession(data);if(!completedMatches.length)completedMatches=kept;}else {newMatch(freshSeed());saveLocal();firstLaunch=true;}}catch(e){sessionStore.preserve(savedSession);newMatch(freshSeed());saveLocal();$('feedback').textContent='舊紀錄無法恢復，原始資料已保留。'+(sessionStore.blocked?'目前不會覆寫原存檔，請下載紀錄留存。':'可按「保存原始紀錄」留存。');}
// v1.02 · Every launch opens on the title screen (deferred until the module has finished setting up). A first visit
// goes 開始 → character select → first hand; with a saved match the main button is 繼續牌局, plus 開新的一場.
let titleTapped=false;
if(PREVIEW&&CAST[PREVIEW])setTimeout(()=>openPreview(),0);else setTimeout(()=>openTitle(),0);
function openPreview(){
 PORTRAITS=rosterFor(PREVIEW);syncCast();$('auto').checked=false;pendingDice=false;winClipsAt=performance.now();openStartGate();
 $('sticker-toggle').hidden=false;$('sticker-close').textContent='返回測試台';
 const key=PREVIEW_ARGS.get('key');render();
 const wait=()=>{if(tableView.ready){syncCharacters();openActorMenu(PREVIEW,key);}else setTimeout(wait,200);};wait();
}
// v1.88 · A match in progress (also one set aside for practice) is never dropped without asking. False = nothing to lose.
function riskNow(){
 if(match)return matchAtRisk(match,PORTRAITS[0]);if(!suspendedTable)return null;
 try{const r=restoreCurrent({...suspendedTable,completedMatches:[]});return matchAtRisk(r.match,r.characters?.[0]);}catch{return null;}
}
const keepMatch=()=>{if(!match&&suspendedTable)resumeMatch();else render();};
function askBeforeNew(host,options){const risk=riskNow();if(!risk)return false;clearTimeout(timer);leaveConfirm.show(host,risk,options);return true;}
function openTitle(){
 leaveConfirm.close();
 clearTimeout(timer);clearEffects();
 // Decode the theme while the title waits (silent context), so it starts the instant the player taps.
 if(sound.enabled){sound.prepare();music.load('title');}else music.prefetch('title');
 // A fresh launch (audio still locked) waits for one tap: the theme starts and the logo pops with it.
 // v1.26 · …but not before the theme and the table sounds have loaded (at most 10 s, so a bad connection still gets in).
 // v1.27 · the win clips (自摸 + cut-in, ~11 MB) wait until the title and character select are closed, so they no longer
 // compete with the theme, the table sounds and the table art while the player is still on the title.
 const audioWait=sound.enabled&&!titleTapped?Promise.race([Promise.all([music.load('title'),sound.ready()]),new Promise(r=>setTimeout(r,10000))]):null;
 if(!globalThis.mimiStartGateOpen){const art=[TITLE_ART.bg,TITLE_ART.logo[titleLang()]].map(u=>new Promise(r=>{const i=new Image();i.onload=i.onerror=()=>r();i.src=u;}));
  Promise.all([...art,audioWait]).then(()=>{openStartGate();syncCharacters();});}
 titleScreen.show({canContinue:!firstLaunch,soundOn:sound.enabled,tapFirst:!titleTapped&&sound.state!=='running',wait:audioWait,
  onTap:async()=>{titleTapped=true;if(!sound.enabled)return;await sound.unlock();syncSound();characterActors.prepareVoices?.();const t=MUSIC_TRACKS.title;return (await music.whenPlaying('title',1200))?Math.round((t.downbeat-t.startAt)*1000):0;},
  onStart:()=>openCharSelect({onDone:()=>{newMatch(freshSeed());firstLaunch=false;saveLocal();},onCancel:openTitle}),
  onContinue:()=>render(),
  onNew:()=>openCharSelect({onDone:()=>startNewMatch(freshSeed()),onCancel:openTitle}),
  askNew:(host,leave,keep)=>askBeforeNew(host,{onLeave:leave,onKeep:()=>{keep();keepMatch();}}),
  onSound:async()=>{await $('sound-toggle').onclick();return sound.enabled;}});
 render();
}
$('back-title').onclick=()=>{$('settings-dialog').close();openTitle();};
// v1.02 · screen numbers in the menu footer, to diagnose the black band on home-screen copies from a screenshot.
function screenDiag(){const v=getComputedStyle(document.documentElement),vv=window.visualViewport,r=n=>Math.round(n*10)/10;
 // v1.84 · more numbers for the iPhone home-screen layout problem: real visible height (dvh/svh/lvh), safe areas, iOS version, hand tiles.
 const probe=document.createElement('div');probe.style.cssText='position:fixed;left:0;top:0;width:1px;height:0;visibility:hidden;pointer-events:none;box-sizing:content-box';document.body.append(probe);
 const units=['dvh','svh','lvh','vh'].map(u=>{probe.style.height='100'+u;return u+' '+probe.offsetHeight;});
 probe.style.height='0px';probe.style.padding='env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)';const ps=getComputedStyle(probe),safe=['Top','Right','Bottom','Left'].map(k=>Math.round(parseFloat(ps['padding'+k])||0)).join('/');probe.remove();
 const shell=$('game-shell'),t=document.querySelector('#south .hand .tile'),ts=t?getComputedStyle(t):null,hs=getComputedStyle(document.querySelector('#south .hand')||document.body);
 const ios=(navigator.userAgent.match(/OS (\d+[_\d]*) like Mac/)||[])[1]?.replace(/_/g,'.')||'-';
 return 'iOS '+ios+' · win '+innerWidth+'×'+innerHeight+' · scr '+screen.width+'×'+screen.height+' · vv '+(vv?r(vv.width)+'×'+r(vv.height)+' @'+r(vv.offsetTop):'-')+' · '+units.join(' ')+' · safe '+safe+' · var '+v.getPropertyValue('--screen-w').trim()+'×'+v.getPropertyValue('--screen-h').trim()+' · scale '+r(+getComputedStyle(shell).getPropertyValue('--stage-scale')*1000)/1000+' · app '+(homeScreenApp()?1:0)+(navigator.standalone===true?'s':'')+
  ' · hand '+(t?t.offsetWidth+'×'+t.offsetHeight+' at '+(t.offsetTop+$('south').offsetTop)+' gap '+hs.columnGap+' m '+ts.marginLeft+' w '+ts.width:'-')+' · tr '+(t?ts.transform+' tr2 '+ts.translate+'/'+ts.scale:'-')+' · rect '+(t?(()=>{const b=t.getBoundingClientRect(),q=rectOf(t);return [b.left,b.top,b.width,b.height].map(Math.round).join(',')+' → '+[q.x,q.y,q.width,q.height].map(Math.round).join(',');})():'-')+' · anim '+(t?document.querySelectorAll('#south .hand .tile').length+'t '+[...document.querySelectorAll('#south .hand .tile')].reduce((n,e)=>n+e.getAnimations().length,0)+'a '+(t.getAnimations()[0]?(a=>a.playState+'@'+Math.round(a.currentTime??-1)+'d'+a.effect?.getTiming?.().delay)(t.getAnimations()[0]):''):'-')+' · pres '+(presentation?1:0)+' · scroll '+[scrollX,scrollY,document.scrollingElement?.scrollTop??0,$('game-shell').scrollLeft,$('game-shell').scrollTop,document.querySelector('main')?.scrollTop??0].map(Math.round).join('/')+' · cls '+document.body.className.slice(0,60)+' | '+$('south').className+' · south '+$('south').offsetTop+'/'+$('south').offsetHeight+' · body '+Math.round(document.body.getBoundingClientRect().width)+'×'+Math.round(document.body.getBoundingClientRect().height)+' · fs '+getComputedStyle(document.body).fontSize;}
$('settings-toggle').addEventListener('click',()=>{let d=document.getElementById('screen-diag');if(!d){d=document.createElement('small');d.id='screen-diag';d.style.cssText='display:block;opacity:.75;font-size:10px;margin-top:4px;line-height:1.35;user-select:text;-webkit-user-select:text;word-break:break-all';document.querySelector('#settings-dialog footer')?.append(d);}d.textContent=screenDiag();});
const recovery=sessionStore.recovery();if(recovery!==null){const button=document.createElement('button');button.textContent='下載保留的原始紀錄';button.onclick=()=>saveRecovery();$('feedback').before(button);showToast($('feedback').textContent||'保留了一份無法讀取的原始紀錄。',{action:{label:'保存原始紀錄',run:saveRecovery},persist:true});}
async function saveRecovery(){const status=await offerFile('蜜蜜麻將-原始紀錄.json',recovery);$('feedback').textContent=fileMessage(status,'已存出保留的原始紀錄。');}
function fileMessage(status,ok){return status==='saved'?ok:status==='declined'?'已取消存檔。':'這個頁面目前無法存出檔案，請稍後再試。';}
function recoverPresentation(error){clearTimeout(timer);$('auto').checked=false;clearEffects();if(winPresentation){clearTimeout(cinemaTimer);clearYakuBeats();tsumoShow.stop();cutinShow.stop();winPresentation=null;$('win-cinema').hidden=true;$('game-shell').inert=portrait();}try{render();}catch(renderError){tableView.ready=false;$('table-loading').hidden=false;$('table-loading-text').textContent='畫面需要重新載入，牌局已保存。';$('table-retry').hidden=false;console.error(renderError);}$('feedback').textContent='演出中斷，已保留本次牌局操作；可按「繼續電腦行動」恢復。';console.error(error);}
tableView.onMotionError=recoverPresentation;
function perform(s,id,revision=game.revision){if(paused()||revision!==game.revision)return;try{const before=captureTable(s,id);resultDismissed=false;game.act(s,id,revision);if(game.result?.kind==='draw')drawHold=game.revision;/* v1.75 · hide the settlement from the first render until the 流局 show starts (it used to flash for a moment) */if(/^(discard|declare):/.test(id))lastEffect={seat:s,tile:id.split(':')[1]};selected=null;selectedIndex=null;declaring=false;saveLocal();render();characterActors.events(before,game);if(game.result?.kind==='win'){playWinSound(game.result);syncSound();startWinCinema();syncCharacters();}else{if(game.result?.kind==='draw')pendingDrawShow=game.revision;presentTable(before,s,id);if(pendingDrawShow===game.revision&&presentation===null)render();}}catch(e){characterActors.reset();recoverPresentation(e);}}
// v1.45 · HUD reshuffle (user, 2026-10-21): the top right keeps only the wall count and the three buttons so the
// characters own the rest (v1.46: the wall count went back up there — the felt is for tiles). Each opponent's running
// score rides on their name tag, which sits just over the character's head;
// the bottom bar (which some phones' corners and home bar can cover) carries only secondary info, centred away from
// the rounded corners: own score and rank, then round wind, hand and repeat count.
function seatScore(s){const v=game.scores[s];return '<span class="seat-score'+(v>0?' gain':v<0?' loss':'')+'">'+signed(v)+'</span>';}
function roundText(){return match?(match.status==='completed'?'整場結束':'第 '+match.progress.handInRound+' 莊'):'練習局';}
// v1.74 · 聽 is a small red seal (generated art) beside the name; 天聽／地聽 use the gold version plus a tiny label.
function readySeal(state){const label={S1:'聽',S2:'地聽',S3:'天聽'}[state],gold=state!=='S1';return '<span class="status-badge ready-seal'+(gold?' gold':'')+'" title="'+STATE_NAMES[state]+'"><img src="./assets/ready-v1/ready-seal'+(gold?'-gold':'')+'.webp" alt="'+label+'" draggable="false">'+(gold?'<small>'+label+'</small>':'')+'</span>';}
function selfInfo(){const v=game.scores[0],rank=1+game.scores.filter(x=>x>v).length;
 return '<span class="self-info">'+seatScore(0)+'<span class="self-rank">第 '+rank+' 名</span><i>｜</i><span class="self-round">'+['東','南','西','北'][game.roundWind]+'風圈・'+roundText()+'・連莊 '+game.repeats+'</span></span>';}
function player(s,id){
 const p=game.players[s],acts=game.actions(s),active=(game.phase==='turn'&&game.turn===s)||(game.phase==='response'&&acts.length>0)||(game.phase==='flower'&&game.flowerEvent.winner===s);
 const cue=game.phase==='turn'?'出牌':game.phase==='response'?'可回應':'花胡機會';
 const badges=(p.state==='S0'?'':readySeal(p.state))+(p.passed?'<span class="status-badge passed" title="過水限制生效">過水</span>':'');
 const profile=(s===0?'':'<div class="character-stage" data-character="'+PORTRAITS[s]+'"><img src="'+characterSprite(s)+'" alt="'+FULL_NAMES[s]+'Q版" draggable="false"></div>')+'<div class="profile"><div class="identity">'+(active?'<span class="turn-cue" role="img" aria-label="'+NAMES[s]+'：'+cue+'" title="'+cue+'">▶</span>':'')+'<div class="name">'+(s===0?'<span class="wind">'+['東','南','西','北'][game.wind(s)]+'</span>':'')+NAMES[s]+(game.dealer===s?'<span class="dealer-mark">莊</span>':'')+(s===0?'':seatScore(s))+'</div>'+(badges?'<div class="state">'+badges+'</div>':'')+(s===0?selfInfo():'')+'</div></div>';

 const backs=s===0?'':'<div class="backs" aria-label="'+p.hand.length+' 張暗牌">'+p.hand.map((_,i)=>'<i class="back" style="--back-index:'+i+';--back-depth:'+i+'">'+''+'</i>').join('')+'</div>';
 const flowers='<div class="flowers flower-group" aria-label="花牌">'+p.flowers.map(t=>'<button class="flower-tile tile small-tile" data-flower="'+t+'" aria-label="放大'+tileLabel(t)+'">'+(s===0?tileFace(t,{compact:true}):'')+'</button>').join('')+'</div>';
 const melds='<div class="melds" aria-label="副露">'+ownMeldMarkup(p,s)+'</div>';
 $(id).innerHTML=profile+(s===0?'':'<div class="opponent-tiles">')+backs+'<div class="exposed">'+(s===0?'':flowers)+melds+'</div>'+(s===0?'':'</div>');$(id).style.setProperty('--set-depth',1.375);$(id).style.setProperty('--set-columns',Math.max(1,Math.ceil(p.melds.length/2)));$(id).style.setProperty('--max-set-units',Math.max(3,...p.melds.map(m=>m.tiles.length)));if(s===0){const dock=$('self-flowers');dock.innerHTML=flowers;dock.hidden=!p.flowers.length;dock.style.setProperty('--flower-columns',Math.min(4,p.flowers.length)||1);dock.setAttribute('aria-label',FULL_NAMES[0]+'的花牌，共'+p.flowers.length+'張');}
 $(id).classList.toggle('active',active);$(id).dataset.seat=s;$(id).style.setProperty('--table-units',Math.max(1,p.hand.length*.66+p.flowers.length+p.melds.reduce((n,m)=>n+m.tiles.length,0)));$(id).style.setProperty('--table-gaps',Math.max(0,p.hand.length-1)+Math.max(0,p.flowers.length-1)*2+p.melds.length*10+20);
 const river=$('river-'+s),scrolled=river.scrollTop,oldLength=Number(river.dataset.length||0);
 river.setAttribute('aria-label',FULL_NAMES[s]+'的棄牌');
 river.innerHTML=p.river.map((r,i)=>tile(r.tile,(r.claimed?'claimed ':'')+((lastEffect?.seat===s||game.event?.from===s)&&i===p.river.length-1?'last-discard':''),true)).join('');
 river.dataset.length=p.river.length;if(p.river.length>oldLength)river.scrollTop=river.scrollHeight;else river.scrollTop=scrolled;
 if(s===0){
  const dock=$('self-meld-dock');dock.replaceChildren($('south').querySelector('.exposed'));dock.hidden=!p.melds.length;dock.style.setProperty('--flower-gap',p.flowers.length?($('self-flowers').offsetWidth+8)+'px':'0px');let maxUnits=1,maxGaps=0;const perRow=5;for(let j=0;j<p.melds.length;j+=perRow){const row=p.melds.slice(j,j+perRow);maxUnits=Math.max(maxUnits,row.reduce((n,m)=>n+m.tiles.length,0));maxGaps=Math.max(maxGaps,(row.length-1)*6+row.reduce((n,m)=>n+m.tiles.length-1,0));}dock.style.setProperty('--dock-units',maxUnits);dock.style.setProperty('--dock-gaps',maxGaps);const hand=document.createElement('div');hand.className='hand';hand.setAttribute('aria-label','你的暗手牌');
  const tiles=sortTiles(p.hand),revision=game.revision;
  if(game.phase==='turn'&&game.turn===0&&game.drawn){const i=tiles.indexOf(game.drawn);if(i>=0){tiles.splice(i,1);tiles.push(game.drawn);}}
  tiles.forEach((t,i)=>{
   const b=document.createElement('button'),legal=acts.some(a=>a.id===(declaring?'declare:':'discard:')+t)&&(p.state==='S0'||(i===tiles.length-1&&game.drawn===t));
   b.className='tile '+t[1]+(legal?' playable':'')+(selectedIndex===i?' chosen':'')+(game.phase==='turn'&&game.turn===0&&i===tiles.length-1&&game.drawn?' drawn':'');
   b.append(tileFaceNode(t));b.dataset.tile=t;b.disabled=!legal||presentation!==null;b.setAttribute('aria-label',tileLabel(t)+(legal?'，選擇此牌':''));b.setAttribute('aria-pressed',String(selectedIndex===i));if(declaring&&legal){b.classList.add('declare-eligible');b.setAttribute('aria-label',tileLabel(t)+'，可打出並宣告聽牌');}
   b.dataset.handIndex=i;b.dataset.revision=revision;
 bindHandInput(b,{isCurrent:()=>legal&&!b.disabled&&!paused()&&revision===game.revision,
 select:()=>{
 if(selectedIndex===i){perform(0,(declaring?'declare:':'discard:')+t,revision);return;}
 selected=t;selectedIndex=i;sound.play('select');syncSound();render();},
 commit:()=>{selected=t;selectedIndex=i;perform(0,(declaring?'declare:':'discard:')+t,revision);}
 });
 hand.append(b);
  });const lane=document.createElement('div');lane.className='play-row';hand.style.setProperty('--hand-count',Math.max(1,p.hand.length));lane.style.setProperty('--hand-count',p.hand.length);lane.style.setProperty('--meld-tiles',p.melds.reduce((n,m)=>n+m.tiles.length,0));lane.style.setProperty('--meld-count',p.melds.length);lane.style.setProperty('--called-count',p.melds.filter(m=>m.from!==undefined).length);lane.append(hand);$('south').append(lane);
 }
}
function addButton(label,fn,primary=false,id=''){const b=document.createElement('button');b.textContent=label;b.disabled=presentation!==null;b.onclick=fn;b.dataset.action=id;if(primary)b.className='primary';$('actions').append(b);return b;}

// v0.98 · The settlement waits for the player: it never moves on by itself, only via 「下一手」 (user decision 2026-10-18).
const SETTLEMENT_AUTO_ADVANCE=false;
let settlementHeld=false,settlementIdentity=null;
function resultIdentity(){return game.result?[game.seed,game.revision,match?.handNumber??0,match?.status??'practice'].join(':'):null;}
const settlementClock=new SettlementClock({onUpdate:state=>{
 const b=$('next-hand'),p=$('settlement-pause'),label=$('settlement-countdown');
 if(b&&b.id==='next-hand')b.textContent=match?.status==='playing'&&match.nextProgress().completed?'查看整場結算':'下一手';
 if(label)label.textContent=state.eligible?(state.hold?'已暫停倒數':state.blocked?'暫停中':state.done?'準備下一手':state.seconds+' 秒後繼續'):(match?.status==='completed'?'整場已完成':game.phase==='review'?'等待規則核對':match?.status==='playing'?'':'練習牌例 · 手動繼續');
 if(p){p.hidden=!state.eligible;p.textContent=state.hold?'繼續倒數':'暫停倒數';}
},onFinish:key=>{if(key===resultIdentity())advanceResult(game.revision,match?.handNumber);}});
function syncSettlement(){
 const key=resultIdentity();if(key!==settlementIdentity){settlementIdentity=key;settlementHeld=false;}
 settlementClock.sync(key,{eligible:SETTLEMENT_AUTO_ADVANCE&&game.phase==='ended'&&match?.status==='playing',blocked:paused(),hold:settlementHeld});
}
function advanceResult(revision,handNumber){
 if(paused()||revision!==game.revision||!game.result||match?.status==='completed')return;
 settlementClock.clear();
 if(!match)return;
 try{match.advance(handNumber);game=match.game;sound.play('shuffle');pendingDice=true;
  lastEffect=null;clearEffects();resultDismissed=false;selected=null;selectedIndex=null;declaring=false;saveLocal();render();
 }catch(e){settlementHeld=true;$('feedback').textContent=e.message;const label=$('settlement-countdown');if(label)label.textContent='無法接續：'+e.message;console.error(e);}
}
// v1.40 · the chibi reaction on each hand's score card (see settleFace)
// v1.41 · podium standings. Reveal order 4th → 1st (the winner lands with a thud, rays and confetti); it plays once per
// finished match — render() rebuilds this panel often, later builds show the final state at once.
let finalRevealed=null,finalStart=0;
function finalStandings(st){
 const W=PODIUM.width,H=Math.round(W/PODIUM.ratio),fresh=finalRevealed!==game.revision&&!reduced();if(fresh){finalRevealed=game.revision;finalStart=performance.now();}
 // a rebuild during the reveal keeps every animation where it is (negative delays); later rebuilds show it finished
 const elapsed=fresh?0:performance.now()-finalStart,done=reduced()||elapsed>st.length*520+1400;
 const body=(p,k)=>{const id=PORTRAITS[p.seat],m=settleMood(p.score),src=m==='calm'?characterSprite(p.seat,'chibi'):SETTLE_ART[m](id);return {src,h:Math.round((m==='calm'?214:SETTLE_BODY_H[m][id]??210)*k),m};};
 const at=i=>(st.length-1-i)*520+250,delay=i=>(at(i)-elapsed).toFixed(0)+'ms';
 const plate=p=>'<strong>'+escape(NAMES[p.seat])+'</strong><span class="'+(p.score>0?'gain':p.score<0?'loss':'')+'">'+signed(p.score)+'</span>';
 const cx=Math.round((854-W)/2),top=394-H+PODIUM.sink;
 let html='<img class="fs-title" alt="最終戰果" draggable="false" src="'+PODIUM.title+'"><p class="fs-sub">完成 '+match.rounds+' 圈 · 共 '+match.history.length+' 手</p><button id="final-history">查看逐手紀錄</button>'
  +'<div class="fs-rays" style="--d0:'+delay(0)+';top:'+(top+PODIUM.tiers[0].foot*H-60).toFixed(0)+'px"></div>'
  +'<div class="fs-podium" style="left:'+cx+'px;top:'+top+'px;width:'+W+'px;height:'+H+'px"><img class="fs-podium-art" alt="" draggable="false" src="'+PODIUM.art+'">';
 // v1.78 · user: 2nd must never outshine 1st. Size steps down by rank, and a wide pose (蜜蜜's jump) is fitted into a
 // narrower box (object-fit) so its spread no longer makes it look bigger than a standing winner.
 const RANK_K=[1.06,.86,.8],box=(b,first)=>'height:'+b.h+'px'+(b.m==='calm'||first?'':';width:'+Math.round(b.h*.58)+'px;object-fit:contain;object-position:50% 100%');/* the table chibi (calm, score 0) has wide transparent sides, so only the tightly cropped settle art gets the box */
 st.slice(0,3).forEach((p,i)=>{const t=PODIUM.tiers[i],b=body(p,RANK_K[i]);if(i===0)b.h=Math.min(b.h,224);/* keeps the winner's head clear of the top edge */const [pl,pt,pw,ph]=t.panel,x=(t.x*W).toFixed(0),foot=((1-t.foot)*H).toFixed(0);
  html+='<div class="fs-panel t'+i+'" style="--d:'+delay(i)+';left:'+(pl*W).toFixed(0)+'px;top:'+(pt*H).toFixed(0)+'px;width:'+(pw*W).toFixed(0)+'px;height:'+(ph*H).toFixed(0)+'px">'+p.rank+'</div>'
   +'<img class="fs-fig r'+p.rank+' '+b.m+'" alt="" draggable="false" src="'+b.src+'" style="--d:'+delay(i)+';left:'+x+'px;bottom:'+(+foot+8)+'px;'+box(b,i===0)+'">'
   +'<div class="fs-plate" style="--d:'+delay(i)+';left:'+x+'px;bottom:'+(foot-12)+'px">'+plate(p)+'</div>';});
 html+='</div>';
 const p4=st[3];if(p4){const b=body(p4,.76);html+='<div class="fs-floor" style="--d:'+delay(3)+'"><img class="fs-fig4 '+b.m+'" alt="" draggable="false" src="'+b.src+'" style="'+box(b)+'"><div class="fs-plate"><b>'+p4.rank+'</b>'+plate(p4)+'</div></div>';}
 if(fresh)st.forEach((p,i)=>setTimeout(()=>{if($('result').classList.contains('final-v2'))sound.play(i===0?'podium':'yaku');},at(i)));
 if(done)queueMicrotask(()=>$('result').classList.add('fs-shown'));
 return html;
}
function scoreFace(s,d){const id=PORTRAITS[s],u=settleFace(id,d);return '<i class="sb-face '+settleMood(d)+'"><img alt="" draggable="false" src="'+(u||characterSprite(s,'chibi'))+'"></i>';}
function renderSettlement(){
 const el=$('result');el.replaceChildren();el.classList.remove('final-v2','fs-shown');if(!game.result)return;
 const r=game.result,completed=match?.status==='completed';
 const title=completed?'整場結算':r.kind==='draw'?'本手流局':r.kind==='review'?'本手待核對':FULL_NAMES[r.winner]+' '+(r.method==='flower'?(r.flower.kind==='eight'?'八仙過海':'七搶一'):r.method==='tsumo'?'自摸':r.method==='rob_added_kan'?'搶槓胡':'胡牌');
 el.innerHTML='<div class="settlement-heading"><h2>'+escape(title)+'</h2><button class="close-result">返回牌桌</button></div><div class="settlement-body"></div><div class="settlement-footer"><span id="settlement-countdown" role="status"></span><button id="settlement-pause">暫停倒數</button></div>';
 const body=el.querySelector('.settlement-body');
 // v1.40 · final standings: each player's full-body chibi by rank (happy when up, sad when down); fourth place pops in
 // first and the winner last.
 // v1.41 · on the podium: 1st in the middle, 2nd left, 3rd right, 4th sitting on the floor beside it (see PODIUM).
 if(completed){el.classList.add('final-v2');body.innerHTML=finalStandings(match.standings());}
 else{
  if(r.reason)body.innerHTML+='<p>'+escape(r.reason)+'</p>';
  if(r.hand){const melds=r.winner!==undefined?game.players[r.winner].melds:[],groups=settlementGroups(r,melds);
   const count=groups.reduce((n,g)=>n+g.tiles.length,0);
   if(count)body.innerHTML+='<div class="winning-tiles" aria-label="完整胡牌牌組" style="--tile-count:'+count+';--group-gap-count:'+Math.max(0,groups.length-1)+'">'+groups.map(g=>'<div class="result-group result-'+g.kind+'" aria-label="'+g.label+'"><div class="result-group-tiles">'+g.tiles.map(t=>tile(t)).join('')+'</div><small>'+g.label+'</small></div>').join('')+'</div>';
  }
  const resultFlowers=r.winner!==undefined?game.players[r.winner].flowers:[];
  if(resultFlowers.length)body.innerHTML+='<div class="result-flowers" aria-label="胡牌者花牌"><span>花牌</span>'+resultFlowers.map(t=>'<button class="result-flower" data-flower="'+t+'" aria-label="放大'+tileLabel(t)+'">'+tileFace(t)+'</button>').join('')+'</div>';
  if(r.score&&r.kind!=='review'){
   if(r.kind==='win'){const tally=tallyRows(r,{dealer:game.dealer,repeats:game.repeats,names:NAMES}),lines=Math.ceil(tally.length/2);/* v1.87 · three or more rows use two columns so the four players' scores always stay on screen */body.classList.toggle('tally-tight',tally.length>4);body.classList.toggle('tally-max',tally.length>8);body.innerHTML+='<div class="score-rows rv2-rows'+(tally.length>2?' two':'')+'" style="--lines:'+lines+'">'+tally.map(x=>'<div class="rv2-row'+(x.extra?' rv2-'+x.extra:'')+'"><span>'+escape(x.name)+'</span><i></i><b>'+escape(x.value)+'</b></div>').join('')+'</div><p class="tai-total">合計 '+winTaiTotal(r)+' 台'+(r.flower?' · 花胡另計':'')+'</p>';}
   else body.innerHTML+='<div class="score-rows">'+r.score.rows.map(x=>'<span>'+escape(x.name)+' '+x.tai+' 台</span>').join('')+'</div><p class="tai-total">合計 '+r.score.tai+' 台'+(r.flower?' · 花胡另計':'')+'</p>';
  }
  const delta=[0,0,0,0];for(const x of r.payments??[]){delta[x.from]-=x.amount;delta[x.to]+=x.amount;}
  if(r.kind!=='review')body.innerHTML+='<div class="score-board">'+game.scores.map((score,s)=>'<div>'+scoreFace(s,delta[s])+'<strong>'+NAMES[s]+'</strong><b class="'+(delta[s]>0?'gain':delta[s]<0?'loss':'')+'">'+signed(delta[s])+'</b><small>累計 '+signed(score)+'</small></div>').join('')+'</div>';
  if(r.payments?.length)body.innerHTML+='<details><summary>查看付款與台數細節</summary>'+r.payments.map(x=>'<p>'+NAMES[x.from]+' → '+NAMES[x.to]+'：'+x.amount+' 分（底 100 ＋ '+x.tai+' 台 × 50；莊家／連莊 '+x.dealerTai+' 台'+(x.flowerTai!==undefined?'；本筆花台 '+x.flowerTai+' 台':'')+'）</p>').join('')+'</details>';
 }
 decorateWinSettlement(el,r,completed);
 el.querySelector('.close-result').onclick=()=>{resultDismissed=true;settlementHeld=true;render();};
 $('settlement-pause').onclick=()=>{settlementHeld=!settlementHeld;syncSettlement();};
 for(const event of ['pointerdown','wheel','keydown'])body.addEventListener(event,()=>{settlementHeld=true;syncSettlement();},{passive:true});
 if(!completed&&match){const b=document.createElement('button');b.className='primary';b.id='next-hand';b.onclick=()=>advanceResult(game.revision,match?.handNumber);el.querySelector('.settlement-footer').append(b);}
 else if(!completed){const b=document.createElement('button');b.className='primary';b.id='practice-exit';b.textContent=suspendedTable?'返回整場':'開始新場';b.onclick=()=>{if(suspendedTable)resumeMatch();else{$('seed').value='';$('new').click();}};el.querySelector('.settlement-footer').append(b);}
 else {
  $('final-history').onclick=()=>{$('history-dialog').showModal();render();};
  const b=document.createElement('button');b.className='primary';b.id='next-match';b.textContent='重新抓位・開始新場';b.onclick=()=>{$('seed').value='';$('new').click();};el.querySelector('.settlement-footer').append(b);
 }
}
// v0.97 · win settlement, 雀魂-style: winner portrait on the left, rows tick in one by one, then the total seal.
// The reveal plays once per hand (render() rebuilds this panel often); later rebuilds show the final state.
let settlementRevealed=null;
function decorateWinSettlement(el,r,completed){
 const v2=r.kind==='win'&&!completed&&r.winner!==undefined;el.classList.toggle('result-v2',v2);if(!v2)return;
 const id=PORTRAITS[r.winner];el.style.setProperty('--wc-color',WIN_COLORS[id]||'#c9963c');
 el.insertAdjacentHTML('afterbegin','<div class="rv2-band" aria-hidden="true"></div><img class="rv2-portrait" alt="" draggable="false">');
 const img=el.querySelector('.rv2-portrait'),tries=[...winPortraits(r,id),characterSprite(r.winner)];img.classList.toggle('burst',r.method==='tsumo'||(winGrade(r)?.tier??1)>=2);if(r.method==='tsumo'&&WIN_ANIM[id]){img.style.height=WIN_ANIM[id].handoff.portraitH+'px';img.style.left=(WIN_ANIM[id].handoff.portraitLeft??18)+'px';}img.onerror=()=>{tries.shift();if(tries.length>0)img.src=tries[0];else img.onerror=null;};img.src=tries[0];
 const body=el.querySelector('.settlement-body'),total=winTaiTotal(r);
 body.insertAdjacentHTML('beforeend','<div class="rv2-seal'+(sealChars(total).length>4?' tall':'')+'" aria-hidden="true"><img src="'+WIN_ART.seal+'" alt="" onerror="this.remove()"><span class="seal-text n'+sealChars(total).length+'">'+sealChars(total).map(c=>'<i>'+c+'</i>').join('')+'</span></div>');
 const rows=[...el.querySelectorAll('.rv2-row')],seal=el.querySelector('.rv2-seal');
 if(settlementRevealed===game.revision||reduced())return;
 // Wait a tick: on the winning action render() runs just before the win stamp hides this panel.
 const rev=game.revision;setTimeout(()=>{if(el.hidden||!el.isConnected||settlementRevealed===rev||game.revision!==rev)return;settlementRevealed=rev;revealSettlement(rows,seal);},0);
}
function revealSettlement(rows,seal){
 const plan=revealPlan(rows.map((_,i)=>({i})));
 rows.forEach((row,i)=>row.animate([{opacity:0,transform:'translateX(-10px)'},{opacity:1,transform:'translateX(0)'}],{duration:220,delay:plan.items[i].at,fill:'backwards',easing:'ease-out'}));
 plan.items.forEach(it=>setTimeout(()=>{if(settlementRevealed===game.revision)sound.play('select');},it.at));
 seal?.animate([{opacity:0,transform:'scale(1.8) rotate(14deg)'},{opacity:1,transform:'scale(.94) rotate(8deg)',offset:.75},{opacity:1,transform:'scale(1) rotate(8deg)'}],{duration:320,delay:plan.sealAt,fill:'backwards',easing:'ease-in'});
 setTimeout(()=>{if(settlementRevealed===game.revision)sound.play('place');},plan.sealAt+240);
}
function signed(n){return n>0?'+'+n:String(n);}
function renderResponseContext(acts){
 const el=$('response-context');el.replaceChildren();el.hidden=true;
 const hand=[...document.querySelectorAll('.hand .tile')];
 const eligible=game.phase==='response'?new Set(responseHandIndices(hand.map(e=>e.dataset.tile),acts,game.event)):new Set();
 $('south').classList.toggle('response-choice',eligible.size>0);
 hand.forEach((e,i)=>e.classList.toggle('response-eligible',eligible.has(i)));
 // v0.90: the target tile and 花胡 now show in the action band; this old context box stays empty.
 document.querySelector('.controls').classList.toggle('responding',!el.hidden);
}
function positionCallout(badge,seat){
 badge.dataset.seat=seat;const t=rectOf($('table')),p=rectOf(seatNode(seat).querySelector('.profile'));
 let x=seat===1?650:seat===3?205:seat===0?548:427,y=seat===2?130:seat===0?222:195; // v1.71 · your callout sits beside your pose
 badge.style.left=x+'px';badge.style.top=y+'px';
}

// v0.90 · fixed action band (see action-band.mjs). Slots never move; unusable ones stay dimmed.
let bandChoice=null,bandDismissed=null;
// v1.73 · after 聽 the player may switch on 自動打牌: the drawn tile is discarded for them. It never wins, kans or
// passes a win by itself — whenever there is anything else to decide it waits. Off at the start of every hand.
let autoDiscard=false;
$('auto-discard').onclick=()=>{autoDiscard=!autoDiscard;render();};
function autoDiscardAction(a,p,revision){
 if(!autoDiscard||p.state==='S0'||game.phase!=='turn'||game.turn!==0||declaring)return null;
 const id='discard:'+game.drawn;if(!a.some(x=>x.id===id))return null;
 return a.length===1||bandDismissed===revision?id:null;
}
function renderAutoDiscard(p){
 if(p.state==='S0')autoDiscard=false;
 const b=$('auto-discard'),show=p.state!=='S0'&&!['ended','review'].includes(game.phase);/* v1.77 · stays put for the whole 聽 (no longer gives way to the band or hides during tile moves) */
 b.hidden=!show;b.setAttribute('aria-pressed',String(autoDiscard));b.classList.toggle('on',autoDiscard);b.textContent=autoDiscard?'自動打牌中':'自動打牌';
}
function renderActionBand(a,p,revision){
 const band=$('action-band');
 if(bandChoice&&bandChoice.revision!==revision)bandChoice=null;
 if(bandDismissed!==null&&bandDismissed!==revision)bandDismissed=null;
 const m=actionBandModel({actions:a,phase:game.phase,eventTile:game.event?.tile??null,eventType:game.event?.type??null,declaring,selected,playerState:p.state,choice:bandChoice?.kind??null});
 if(bandDismissed===revision&&m.right?.action==='band-dismiss'&&!declaring)m.visible=false;
 band.hidden=!m.visible;band.dataset.choice=m.choice||'';
 if(!m.visible){bandChoice=null;return;}
 const busy=presentation!==null,run=id=>{
  if(id==='declare-start'){declaring=true;selected=null;selectedIndex=null;render();return;}
  if(id==='declare-cancel'){declaring=false;selected=null;selectedIndex=null;render();return;}
  if(id==='choice-back'){bandChoice=null;render();return;}
  if(id==='band-dismiss'){bandChoice=null;bandDismissed=revision;render();return;}
  bandChoice=null;perform(0,id,revision);
 };
 $('action-band-target').innerHTML=m.target?tile(m.target):'';
 const slots=$('action-band-slots'),choices=$('action-band-choices');
 slots.hidden=!!m.choice;choices.hidden=!m.choice;slots.replaceChildren();choices.replaceChildren();
 if(m.choice){
  for(const c of m.choices){
   const b=document.createElement('button');b.type='button';b.className='band-choice';b.dataset.action=c.id;b.disabled=busy;b.setAttribute('aria-label',c.label);
   b.innerHTML=c.tiles?c.tiles.map(t=>tile(t,t===c.called?'called-preview':'')).join(''):tile(c.tile)+'<small>'+c.kind+'</small>';
   b.onclick=()=>run(c.id);choices.append(b);
  }
 }else for(const s of m.slots){
  const b=document.createElement('button');b.type='button';b.className='band-slot tone-'+s.tone+(s.on?' on':' off')+(s.pressed?' pressed':'');
  b.dataset.slot=s.key;b.dataset.action=s.action||(s.choices?s.key+'-choose':'');b.disabled=busy||!s.on;
  b.innerHTML=s.text+(s.sub?'<sub>'+s.sub+'</sub>':s.tag?'<sub class="tag">'+s.tag+'</sub>':'');
  b.setAttribute('aria-label',s.on?(s.choices?s.text+'，選擇牌組':s.text+(s.sub?' '+s.sub:'')):s.text+'（不能使用）');
  if(s.on)b.onclick=()=>{if(s.action)run(s.action);else if(s.choices){bandChoice={kind:s.key,revision};render();}};
  slots.append(b);
 }
 const r=$('action-band-right');r.hidden=!m.right;
 if(m.right){r.textContent=m.right.text;r.dataset.action=m.right.action;r.disabled=busy;r.onclick=()=>run(m.right.action);}
}
function render(){
 const active=document.activeElement,handFocus=active?.matches('#south .hand .tile[data-hand-index]')?{index:active.dataset.handIndex,tile:active.dataset.tile,revision:active.dataset.revision}:null;
 clearTimeout(timer);
 document.body.classList.toggle('no-motion',reduced());syncSound();
 for(const [s,id] of [[0,'south'],[1,'east'],[2,'north'],[3,'west']])player(s,id);
 $('table-scores').innerHTML='<thead><tr><th scope="col">人物</th><th scope="col">門風</th><th scope="col">累計</th><th scope="col">狀態</th></tr></thead><tbody>'+game.players.map((p,s)=>'<tr><th scope="row">'+FULL_NAMES[s]+'</th><td>'+['東','南','西','北'][game.wind(s)]+'</td><td class="tally">'+(game.scores[s]>0?'+':'')+game.scores[s]+' 分</td><td class="status">'+[game.dealer===s?'莊':'',p.state==='S0'?'':STATE_NAMES[p.state],p.passed?'過水':''].filter(Boolean).join('・')+'</td></tr>').join('')+'</tbody>';
 $('table').dataset.phase=game.phase;
 $('wall').innerHTML='<small>可摸</small><b>'+game.live+'</b>';$('wall').setAttribute('aria-label','可摸 '+game.live+' 張');$('dealer').textContent=NAMES[game.dealer]+'莊 · 連 '+game.repeats;
 $('current-seed').textContent=match?String(match.seed):'練習牌例';
 $('round-label').textContent=match?(match.status==='completed'?'整場結束':'第 '+match.progress.handInRound+' 莊'+(game.repeats?' · 連 '+game.repeats:'')):'練習局';$('round-label').title=match?match.label:'固定配牌練習，不計入整場';
 $('deal-info').textContent=game.deal?'骰子 '+game.deal.dice.join('＋')+'＝'+game.deal.total+' · '+NAMES[game.deal.doorSeat]+'東位':'固定配牌練習';
 renderMatchSummary();
 const a=game.actions(0),p=game.players[0],revision=game.revision;
 for(const el of document.querySelectorAll('[data-wind-seat]')){const s=Number(el.dataset.windSeat);el.textContent=['東','南','西','北'][game.wind(s)];el.classList.toggle('active-wind',game.phase==='turn'&&game.turn===s);}
 $('last-play').hidden=!game.event?.tile||game.phase!=='response';if(!$('last-play').hidden)$('last-play').innerHTML=NAMES[game.event.from]+' '+(game.event.type==='addedKan'?'加槓':'打出')+tile(game.event.tile);
 $('turn-label').textContent=game.phase==='turn'?NAMES[game.turn]+'的回合':game.phase==='flower'?NAMES[game.flowerEvent.winner]+'的花胡機會':game.phase==='response'?NAMES[game.event.from]+(game.event.type==='addedKan'?'加槓 ':'打出 ')+tileLabel(game.event.tile)+'，等待回應':game.phase==='review'?'此手待核對':'本手結束';
 $('prompt').textContent=game.phase==='turn'&&game.turn===0?(a.some(x=>x.id==='win')?'可以自摸':declaring?'選金框牌，再點同張或向上滑宣告聽牌':'點牌選擇，再點同張或上滑出牌'):game.phase==='flower'?(a.length?'選擇是否接受花胡':'等待花胡回應'):game.phase==='response'&&a.length?'輪到你回應':game.phase==='ended'?(match?.status==='completed'?'整場已結束，可查看名次與逐手紀錄':'查看結算後繼續場次'):game.phase==='review'?'規則待核對，分數尚未收付':'等待電腦行動…';
 $('waits').textContent='';
 const hint=waitPreview(game,selected);
 if(hint.current.length)$('waits').textContent='目前聽：'+hint.current.map(tileLabel).join('、');
 if(hint.afterDiscard){
  const w=hint.preview;
  $('waits').textContent=w.length?'打出後聽：'+w.map(tileLabel).join('、'):'打出後尚未聽牌';
 }
 $('actions').replaceChildren();document.querySelector('.controls').classList.toggle('declaring',declaring);const readyTurn=!declaring&&p.state!=='S0'&&game.phase==='turn'&&game.turn===0;document.querySelector('.controls').classList.toggle('ready-locked',readyTurn);$('play-hint').hidden=!(declaring||readyTurn);$('play-hint').textContent=declaring?(selected?'打出選牌，宣告聽牌':'選擇要打出的牌'):readyTurn?'已聽牌，只能打新摸牌':'';
 // v0.90: 吃碰槓聽胡過 live in the fixed action band; #actions keeps only the optional discard-confirm button.
 renderActionBand(a,p,revision);renderAutoDiscard(p);
 if(a.some(x=>x.id.startsWith('discard:'))&&!declaring&&selected&&$('confirm-button').checked)addButton('出牌 · '+tileLabel(selected),()=>perform(0,'discard:'+selected,revision),true,'discard');
 $('notice').textContent=declaring?(a.find(x=>x.id.startsWith('declare:'))?.state==='S1'?'普通宣告：固定手牌，胡牌加 1 台；可以過水。':'天聽／地聽：固定手牌、有胡必胡、禁止槓；提交後不能撤回。'):p.state!=='S0'?'已宣告，不能任意換打原手牌。'+(['S2','S3'].includes(p.state)?'有胡必胡。':'普通宣告仍可過水。'):'再點同張或上滑即可出牌；也可按確認按鈕。';
 if(game.phase==='ended')$('notice').textContent=match?.status==='completed'?'整場分數已結算，可下載紀錄或開始新場。':'本手分數已結算；繼續場次不會再次收付。';
 if(game.phase==='flower')$('notice').textContent='接受花胡會依法補足手牌並結算；放棄不移轉他人的花，也不重開同一次機會。';
 const forced=a.length===1&&['win','flowerWin'].includes(a[0].id)&&['S2','S3'].includes(p.state);
 if(forced)$('notice').textContent='天聽／地聽有胡必胡（包含合法花胡），系統將自動接受。';
 $('result').hidden=!game.result||resultDismissed||winPresentation!==null||drawShow!==null||drawHold===game.revision;
 if(pendingDrawShow!==null&&(pendingDrawShow!==game.revision||game.result?.kind!=='draw'))pendingDrawShow=null;
 if(pendingDrawShow===game.revision&&presentation===null&&!drawShow){startDrawShow();$('result').hidden=drawShow!==null;}
 $('result-toggle').hidden=!game.result;
 // After 返回牌桌 the hand is still over: keep a visible way back to the settlement / next hand on the table itself.
 $('result-reopen').hidden=!game.result||!resultDismissed||winPresentation!==null;$('result-reopen').textContent=match?.status==='playing'?'本手結算・下一手 ▸':'查看本手結算 ▸';
 $('history-toggle').disabled=!match;$('resume-match').hidden=!suspendedTable;
 renderSettlement();
 $('log').innerHTML=game.log.slice(-100).map(t=>'<li>'+escape(t.replace(/你|下家|對家|上家/g,n=>({你:NAMES[0],下家:NAMES[1],對家:NAMES[2],上家:NAMES[3]})[n]))+'</li>').join('');$('log').scrollTop=$('log').scrollHeight;$('log-count').textContent=game.log.length+' 步';
 $('step').disabled=findComputer()===null;
 $('computer-resume').hidden=$('auto').checked||['ended','review'].includes(game.phase);
 if(!$('auto').checked&&findComputer()!==null&&!a.length)$('prompt').textContent='電腦已暫停，按「繼續電腦行動」恢復';
 renderResponseContext(a);
 renderPrototypeState();
 if(game.phase==='response'&&game.event.type==='discard')document.getElementById('river-'+game.event.from).lastElementChild?.classList.add('latest-discard');
 fitTableUI();syncCharacters();syncSettlement();
 if(handFocus&&handFocus.revision===String(game.revision)&&!paused()){
  const replacement=$('south').querySelector('.hand .tile[data-hand-index="'+handFocus.index+'"]');
  if(replacement&&!replacement.disabled&&replacement.dataset.tile===handFocus.tile)replacement.focus({preventScroll:true});
 }
 dealShow.apply();
 if(paused())return;
 if(pendingDice&&game.deal&&game.phase==='turn'&&!game.result){startDice();return;}
 pendingDice=false;
 const autoId=autoDiscardAction(a,p,revision);
 if(forced)timer=setTimeout(()=>perform(0,a[0].id,revision),reduced()?250:600);
 else if(autoId)timer=setTimeout(()=>perform(0,autoId,revision),reduced()?300:900);
 else if($('auto').checked){const seat=findComputer();if(seat!==null){const id=chooseAction(game.publicView(seat),PORTRAITS[seat]);timer=setTimeout(()=>perform(seat,id,revision),computerDelay({id,speed:Number($('speed').value)}));}}
}
function renderMatchSummary(){
 const el=$('match-summary');el.hidden=!match;if(!match)return;
 const done=match.status==='completed';
 el.innerHTML='<h2>'+(done?'整場總結算':'整場進度')+'</h2><p>'+match.rounds+' 圈 · 已歸檔 '+match.history.length+' 手'+(done?' · 同分並列名次':' · 分數包含本手已成立收付')+'</p>';
 el.innerHTML+='<div class="standings">'+match.standings().map(p=>'<div><strong>'+p.rank+' 名 · '+NAMES[p.seat]+'</strong><span>'+(p.score>=0?'+':'')+p.score+' 分</span></div>').join('')+'</div>';
 if(seating)el.innerHTML+='<details><summary>開場抓位紀錄</summary><p>'+seating.roster.map((id,i)=>CAST[id][0]+' 抽到'+['東','南','西','北'][seating.winds[i]]).join('／')+'</p><p>定莊骰：'+seating.dice.join('・')+'；首莊：'+NAMES[seating.starter]+'。畫面始終以自家為下方；每手門風另依開門骰決定。</p></details>';
 if(completedMatches.length)el.innerHTML+='<details><summary>已完成場次（'+completedMatches.length+' 場）</summary>'+completedMatches.map(row=>'<p>'+row.current.rounds+' 圈／'+row.current.history.length+' 手：'+row.characters.map((id,s)=>CAST[id][0]+' '+signed(row.current.game.scores[s])).join('、')+'</p>').join('')+'</details>';
 if(match.history.length)el.innerHTML+='<details><summary>逐手紀錄（'+match.history.length+' 手）</summary><div class="history-scroll"><table><thead><tr><th>手</th><th>圈／莊</th><th>結果</th><th>四家累計</th></tr></thead><tbody>'+match.history.map(r=>'<tr><td>'+r.number+'</td><td>'+['東','南','西','北'][r.roundWind]+' '+r.handInRound+' 莊<br>連 '+r.repeats+'</td><td>'+escape(r.kind==='draw'?'流局':NAMES[r.winner]+(r.method==='flower'?'花胡':r.method==='tsumo'?'自摸':r.method==='rob_added_kan'?'搶槓胡':'胡牌'))+'</td><td>'+r.scores.join('／')+'</td></tr>').join('')+'</tbody></table></div></details>';
}
// v0.93 · every new hand opens with the engine's own wall-break dice; the computer waits until they settle.
function startDice(){
 pendingDice=false;clearTimeout(timer);clearTimeout(dealTimer);preloadWinClips();
 const still=reduced();
 if(!still)dealShow.prepare(game,game.dealer);else dealShow.finish({silent:true});
 diceShow.start({dice:game.deal.dice,text:diceBadgeText(game.deal,NAMES),from:game.dealer,reduced:still,
  onStart:()=>{sound.fade('shuffle',.35);sound.play('dice');},onDone:()=>{if(!dealShow.running)render();}});
 // The deal starts as soon as the dice land, overlapping the total, so the opening stays around three seconds.
 if(!still)dealTimer=setTimeout(()=>dealShow.begin({onDone:()=>{if(!diceShow.running)render();}}),DICE_TIMING.delay+DICE_TIMING.roll+DEAL_START_AFTER_DICE);
 dealShow.apply();
}
function findComputer(){for(let s=1;s<4;s++)if(game.actions(s).length)return s;return null;}
function step(){if(paused())return;const s=findComputer();if(s!==null)perform(s,chooseAction(game.publicView(s),PORTRAITS[s]));}
$('computer-resume').onclick=()=>{$('auto').checked=true;$('feedback').textContent='';savePreferences();clearEffects();render();};
$('step').onclick=()=>{if(!portrait()){const s=findComputer();if(s!==null){$('settings-dialog').close();perform(s,chooseAction(game.publicView(s),PORTRAITS[s]));}}};$('flower-skin').onchange=()=>{setFlowerSkin($('flower-skin').value);savePreferences();renderFlowerPreview();clearEffects();render();};for(const id of ['auto','speed','motion','confirm-button'])$(id).onchange=()=>{savePreferences();clearEffects();render();};
// v1.01 · the character select opens over the table first; the old cast picker in this menu is hidden.
function openCharSelect({cancellable=true,onDone,onCancel}={}){
 clearTimeout(timer);clearEffects();
 charSelect.show({choice:PORTRAITS[0],opponents:PORTRAITS.slice(1),cancellable,onConfirm:picked=>{const roster=rosterFor(picked[0],picked.slice(1));for(let s=0;s<4;s++)$('character-'+s).value=roster[s];onDone?.(roster[0]);render();},onCancel:()=>{onCancel?.();render();}});
 render();
}
$('new').onclick=()=>{let n;try{n=newGameSeed($('seed').value,match?.seed??game.seed);}catch(e){$('feedback').textContent=e.message;return;}$('settings-dialog').close();const pick=()=>openCharSelect({onDone:()=>startNewMatch(n)});if(!askBeforeNew($('game-shell'),{table:true,onLeave:pick,onKeep:keepMatch,onDismiss:()=>render()}))pick();};
function startNewMatch(n){archiveCurrent();clearEffects();lastEffect=null;resultDismissed=false;newMatch(n);sound.play('shuffle');clearPracticeLink();$('seed').value='';selected=null;selectedIndex=null;declaring=false;saveLocal();render();}
document.querySelectorAll('[data-demo]').forEach(b=>b.onclick=()=>enterPractice(trainingGame(b.dataset.demo)));
document.querySelectorAll('[data-scene]').forEach(b=>b.onclick=async()=>{const scene=b.dataset.scene;if(!['normal','chi','ready'].includes(scene))return;b.disabled=true;try{const r=await fetch('./fixtures/'+scene+'.json');if(!r.ok)throw Error('練習牌例暫時無法載入');enterPractice(Game.restore(await r.json()));}catch(e){$('feedback').textContent='保留目前進度：'+e.message;}finally{b.disabled=false;}});
$('resume-match').onclick=resumeMatch;
$('save').onclick=async()=>{const text=JSON.stringify(createBackup(sessionSnapshot(),archives),null,2),status=await offerFile('蜜蜜麻將-牌局'+game.seed+'-步驟'+game.revision+'.json',text);$('feedback').textContent=fileMessage(status,'已存出目前場次與測試紀錄（含暗牌），可讀取續玩。');};
$('load').onchange=async e=>{const input=e.target;try{const f=input.files[0];if(!f)return;if(f.size>10e6)throw Error('紀錄檔過大');const restored=restoreBackup(JSON.parse(await f.text()));let archivesSaved=true;
 if(restored.archives===null)archivesSaved=archiveCurrent();else{archives=restored.archives;try{localStorage.setItem('mimi-tw-archives-5',JSON.stringify(archives));}catch{archivesSaved=false;}}
 adoptSession(restored);clearPracticeLink();lastEffect=null;clearEffects();resultDismissed=false;selected=null;selectedIndex=null;declaring=false;const saved=saveLocal();render();$('feedback').textContent='已恢復牌局'+(restored.archives===null?'':'與 '+archives.length+' 手歷史紀錄')+(saved&&archivesSaved?'':'；無法自動保存，請保留下載的紀錄檔。');}catch(e){$('feedback').textContent='讀取失敗：'+e.message;}finally{input.value='';}};
function orientationChanged(){applyScreenSize();lastPortrait=wantsForcedLandscape();document.documentElement.classList.toggle('force-landscape',lastPortrait);fitPrototypeUI();if(winPresentation)finishWinCinema();clearTimeout(timer);clearEffects();const blocked=portrait();$('rotate-prompt').hidden=!blocked;$('game-shell').inert=blocked;$('settings-dialog').inert=blocked;$('history-dialog').inert=blocked;$('river-dialog').inert=blocked;$('flower-dialog').inert=blocked;$('chow-dialog').inert=blocked;$('meld-dialog').inert=blocked;$('sticker-dialog').inert=blocked;if(blocked||document.hidden){clearTimeout(stickerTimer);$('character-sticker').hidden=true;$('character-sticker').replaceChildren();}document.body.classList.toggle('portrait',blocked);titleScreen.layout();if(blocked||document.hidden)sound.suspend();else sound.resume();render();}
for(const name of ['settings','history','river']){
 $(name+'-toggle').onclick=()=>{clearTimeout(timer);clearEffects();if(name==='river')$('river-detail').innerHTML=game.players.map((p,s)=>'<section class="all-river"><h3>'+FULL_NAMES[s]+' · '+p.river.length+' 張</h3><div>'+p.river.map(r=>tile(r.tile,r.claimed?'claimed':'')).join('')+'</div></section>').join('');if(name!=='settings')$('settings-dialog').close();$(name+'-dialog').showModal();render();};
 $(name+'-close').onclick=()=>$(name+'-dialog').close();
 $(name+'-dialog').addEventListener('close',()=>{if(!presentation&&!winPresentation)render();});
}
$('result-toggle').onclick=()=>{$('settings-dialog').close();resultDismissed=false;render();};
$('result-reopen').onclick=()=>{resultDismissed=false;render();document.querySelector('#next-hand,.close-result')?.focus();};
let lastPortrait=null;
function viewportChanged(force){const changed=applyScreenSize();if(wantsForcedLandscape()!==lastPortrait)orientationChanged();else if(changed||force===true)fitTableUI();titleScreen.layout();}
window.addEventListener('resize',()=>viewportChanged(true));window.visualViewport?.addEventListener('resize',viewportChanged);window.addEventListener('pageshow',viewportChanged);window.addEventListener('focus',viewportChanged);
// iOS can settle the real size without any event (home-screen launch, returning from another app): check once a second.
setInterval(()=>{if(!document.hidden)viewportChanged();},1000);
document.addEventListener('visibilitychange',orientationChanged);
matchMedia('(prefers-reduced-motion: reduce)').addEventListener('change',()=>{if(winPresentation&&reduced())finishWinCinema();clearEffects();render();});
orientationChanged();

for(let s=0;s<4;s++)$('character-'+s).onchange=()=>{const next=$('character-'+s).value,other=nextCharacters.indexOf(next);if(other<0)return;[nextCharacters[s],nextCharacters[other]]=[nextCharacters[other],nextCharacters[s]];for(let i=0;i<4;i++)$('character-'+i).value=nextCharacters[i];$('feedback').textContent='角色設定將在開始新場時生效；本場角色與分數保持配對。';};

// Full-bleed stage: on an iPhone home-screen app the 854×394 stage matches the landscape screen, so it fills edge to edge.
function fitPrototypeUI(){
 const shell=$('game-shell'),f=foregroundFor(game);
 const view=viewSize(),stageScale=Math.min(view.width/854,view.height/394);shell.style.setProperty('--stage-scale',stageScale);document.documentElement.style.setProperty('--stage-scale',stageScale);
 shell.style.setProperty('--base-hand-w',f.unit+'px');shell.style.setProperty('--base-hand-h',f.unit*1.375+'px');
 shell.style.setProperty('--meld-tile-w',f.meldUnit+'px');shell.style.setProperty('--own-meld-span',f.meldSpan+'px');
 shell.style.setProperty('--foreground-left',f.left+'px');shell.style.setProperty('--foreground-span',f.span+'px');
}
function renderPrototypeState(){
 
 const wind=['東','南','西','北'][game.roundWind];
 $('round-wind-token').textContent=wind+'風圈';
 $('round-wind-token').setAttribute('aria-label',wind+'風圈');
 const preview=$('ready-preview'),hint=waitPreview(game,selected),waits=hint.preview;
 preview.hidden=!hint.hasPreview||(!waits.length&&!declaring);
 preview.innerHTML=waits.length?'<span class="wait-heading">聽</span>'+unseenWaitCounts(waits,game).map(w=>'<span class="wait-card" title="'+tileLabel(w.tile)+'，未見'+w.count+'張">'+tile(w.tile)+'<small>未見 '+w.count+'</small></span>').join(''):'<span class="wait-heading">這張牌不能宣告聽牌</span>';
 // While the action band is up, the ready hint rides at its right end instead of a separate box.
 {const side=$('action-band-side'),inBand=!$('action-band').hidden&&!preview.hidden&&!$('action-band').dataset.choice;side.hidden=!inBand;side.innerHTML=inBand?preview.innerHTML:'';if(inBand)preview.hidden=true;}
 document.querySelector('.controls').classList.toggle('waits-only',!preview.hidden&&$('actions').childElementCount===0&&$('play-hint').hidden&&$('computer-resume').hidden);
 $('sticker-image').src=characterSprite(0,'chibi');$('sticker-image').alt=FULL_NAMES[0]+'全身Q版';
 
}
$('sticker-toggle').onclick=()=>openActorMenu(PORTRAITS[0]);
$('actor-tabs').addEventListener('click',e=>{const b=e.target.closest('[data-actor]');if(b)openActorMenu(b.dataset.actor);});
$('actor-shows').addEventListener('click',e=>{const b=e.target.closest('[data-show]');if(b)playActorShow(b.dataset.show);});
$('sticker-close').onclick=()=>{if(PREVIEW){location.href='./character-lab.html?c='+encodeURIComponent(PREVIEW);return;}$('sticker-dialog').close();};
$('sticker-dialog').addEventListener('close',render);
$('send-sticker').onclick=()=>{const el=$('character-sticker');clearTimeout(stickerTimer);el.innerHTML='<img src="'+characterSprite(0,'chibi')+'" alt="'+FULL_NAMES[0]+'貼圖">';el.hidden=false;$('sticker-dialog').close();stickerTimer=setTimeout(()=>{el.hidden=true;el.replaceChildren();},2400);};
document.addEventListener('click',e=>{const b=e.target.closest('[data-flower]');if(!b||portrait()||winPresentation)return;const t=b.dataset.flower;if(!/^[1-8]f$/.test(t))return;clearTimeout(timer);clearEffects();$('flower-title').textContent=tileLabel(t)+' · '+($('flower-skin').value==='character'?'人物花牌':'花景花牌');$('flower-large').src='./assets/flower-art/'+$('flower-skin').value+'/'+t+'.png';$('flower-large').alt=tileLabel(t);$('flower-dialog').showModal();render();});
// The claude.ai viewer cannot switch documents inside its frame, so secondary pages
// (character lab, layout notes) open as an overlay on this page and close back to the table.
async function openOverlay(url,title){
 try{const r=await fetch(url);if(!r.ok)throw Error('頁面暫時無法開啟');const html=await r.text();
  $('settings-dialog').close();clearTimeout(timer);clearEffects();characterActors.stopVoices();
  const frame=$('page-overlay-frame');frame.title=title;frame.srcdoc=html;$('page-overlay').hidden=false;$('game-shell').inert=true;render();
 }catch(e){$('feedback').textContent=e.message;}
}
function closeOverlay(){if(!overlayOpen())return;$('page-overlay').hidden=true;$('page-overlay-frame').srcdoc='';$('game-shell').inert=portrait();render();}
window.__closeOverlay=closeOverlay;
$('page-overlay-close').onclick=closeOverlay;
document.addEventListener('click',e=>{const a=e.target.closest('a[data-overlay]');if(!a)return;e.preventDefault();openOverlay(a.getAttribute('href'),a.textContent.trim());});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&overlayOpen())closeOverlay();});
// Full screen hides the browser and claude.ai bars where the browser allows it (computers, Android).
// iPhone Safari has no element full screen, so the button stays hidden there.
{const fs=$('fullscreen-toggle'),root=document.documentElement,enabled=document.fullscreenEnabled||document.webkitFullscreenEnabled;
 const active=()=>document.fullscreenElement||document.webkitFullscreenElement;
 const sync=()=>{fs.textContent=active()?'退出全螢幕':'全螢幕遊玩';};
 fs.hidden=!enabled||!(root.requestFullscreen||root.webkitRequestFullscreen);sync();
 fs.onclick=async()=>{try{if(active())await (document.exitFullscreen||document.webkitExitFullscreen).call(document);else{$('settings-dialog').close();await (root.requestFullscreen||root.webkitRequestFullscreen).call(root,{navigationUI:'hide'});try{await screen.orientation?.lock?.('landscape');}catch{}}}catch{$('feedback').textContent='這個瀏覽器目前不允許全螢幕。';}sync();};
 document.addEventListener('fullscreenchange',sync);document.addEventListener('webkitfullscreenchange',sync);}
// Easter egg: tap an opponent's chibi and they react with a line. Never fires through buttons, tiles or dialogs,
// and never while play is paused; a declaration always takes over.
// Taps are read from pointer events, not 'click': iOS Safari does not reliably deliver a click to a document listener
// when the tapped element is not itself clickable, which made some characters feel slow or unresponsive.
let characterTap=null;
document.addEventListener('pointerdown',e=>{characterTap=e.isPrimary===false?null:{id:e.pointerId,x:e.clientX,y:e.clientY,t:performance.now(),target:e.target};},{passive:true});
document.addEventListener('pointercancel',()=>{characterTap=null;},{passive:true});
document.addEventListener('pointerup',e=>{
 const tap=characterTap;characterTap=null;
 if(!tap||tap.id!==e.pointerId||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>14||performance.now()-tap.t>800)return;
 if(paused()||tap.target.closest?.('button,a,input,select,label,dialog,.tile,.meld,[data-flower],#south,.controls,#action-band,#result,#table-toast,#page-overlay'))return;
 const seat=characterActors.hitSeat(tap.x,tap.y);if(seat===null)return;
 // Give audio a moment to unlock so the first tap is voiced, but never let a stalled resume() swallow the reaction.
 if(sound.enabled&&sound.state!=='running'){const ready=sound.unlock().then(()=>characterActors.prepareVoices());Promise.race([ready,new Promise(r=>setTimeout(r,400))]).then(()=>characterActors.poke(seat));ready.then(syncSound,()=>{});}else characterActors.poke(seat);
});
$('flower-close').onclick=()=>$('flower-dialog').close();$('flower-dialog').addEventListener('close',render);
