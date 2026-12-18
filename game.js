// Merry Stack • offline visual adaptation of https://ziyang040601.github.io/ZHANG-Ziyang.github.io/

'use strict';
const el=id=>document.getElementById(id);
const stage=el('stage'), canvas=el('canvas'), ctx=canvas.getContext('2d');
const keys=[...document.querySelectorAll('.key')], dialog=el('options');
function read(key,fallback){try{return JSON.parse(localStorage.getItem('tone-stack.'+key))??fallback}catch{return fallback}}
function save(key,value){try{localStorage.setItem('tone-stack.'+key,JSON.stringify(value))}catch{}}
const prefs=Object.assign({sound:true,vibe:false,motion:'system'},read('prefs',{}));
let best=0;
const sysMotion=matchMedia('(prefers-reduced-motion: reduce)');
const reduced=()=>prefs.motion==='on'||(prefs.motion==='system'&&sysMotion.matches);
let audio;
const resumeMusic=el('resume-music');
const tracks=new Map();
function localTrack(song){
 if(song.buffer)return song.buffer;
 if(!tracks.has(song.id))tracks.set(song.id,renderSong(song).catch(err=>{tracks.delete(song.id);throw err}));
 return tracks.get(song.id);
}
function showHint(){
 el('hint').textContent='';
}
function syncPrefs(){document.documentElement.classList.toggle('reduced',reduced());el('sound-icon').setAttribute('href',prefs.sound?'#speaker':'#mute');el('sound').classList.toggle('muted',!prefs.sound);el('sound').ariaLabel=el('sound').title=prefs.sound?'关闭声音':'开启声音';el('audio-opt').checked=prefs.sound;el('vibe-opt').checked=prefs.vibe;el('motion-opt').value=prefs.motion;save('prefs',prefs)}
el('sound').onclick=()=>{prefs.sound=!prefs.sound;syncPrefs();refreshVolume()};
el('audio-opt').onchange=e=>{prefs.sound=e.target.checked;syncPrefs();refreshVolume()};
el('vibe-opt').onchange=e=>{prefs.vibe=e.target.checked;syncPrefs()};
el('motion-opt').onchange=e=>{prefs.motion=e.target.value;syncPrefs()};
el('close').onclick=()=>dialog.close();
document.addEventListener('visibilitychange',()=>{lastTime=performance.now()});
syncPrefs();el('best').textContent=best;

const thick=.44, baseColors=['wood','fir','stripe'], pad=n=>String(n).padStart(2,'0');
let mode='intro',score=0,combo=0,longest=0,stack=[],moving,fragments=[],flashTime=0,glint=0,camera=0,age=0,lastTime=performance.now();
let w=1,h=1,dpr=1;
function block(level,color,x=0,z=0,dx=1,dz=1){return {level,color,x,z,dx,dz}}
function hud(){
 const stars=starsFor(selected,perfectCount);
 el('live-stars').textContent='★'.repeat(stars)+'☆'.repeat(3-stars);
 el('live-perfect').textContent=perfectCount;
 el('score').textContent=pad(score);el('best').textContent=best;el('combo').textContent=combo;
 keys.forEach((k,i)=>k.classList.toggle('on',combo>0 && i<((combo-1)%3+1)));
}
function transcribe(buffer){
 const rate=buffer.sampleRate,hop=Math.max(1,Math.round(rate*.01)),count=Math.ceil(buffer.length/hop);
 const novelty=new Float32Array(count),channels=Array.from({length:Math.min(2,buffer.numberOfChannels)},(_,i)=>buffer.getChannelData(i));
 const lowCut=1-Math.exp(-2*Math.PI*180/rate),midCut=1-Math.exp(-2*Math.PI*1800/rate);
 const previous=[0,0,0];let low=0,mid=0;
 for(let f=0;f<count;f++){
  const bands=[0,0,0],end=Math.min(buffer.length,(f+1)*hop);
  for(let i=f*hop;i<end;i+=1){
   const x=channels.length===2?(channels[0][i]+channels[1][i])*.5:channels[0][i];
   low+=lowCut*(x-low);mid+=midCut*(x-mid);
   bands[0]+=low*low;bands[1]+=(mid-low)**2;bands[2]+=(x-mid)**2;
  }
  for(let k=0;k<3;k++){
   const v=Math.log1p(60*Math.sqrt(bands[k]/hop));
   novelty[f]+=Math.max(0,v-previous[k])*[1.3,1,.8][k];previous[k]=v;
  }
 }
 const attacks=[];
 for(let i=0;i<count-2;i++){
  const v=novelty[i];
  if(v<.032||v<(novelty[i-1]||0)||v<novelty[i+1])continue;
  let sum=0,n=0;for(let j=Math.max(0,i-22);j<=Math.min(count-1,i+22);j++){sum+=novelty[j];n++}
  if(v<sum/n*1.65+.014)continue;
  const at=i*hop/rate, weight=v/(.17+sum/n),prev=attacks.at(-1);
  if(prev&&at-prev.at<.43){if(weight>prev.weight*1.16)attacks[attacks.length-1]={at,weight}}
  else attacks.push({at,weight});
 }
 return attacks.map(({at})=>({at,section:'本机曲目'}));
}
function poly(points,color,line,pen=1){ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fillStyle=color;ctx.fill();if(line){ctx.strokeStyle=line;ctx.lineWidth=pen;ctx.stroke()}}

// Each bar describes chord, melody (beat offset, MIDI pitch, duration)
// and the strong drum accents. Offsets are measured from zero.
const chords = {
 C:[48,52,55,60], F:[41,48,53,57], G7:[43,50,53,59], G:[43,50,55,59],
 D:[50,54,57,62], Bm:[47,54,59,62], Em:[40,47,55,59], A:[45,52,57,61],
 Cm:[48,51,55,60], B7:[47,51,57,63], E7:[40,50,56,59],
 Am:[45,52,57,60], D7:[50,54,57,60], Bdim:[47,50,53,56]
};
function carol(id,name,level,bpm,windowMs,arrangement,patterns,sectionNames) {
 const beat=60/bpm, intro=4*beat;
 const notes=[],bars=[];
 arrangement.forEach(([harmony,line],bar)=>{
  const at=intro+bar*4*beat;
  const offsets=patterns[bar%patterns.length];
  const section=sectionNames[Math.floor(bar/8)];
  const melody=line.map(([offset,pitch,span])=>({at:at+offset*beat,pitch,span:span*beat}));
  bars.push({at,melody,chord:chords[harmony]});
  for(const hit of offsets) notes.push({at:at+hit*beat,section});
 });
 const duration=intro+bars.length*4*beat+.55;
 return {id,name,level,bpm,beat,intro,bars,notes,duration,windowMs,detail:level+' · '+bpm+' BPM'};
}
const jingle=[
 ['C',[[0,76,.82],[1,76,.82],[2,76,1.7]]],
 ['C',[[0,76,.82],[1,76,.82],[2,76,1.7]]],
 ['C',[[0,76,.94],[1,79,.92],[2,72,1.48],[3.5,74,.45]]],
 ['C',[[0,76,3.5]]],
 ['F',[[0,77,.9],[1,77,.9],[2,77,.9],[3,77,.9]]],
 ['C',[[0,77,.9],[1,76,.9],[2,76,.9],[3,76,.42],[3.5,76,.42]]],
 ['G7',[[0,76,1],[1,74,.9],[2,74,.9],[3,76,.9]]],
 ['G7',[[0,74,1.8],[2,79,1.65]]]
];
const last=[
 ['D',[[0,76,1.36],[1.5,76,.46],[2,74,1.48],[3.5,69,.44]]],
 ['D',[[0,76,.79],[1,76,.48],[1.5,78,.46],[2,74,1.36],[3.5,71,.45]]],
 ['Bm',[[0,71,.95],[1,76,.45],[1.5,76,.45],[2,78,.93],[3,74,.85]]],
 ['Bm',[[0,71,.9],[1,73,.46],[1.5,74,.47],[2,73,.92],[3,71,.9]]],
 ['Em',[[0,78,1.84],[2,76,1.43],[3.5,71,.4]]],
 ['Em',[[0,78,.89],[1,79,.47],[1.5,78,.5],[2,76,1.33],[3.5,71,.41]]],
 ['A',[[0,73,.75],[1,74,.45],[1.5,73,.43],[2.5,73,.44],[3,74,.93]]],
 ['A',[[0,73,1.18],[1.5,69,1.78]]]
];
const mariah=[
 ['G',[[0,67,.62],[.67,71,.3],[1,74,.59],[1.67,78,.31],[2,79,.56],[2.67,78,.31],[3,76,.47],[3.66,74,1]]],
 ['G',[[2.66,74,.28],[3,76,.65],[3.67,78,.28]]],
 ['G',[[0,81,.61],[.67,79,.29],[1,79,.59],[1.67,78,.3],[2,79,.59],[2.67,78,.32],[3,76,.55],[3.67,74,1.6]]],
 ['G7',[[3,71,.53],[3.67,70,.28]]],
 ['C',[[0,72,.58],[.67,76,.31],[1,79,.57],[1.67,81,.31],[2,82,.63],[2.67,81,.31],[3,79,.64],[3.67,76,1.43]]],
 ['C',[[3.67,72,.31]]],
 ['Cm',[[0,75,.69],[.67,79,.48],[1.67,81,.32],[2,82,.56],[2.67,81,.31],[3,77,.62],[3.67,75,1.42]]],
 ['Cm',[[2,72,.53],[2.67,75,.25],[3,79,.66],[3.67,81,.26]]]
];
const finale=[
 ['G',[[0,79,.68],[.67,81,.28],[1,78,.61],[1.67,79,.3],[2,76,.72],[3,78,.61],[3.67,75,1.55]]],
 ['B7',[[2.67,75,.3],[3,78,.64],[3.67,79,.3]]],
 ['Em',[[0,83,.8],[1,81,.59],[1.67,79,.33],[2,78,.67],[2.67,79,.29],[3,76,.6],[3.67,75,1.31]]],
 ['B7',[[2,75,.6],[2.67,76,.34],[3,78,.92]]],
 ['C',[[0,84,.82],[1,83,.61],[1.67,81,.32],[2,79,1.76]]],
 ['Cm',[[0,83,.63],[.67,81,.32],[1,79,.69],[2,76,.86],[3,75,.92]]],
 ['D7',[[0,81,1.2],[1.67,83,.32],[2,81,1.22],[3.67,78,.3]]],
 ['G',[[0,79,3.75]]]
];
const catalog=[
 carol('snow-bells','Jingle Bells','简单',104,95,
  [...jingle,...jingle.slice(0,6),['G7',[[0,79,.87],[1,79,.9],[2,77,.9],[3,74,.87]]],['C',[[0,72,3.7]]]],
  [[0,2],[0,2],[0,2],[0,2],[0,2],[0,2],[0,1,2],[0,2],
   [0,2],[0,2],[0,1,2],[0,2],[0,2],[0,2],[0,1,2,3],[0]],['铃声','合奏']),
 carol('holly-heart','Last Christmas','中等',108,73,
  [...last,...last.slice(0,7),['D',[[0,73,.63],[.75,74,2.85]]]],
  [[0,2],[0,1.5,3],[0,1,2.5],[0,2],[0,2],[0,1.5,3],[0,1.5,3],[0,2],
   [0,1.5,3],[0,1,2.5],[0,1,2,3],[0,1.5,3],[0,2],[0,1.5,3],[0,1,2,3],[0,2]],['主旋律','变奏']),
 carol('wish-star','All I Want for Christmas Is You','困难',144,55,
  [...mariah,...mariah,...finale],
  [[0,2,3],[0,1,2,3],[0,1.5,3],[0,1,2,3],[0,1,2,3],[0,2,3],[0,1,2,3],[0,1.5,3],
   [0,1,2,3],[0,1.5,3],[0,1,2,3],[0,1,2,3],[0,1.5,3],[0,1,2,3],[0,1,2,3],[0,2,3],
   [0,1,2,3],[0,1.5,3],[0,1,2,3],[0,1,2,3],[0,1,2,3],[0,1,2,3],[0,1,2,3],[0]],['主歌','展开','高潮'])
];
const hz=midi=>440*Math.pow(2,(midi-69)/12);
async function renderSong(song){
 const rate=32000, context=new OfflineAudioContext(2,Math.ceil(song.duration*rate),rate);
 const master=context.createGain();
 master.gain.value=.72;
 master.connect(context.destination);
 const delay=context.createDelay(), echo=context.createGain();
 delay.delayTime.value=song.beat*.75;echo.gain.value=.105;
 delay.connect(echo).connect(master);
 const buses={};
 for(const [name,pan] of Object.entries({left:-.34,right:.34,center:0,lead:0})){
  const bus=context.createStereoPanner();bus.pan.value=pan;bus.connect(master);buses[name]=bus;
 }
 buses.lead.connect(delay);
 function voice(t,freq,length,volume,type='sine',bus='center',attack=.006,glide=0){
  const osc=context.createOscillator(),gain=context.createGain(),end=t+length;
  osc.type=type;osc.frequency.setValueAtTime(freq,t);
  if(glide)osc.frequency.exponentialRampToValueAtTime(glide,t+.088);
  gain.gain.setValueAtTime(.0001,t);
  gain.gain.linearRampToValueAtTime(volume,t+attack);
  gain.gain.exponentialRampToValueAtTime(volume*.34,t+length*.52);
  gain.gain.exponentialRampToValueAtTime(.0001,end);
  osc.connect(gain).connect(buses[bus]);osc.start(t);osc.stop(end+.01);
 }
 const noise=context.createBuffer(1,rate/3,rate),samples=noise.getChannelData(0);
 let seed=471;
 for(let i=0;i<samples.length;i++){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0;samples[i]=seed/2147483648-1;
 }
 function hiss(t,gain,cut,length,pan='center'){
  const src=context.createBufferSource(),hp=context.createBiquadFilter(),amp=context.createGain();
  src.buffer=noise;hp.type='highpass';hp.frequency.value=cut;
  amp.gain.setValueAtTime(gain,t);amp.gain.exponentialRampToValueAtTime(.0001,t+length);
  src.connect(hp).connect(amp).connect(buses[pan]);src.start(t);src.stop(t+length+.005);
 }
 function sleigh(t,volume){
  hiss(t,volume*.9,6700,.115,'right');
  for(const freq of [3720,5228,6985])voice(t,freq,.094,volume*.17,'sine','right',.002);
 }
 function bell(t,pitch,len,vol){
  const f=hz(pitch);
  voice(t,f,len,vol,'sine','lead');
  voice(t,f*2.003,len*.59,vol*.31,'sine','lead',.004);
  voice(t,f*3.98,len*.35,vol*.112,'sine','lead',.003);
  voice(t,f*5.38,.104,vol*.075,'sine','lead',.003);
 }
 const beat=song.beat;
 for(let i=0;i<4;i++){
  voice(i*beat,1260,.076,i===0?.11:.072,'sine','center',.002,640);
  sleigh(i*beat,.09);
 }
 song.bars.forEach(({at,chord,melody},b)=>{
  const [root,...triad]=chord;
  for(const n of triad){
   voice(at,hz(n),beat*4.6,.061,'triangle','left',.085);
   voice(at,hz(n)*1.004,beat*4.6,.037,'sine','right',.11);
  }
  for(let i=0;i<4;i++){
   const t=at+i*beat;
   const bass=root-12+(i===2?7:0);
   if(i%2===0||song.level!=='简单')voice(t,hz(bass+(i%2?12:0)),beat*1.08,i%2?.084:.176,'triangle');
   if(i%2===1)hiss(t,.072,1450,.152);
   const offbeat=t+beat*(song.level==='困难'?2/3:.5);
   sleigh(offbeat,.052);
   if(i%2||b>=8)for(const n of triad)voice(offbeat,hz(n+12),beat*.47,.031,'sine','left');
  }
  for(const {at:t,pitch,span} of melody){
   const len=Math.max(.32,span*1.32);
   bell(t,pitch,len+.12,song.level==='中等'?.178:.237);
   if(song.level==='中等')voice(t,hz(pitch)*.999,len,.088,'triangle','lead',.021);
   if(b>=8)voice(t,hz(pitch-12),len*.9,.078,'sine','right',.014);
  }
 });
 // Every target uses this exact time for the kick, its stick attack, and the game.
 for(const {at} of song.notes){
  voice(at,165,.223,.37,'sine','center',.002,54);
  voice(at,710,.068,.11,'triangle','center',.001,260);
  hiss(at,.168,1550,.103);
 }
 master.gain.setValueAtTime(.72,song.duration-.46);
 master.gain.linearRampToValueAtTime(0,song.duration-.005);
 return context.startRendering();
}

const library=el('library');
function starGoals(song){
 const n=song.notes.length;
 return [3,6,9].map(k=>Math.ceil(n*k/10));
}
function starsFor(song,count){return starGoals(song).filter(n=>count>=n).length}
const levels=[...document.querySelectorAll('#levels button')];
levels.forEach((button,i)=>button.onclick=()=>{if(mode==='playing'){showLibrary()}else choose(catalog[i])});
function showState(nextMode){
 const previous=mode;mode=nextMode;el('game').dataset.state=nextMode;
 if(mode==='intro'){
  if(previous!=='intro')ribbon.reset();
  el('game').classList.remove('retry');

 }
 document.querySelector('.cover').inert=mode!=='intro';
 stage.inert=mode==='intro'||mode==='loading';
 el('pause').setAttribute('aria-label',nextMode==='intro'?'开始游戏':'暂停与设置');
 el('coach').textContent=nextMode==='intro'?'礼盒对齐时，轻点画面或按空格':nextMode==='loading'?'正在准备音乐…':'';
 el('pause').disabled=nextMode==='loading';
 if(nextMode==='playing'||nextMode==='over'){
  const label=nextMode==='playing'?'暂停游戏':'再玩一次';
  el('start').disabled=false;el('start-label').textContent=label;el('start').setAttribute('aria-label',label)
 }else el('start').setAttribute('aria-label','拉开丝带开始游戏');
 for(const button of levels)button.disabled=nextMode==='loading';
}

let selected=catalog[0],index=0,perfectCount=0,roundId=0,loadId=0;
let source=null,output=null,songStart=0,lastSection='',lastBeatLabel='';
const recordKey=s=>'survival.v1.'+s.id;
function soundSystem(){
 if(!audio){audio=new (window.AudioContext||window.webkitAudioContext)({latencyHint:'interactive'});
  output=audio.createGain();output.gain.value=prefs.sound?.78:0;output.connect(audio.destination)}
 return audio;
}
function refreshVolume(){
 if(output)output.gain.setTargetAtTime(prefs.sound?.78:0,audio.currentTime,.012);
 if(mode==='intro')showHint();
 if(mode==='playing'&&prefs.sound)updatePause();
}
function stopSong(){
 resumeMusic.hidden=true;

 if(source){try{source.stop()}catch{}source.disconnect();source=null}
}
async function waitForPlayback(promise){
 let timer;
 try{
  return await Promise.race([promise,new Promise((_,reject)=>{
   timer=setTimeout(()=>reject(new Error('Audio startup timeout')),12000);
  })]);
 }finally{clearTimeout(timer)}
}
function needsPause(){return dialog.open||library.open||document.hidden}
function promptResume(){
 if(mode==='playing'&&!needsPause())resumeMusic.hidden=false;
}
resumeMusic.onclick=()=>updatePause();
function progress(t){
 const duration=selected.duration, fraction=Math.max(0,Math.min(1,t/duration));
 el('song-progress').style.width=fraction*100+'%';
 const secs=Math.floor(Math.max(0,t));const label=clockText(Math.min(secs,duration))+' / '+clockText(duration);
 if(label!==lastBeatLabel){el('time-label').textContent=label;lastBeatLabel=label}
}
function clockText(t){return Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0')}
function songTime(perf=performance.now()){
 if(typeof audio.getOutputTimestamp==='function' && audio.state==='running'){
  const stamp=audio.getOutputTimestamp();
  if(stamp.performanceTime>0 && Math.abs(perf-stamp.performanceTime)<350)
   return stamp.contextTime+(perf-stamp.performanceTime)/1000-songStart;
 }
 return audio.currentTime-songStart-(audio.outputLatency||0);
}
function showLibrary(){
 if(mode==='loading')return;
 el('import-note').textContent='';library.showModal();updatePause();
}
function updatePause(){
 if(mode!=='playing')return;
 const ticket=roundId;
 if(needsPause()){
  resumeMusic.hidden=true;
  if(audio)audio.suspend().catch(()=>{});
  return;
 }
 if(audio?.state==='running'){resumeMusic.hidden=true;return}
 const pending=audio.resume();
 waitForPlayback(pending).then(()=>{
  if(ticket===roundId)resumeMusic.hidden=true;
 }).catch(()=>{if(ticket===roundId)promptResume()});
}
function choose(song){
 roundId++;loadId++;stopSong();selected=song;showState('intro');moving=null;particles=[];score=combo=longest=0;
 perfectCount=index=0;camera=0;lastSection='';lastBeatLabel='';flashTime=glint=0;
 best=Number(read(recordKey(song),0))||0;hud();
 levels.forEach((b,i)=>b.setAttribute('aria-pressed',String(catalog[i]===song)));
 el('selected-song').textContent=song.name;
 starGoals(song).forEach((n,i)=>el('goal'+(i+1)).textContent='★'.repeat(i+1)+' '+n);
 el('result').hidden=true;el('round-info').hidden=false;
 el('start').disabled=false;el('start-label').textContent='拉开丝带开始游戏';
 el('mode-name').textContent=song.name;el('mode-name').classList.toggle('long',song.name.length>15);el('mode-name').classList.toggle('compact',song.name.length>=13&&song.name.length<=15);
 el('pick').hidden=!song.buffer;el('levels').classList.toggle('imported',!!song.buffer);
 showHint();el('flash').textContent='';
 el('progress-track').hidden=false;progress(0);el('song-file').disabled=false;
 document.querySelectorAll('#song-list button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.id===song.id)));
 if(library.open)library.close();if(dialog.open)dialog.close();draw();
}
function refreshList(){
 const list=el('song-list');list.replaceChildren();
 for(const song of catalog){
  const button=document.createElement('button');button.type='button';button.dataset.id=song.id;
  button.setAttribute('aria-pressed',String(song===selected));
  const title=document.createElement('strong'),detail=document.createElement('small');
  title.textContent=song.name;detail.textContent=song.detail+' · '+clockText(song.duration)+' · '+song.notes.length+' 个落点';
  button.append(title,detail);button.onclick=()=>choose(song);list.append(button);
 }
}
el('song-file').onchange=async e=>{
 const file=e.target.files[0];if(!file)return;
 const ticket=++loadId;e.target.value='';el('import-note').textContent='正在分析音乐中的重音…';
 try{
  const buffer=await soundSystem().decodeAudioData(await file.arrayBuffer());
  if(ticket!==loadId||!library.open)return;
  const notes=transcribe(buffer);
  if(notes.length<3)throw Error('可辨认的重音太少，请试一段鼓点或旋律更清楚的音频。');
  const song={name:file.name.replace(/\.[^.]+$/,''),id:'file-'+file.name+'-'+file.size+'-'+file.lastModified,detail:'本机音频 · 自动谱面',duration:buffer.duration,notes,buffer};
  if(catalog.at(-1).buffer)catalog.pop();
  catalog.push(song);refreshList();choose(song);
 }catch(err){if(ticket===loadId&&library.open)el('import-note').textContent=err.message.includes('重音')?err.message:'无法读取这段音频，请换一个浏览器支持的音频文件。'}
};
el('pick').onclick=showLibrary;el('library-button').onclick=showLibrary;el('pick-result').onclick=()=>choose(selected);
el('library-close').onclick=()=>library.close();
library.onclose=()=>{loadId++;updatePause();if(mode==='playing')canvas.focus({preventScroll:true})};
el('pause').onclick=()=>mode==='intro'?start():el('settings').onclick();
el('settings').onclick=()=>{
 if(mode==='loading')return;
 el('continue').hidden=el('home').hidden=mode!=='playing';
 el('menu-title').textContent=mode==='playing'?'已暂停':'游戏设置';
 dialog.showModal();updatePause()
};
el('continue').onclick=()=>dialog.close();
el('home').onclick=()=>choose(selected);
dialog.onclose=()=>{lastTime=performance.now();updatePause();if(mode==='playing')canvas.focus({preventScroll:true})};
document.addEventListener('visibilitychange',()=>{if(document.hidden&&mode==='playing'&&!dialog.open&&!library.open)el('settings').click();else updatePause()});
window.addEventListener('pageshow',updatePause);
function spawn(){
 lastPose=null;
 if(index>=selected.notes.length){moving=null;return}
 const p=stack.at(-1),axis=index%2?'z':'x',target=selected.notes[index].at;
 const previous=index?selected.notes[index-1].at:target-1.15;
 const appear=index===0?target-1.15:Math.max(previous+.04,target-2.6);
 moving={...p,raw:null,level:p.level+1,u:(1-p.dx)/2,v:(1-p.dz)/2,color:palette[index%palette.length],axis,origin:p[axis],target,appear,side:index%4<2?-1:1};
}
function placeMoving(t){
 if(!moving)return;
 const lead=moving.target-moving.appear;
 const phase=(moving.target-t)/lead;
 // Preserve approach speed through the Perfect window, then leave before the next beat.
 const after=t-moving.target,windowTime=(selected.windowMs||65)/1000;
 const gap=(selected.notes[index+1]?.at??selected.duration)-moving.target;
 const exit=Math.min(.36,gap*.5);
 const extra=after>windowTime&&exit>windowTime?((after-windowTime)/(exit-windowTime))**2:0;
 const distance=phase*(.67+.33*Math.abs(phase))-extra;
 moving[moving.axis]=moving.origin+moving.side*1.19*distance;
}
function next(){index++;spawn()}
function startFailed(message){
 stopSong();showState('intro');el('result').hidden=true;
 el('round-info').hidden=el('progress-track').hidden=false;
 el('start').disabled=false;el('start-label').textContent='再试一次';el('pick').hidden=true;el('hint').textContent=message;
}
// The strip and knot share the cover's artwork coordinates.
const ribbon=(()=>{
 const button=el('start'),print=document.querySelector('.print');
 let grip=null;
 function reset(){
  grip=null;
  print.style.removeProperty('--pull');
  print.classList.remove('pulling','open');
 }
 button.onpointerdown=e=>{
  if(!e.isPrimary||e.button!==0||mode!=='intro')return;
  button.setPointerCapture(e.pointerId);
  grip=e;print.classList.add('pulling');
 };
 button.onpointermove=e=>{
  if(grip?.pointerId!==e.pointerId)return;
  const distance=Math.hypot(e.clientX-grip.clientX,e.clientY-grip.clientY);
  print.style.setProperty('--pull',Math.min(distance*.55,innerHeight*.08)+'px');
 };
 button.onpointercancel=reset;
 button.onpointerup=()=>{grip=null;print.classList.remove('pulling')};
 return {reset,open(){
  print.classList.add('open');
  return new Promise(resolve=>setTimeout(resolve,reduced()?0:480));
 }};
})();

async function start(){
 if(mode==='loading'||mode==='playing'||library.open||dialog.open)return;
 const opening=mode==='intro';
 el('game').classList.toggle('retry',!opening);
 const ticket=++roundId;showState('loading');el('start').disabled=true;el('again').disabled=true;showHint();el('start-label').textContent=opening&&!reduced()?'正在解开丝带…':'准备音轨…';
 try{
  const ac=soundSystem();
  const resumed=ac.resume();
  const [buffer]=await waitForPlayback(Promise.all([localTrack(selected),resumed,opening?ribbon.open():null]));
  if(ticket!==roundId)return;
  source=ac.createBufferSource();source.buffer=buffer;source.connect(output);
  const offset=selected.intro?0:Math.max(0,selected.notes[0].at-1.15);
  const startDelay=Math.max(opening&&!reduced()?.36:.13,1.15-(selected.notes[0].at-offset));
  songStart=ac.currentTime+startDelay-offset;source.start(songStart+offset,offset);
  score=combo=longest=perfectCount=index=0;flashTime=age=glint=camera=0;stack=base();fragments=[];
  showState('playing');particles=[];lastSection='';lastBeatLabel='';
  el('result').hidden=true;
  el('round-info').hidden=el('progress-track').hidden=false;el('flash').textContent='';
  el('mode-name').textContent=selected.name;progress(0);hud();spawn();placeMoving(songTime());
  canvas.focus({preventScroll:true});updatePause();draw(songTime());
 }catch(error){
  if(ticket!==roundId)return;
  console.warn('Playback failed',error);startFailed('音频未能启动，请再次点击开始。');
 }
}
function accent(event){
 if(!prefs.sound||audio?.state!=='running')return;
 const bank={land:[260],cut:[190,130],triple:[784,1047],miss:[330,247,165],win:[523,659,784,1047]};
 bank[event].forEach((f,k)=>{
  const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+.078*k;
  const short=event==='cut'||event==='land',length=short?.075:.33;
  o.type=short?'triangle':'sine';o.frequency.setValueAtTime(f,t);
  if(short)o.frequency.exponentialRampToValueAtTime(f*.36,t+length);
  g.gain.setValueAtTime(.0001,t);g.gain.linearRampToValueAtTime(short?.105:.08,t+.004);
  g.gain.exponentialRampToValueAtTime(.0001,t+length);
  o.connect(g).connect(output);o.start(t);o.stop(t+length+.01);
 });
}
function finish(reason='',t=selected.duration){
 if(mode!=='playing')return;
 const won=!reason,goals=starGoals(selected),stars=starsFor(selected,perfectCount);
 const elapsed=won?selected.duration:Math.max(0,Math.min(t,selected.duration));
 const percent=won?100:Math.min(99,Math.floor(elapsed/selected.duration*100));
 showState('over');moving=null;stopSong();accent(won?'win':'miss');el('flash').textContent='';el('total').textContent=score;
 el('outcome').textContent=won?'顺利通关！':reason+' · 挑战结束';
 el('rating').setAttribute('aria-label',stars+' 颗星');
 for(let i=1;i<=3;i++)el('star'+i).classList.toggle('earned',i<=stars);
 el('report').textContent='Perfect '+perfectCount+' / '+selected.notes.length+'　·　最长 '+longest+' 连击';
 el('star-note').textContent='完成 '+percent+'%　·　'+(stars===3?'已获三星':'距'+['一','二','三'][stars]+'星还差 '+(goals[stars]-perfectCount)+' 个 Perfect');
 draw(elapsed);el('result').hidden=false;el('again').disabled=false;
 el('outcome').focus({preventScroll:true});progress(elapsed);
}
function feedback(text,perfect=false){
 const flash=el('flash');
 flash.textContent=text;flashTime=perfect?.43:.31;
 flash.classList.toggle('hit',perfect);
 flash.classList.remove('pop');
 if(perfect && !reduced()){void flash.offsetWidth;flash.classList.add('pop')}
}
// One interval intersection supplies the contact patch, cut plane and texture offsets.
// The incoming brick has the same footprint as its support and slides on one axis.
function splitBrick(m,p){
 const axis=m.axis,d='d'+axis,uv=axis==='x'?'u':'v';
 const a=m[axis]-m[d]/2,b=m[axis]+m[d]/2;
 const lo=Math.max(a,p[axis]-p[d]/2),hi=Math.min(b,p[axis]+p[d]/2);
 if(hi-lo<=1e-8)return null;
 const body=block(m.level,m.color,m.x,m.z,m.dx,m.dz);
 body.u=m.u;body.v=m.v;
 function slice(start,end,face){
  const s={...body,[d]:end-start,[axis]:(start+end)/2,[uv]:m[uv]+start-a};
  if(face)s.raw=axis+face;
  return s;
 }
 if(hi-lo>=m[d]-1e-8)return {body,offcut:null};
 const side=a<lo-1e-8?-1:1;
 const kept=slice(lo,hi,side);
 const offcut=side<0?slice(a,lo,1):slice(hi,b,-1);
 return {body:kept,offcut:{...offcut,axis,side,elapsed:0,fall:0}};
}
function fallPiece(f,dt){
 // Gravity only. Never carry the inbound velocity or camera movement into a cut.
 const t=f.elapsed+=dt;
 f.fall=t*(.94+10.5*t);
}
let lastPose=null;
function contactPose(m,t){
 // Input is between paint frames. Only trust a recent sample of this approach.
 if(lastPose&&lastPose.level===m.level&&lastPose.target===m.target&&
    Math.abs(t-lastPose.time)<=.05&&(t-m.target)*(lastPose.time-m.target)>=0){
  return {...m,[m.axis]:lastPose.position};
 }
 return m;
}
function overlapSize(){
 const d='d'+moving.axis;
 return moving[d]-Math.abs(moving[moving.axis]-moving.origin);
}
function advance(t){
 placeMoving(t);
 if(moving&&t>moving.target&&overlapSize()<=0)return finish('漏接',t);
 if(t>=selected.duration)finish(moving?'漏接':'',t);
}
function drop(perf){
 if(mode!=='playing'||needsPause()||!resumeMusic.hidden||audio.state!=='running')return;
 const t=songTime(perf),m=moving;
 if(!m||t<m.appear||t>=selected.duration)return;
 placeMoving(t);
 const p=stack.at(-1),dim='d'+m.axis;
 const error=t-m.target,perfect=Math.abs(error)<=(selected.windowMs||65)/1000+1e-8;
 const contact=splitBrick(perfect?m:contactPose(m,t),p);
 if(!contact){finish(error>0?'漏接':'落空',t);return}
 let landed=contact.body;
 if(perfect){
  landed=block(m.level,m.color,p.x,p.z,p.dx,p.dz);
  combo++;perfectCount++;longest=Math.max(longest,combo);glint=.38;
  if(combo%3===0)landed[dim]=Math.min(1,p[dim]+.075);
  landed.u=(1-landed.dx)/2;landed.v=(1-landed.dz)/2;
  accent(combo%3?'land':'triple');burst(landed);feedback('Perfect × '+combo,true);
  if(prefs.vibe&&navigator.vibrate)navigator.vibrate(16);
 }else{
  combo=0;glint=0;
  if(!reduced()&&contact.offcut)fragments.push({...contact.offcut,cameraAtCut:camera});
  accent('cut');feedback(error<0?'偏早':'偏晚');
 }
 lastPose=null;
 stack.push(landed);if(stack.length>36)stack.shift();score++;
 if(score>best){best=score;save(recordKey(selected),best)}hud();next();placeMoving(t);draw(t);
}
el('start').onclick=()=>start();el('again').onclick=start;
stage.addEventListener('click',e=>{
 if(mode==='intro'&&!e.target.closest('.chooser,button,select,input'))start();
});
stage.addEventListener('pointerdown',e=>{
 if(e.button!==0||!e.isPrimary||e.target.closest('button,select,input')||dialog.open||library.open)return;
 if(mode!=='playing')return;e.preventDefault();drop(e.timeStamp);
});
window.addEventListener('keydown',e=>{
 if(e.code==='Escape'&&mode==='playing'&&!dialog.open&&!library.open){el('settings').click();return}
 if(e.code!=='Space'||e.repeat||dialog.open||library.open)return;
 if(e.target.closest?.('button,select,input,label') && !e.target.closest('#levels,#start,#again,#pause'))return;
 e.preventDefault();if(mode==='playing')drop(e.timeStamp);else start();
});

// Print each design once on a wooden tile, then project the exposed portion of each face.
const palette=['tartan','fir','wood','stripe','check','sun','star'];
const tiles=new Map();
function tile(kind,face=false){
 if(face&&kind==='tartan')kind='ribbon';
 if(tiles.has(kind))return tiles.get(kind);
 const c=document.createElement('canvas');c.width=c.height=256;
 const tileKey=kind,vertical=kind==='ribbon';if(vertical)kind='tartan';
 const g=c.getContext('2d'),cream='#ffe0b0',fir='#123c29',red='#c22812';
 let seed=735;const rand=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
 const line=(a,b,x,y,color,width)=>{g.beginPath();g.moveTo(a,b);g.lineTo(x,y);g.strokeStyle=color;g.lineWidth=width;g.stroke()};
 g.fillStyle=({tartan:red,fir,wood:'#eaa355',endgrain:'#f0bb74',stripe:cream,check:'#eed7a2',sun:'#e9ac33',star:'#ac2d1d'})[kind];g.fillRect(0,0,256,256);
 if(kind==='stripe')for(let i=-280;i<512;i+=89)line(i,268,i+205,-14,red,34);
 if(kind==='tartan'||kind==='check'){
  const n=kind==='check'?64:87;
  for(let i=0;i<256;i+=n){
   line(i+n/4,0,i+n/4,256,kind==='tartan'?'#142c22b0':'#133b29bb',n*(kind==='tartan'?.29:.50));line(0,i+n/4,256,i+n/4,kind==='tartan'?'#142c22b0':'#133b29bb',n*(kind==='tartan'?.29:.50));
   if(kind==='tartan')for(const u of [i+16,i+25,i+61]){
    line(u,0,u,256,'#ffce86c9',2);line(0,u,256,u,'#ffce86c9',2);
   }
  }
 }
 if(kind==='fir'){
  for(const x of [64,192]){
   g.save();g.translate(x,128);g.scale(.46,1);
   for(let ray=0;ray<6;ray++){
    g.rotate(Math.PI/3);
    line(0,0,0,94,'#ffd184',9);
    for(const sign of [-1,1])line(0,55,sign*27,78,'#ffd184',7);
   }
   g.restore();
  }
 }
 if(kind==='sun'||kind==='star'){
  g.save();g.translate(128,128);
  for(let i=0;i<8;i++){g.rotate(Math.PI/4);line(0,0,0,90,kind==='sun'?red:cream,15)}
  g.restore();
 }
 // Continuous growth rings under the paint and along a freshly cut plane.
 const wood=kind==='wood'||kind==='endgrain';
 g.save();
 if(kind==='endgrain'){
  g.translate(-72,162);
  for(let n=0;n<72;n++){
   const rad=66+n*5.1;
   g.beginPath();
   for(let i=-80;i<=80;i++){
    const a=i*.018,r=rad+Math.sin(a*8+rad*.022)*3+Math.sin(a*21+rad*.012);
    g.lineTo(r*Math.cos(a),r*.80*Math.sin(a));
   }
   g.strokeStyle=n%4?'#85401a54':'#ffe4aabb';g.lineWidth=1+rand()*2;g.stroke();
  }
 }else{
  for(let i=0;i<145;i++){
   const y=rand()*300-22,amp=3+rand()*5;
   g.beginPath();
   for(let x=0;x<=256;x+=2){
    const knot=Math.exp(-((x-89)**2/3400+(y-155)**2/1150));
    g.lineTo(x,y+amp*Math.sin(x*.023+y*.018)+Math.sin(x*.046+y*.02)*2+12*knot*Math.tanh((y-155)/4));
   }
   g.strokeStyle=i%3?'#763308':'#ffefc1';g.globalAlpha=(.32+.68*rand())*(wood?.34:.098);
   g.lineWidth=.45+rand()*2.6;g.stroke();
  }
  if(wood){
   for(let n=1;n<9;n++){
    g.beginPath();g.ellipse(89,148,n*4.1,n*1.22,-.05,0,Math.PI*2);
    g.strokeStyle=n%2?'#813408ab':'#fff5c480';g.lineWidth=1.5;g.stroke();
   }
  }
 }
 g.restore();
 for(let i=0;i<5300;i++){
  g.fillStyle=i%3?'#fff3ba38':'#36100929';g.fillRect(rand()*256,rand()*256,rand()*3.2,rand()*1.8);
 }
 if(kind==='tartan'){
  g.fillStyle='#ffe5bc';g.fillRect(103,0,50,256);if(!vertical)g.fillRect(0,103,256,50);
  for(let i=0;i<50;i+=3){
   line(103+i,0,103+i,256,'#a23b1855',1.2);
   if(!vertical)line(0,103+i,256,103+i,'#a23b1855',1.2)
  }
 }
 if(kind==='tartan'){
  const silk=g.createLinearGradient(103,0,153,0);
  for(const [k,s] of [[0,'#9c5819a1'],[.1,'#fff6ceb0'],[.45,'#ffd79700'],[.8,'#fffae384'],[1,'#8b3a0d99']])silk.addColorStop(k,s);
  g.fillStyle=silk;g.fillRect(103,0,50,256);
 }
 tiles.set(tileKey,c);return c;
}
let particles=[],flurries=[];
function base(){return baseColors.map((color,i)=>block(i,color))}
const drawSky=winterView(el('scenery'));
function resize(){
 const rect=canvas.getBoundingClientRect();
 w=Math.max(1,rect.width);h=Math.max(1,rect.height);dpr=Math.min(2,window.devicePixelRatio||1);
 canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);

 flurries=Array.from({length:Math.min(125,Math.ceil(w*h/8200))},()=>({
  x:Math.random()*w,y:Math.random()*h,v:10+Math.random()*25,r:.6+Math.random()*1.45
 }));
 draw();
}
function snowCrystal(x,y,r,spin){
 ctx.save();ctx.translate(x,y);ctx.rotate(spin);ctx.strokeStyle='#f4ffff';ctx.lineWidth=Math.max(1,r*.15);
 ctx.lineCap='round';ctx.beginPath();
 for(let i=0;i<6;i++){
  ctx.moveTo(0,0);ctx.lineTo(0,-r);
  ctx.moveTo(-r*.28,-r*.77);ctx.lineTo(0,-r*.54);ctx.lineTo(r*.28,-r*.77);
  ctx.rotate(Math.PI/3);
 }
 ctx.stroke();ctx.restore();
}
function burst(gift){
 const count=reduced()?6:combo%3===0?25:16;
 for(let i=0;i<count;i++){
  const a=(i+Math.random()*.42)*Math.PI*2/count,speed=.72+Math.random()*.7;
  particles.push({gift,life:0,duration:reduced()?.34:.62+Math.random()*.32,
   dx:Math.cos(a)*speed,dy:Math.sin(a)*speed,r:5+Math.random()*7,spin:a});
 }
}
function sparkle(x,y,s){
 ctx.beginPath();ctx.moveTo(x,y-s);ctx.lineTo(x+s*.26,y-s*.23);ctx.lineTo(x+s*.82,y);
 ctx.lineTo(x+s*.23,y+s*.21);ctx.lineTo(x,y+s);ctx.lineTo(x-s*.26,y+s*.21);
 ctx.lineTo(x-s*.82,y);ctx.lineTo(x-s*.23,y-s*.23);ctx.closePath();ctx.fill();
}
function draw(t=0){
 if(mode==='intro'||mode==='loading')return;
 ctx.clearRect(0,0,w,h);
 if(!reduced()){
  ctx.save();ctx.fillStyle='#fff8ddac';
  for(const f of flurries){
   ctx.beginPath();ctx.arc(f.x+8*Math.sin(f.y+age*.9),(f.y+age*f.v)%h,f.r,0,Math.PI*2);ctx.fill();
  }
  ctx.restore();
 }
 const altitude=Math.min(1,camera/thick/Math.max(1,selected.notes.length-1));
 drawSky(w,h,altitude);
 const scale=Math.min(w*.211,h*.175);
 // Ease from the snowy platform to a bottom-anchored view of the last few layers.
 const follow=Math.min(1,camera/(3*thick));
 const anchor=h-(3.5-baseColors.length)*thick*scale;
 const ground=h*.896+(anchor-h*.896)*follow+camera*scale;
 const slope=.221, hoverGap=.18;
 const proj=(x,z,y)=>[w*.5+(x-z)*scale,ground+((x+z)*slope-y)*scale];
 const shadeY=ground+scale*.18;
 if(shadeY<h+50){
  ctx.save();ctx.translate(w/2,shadeY);ctx.scale(1,.32);
  const shadow=ctx.createRadialGradient(0,0,0,0,0,scale*1.48);
  shadow.addColorStop(0,'#45200ac2');shadow.addColorStop(.65,'#683b1665');shadow.addColorStop(1,'#5d361800');
  ctx.fillStyle=shadow;ctx.fillRect(-1.5*scale,-1.5*scale,3*scale,3*scale);ctx.restore();
 }
 // Share a single projected silhouette. No bevel can punch holes in a thin top.
 function slab(o,shine=0){
  const x0=o.x-o.dx/2,x1=o.x+o.dx/2,z0=o.z-o.dz/2,z1=o.z+o.dz/2;
  // Cancel perspective drift and clear the projected top face, even after cuts.
  const lift=o===moving?((o[o.axis]-o.origin)+o.dx+o.dz)*slope+hoverGap:0;
  const y=lift+(o.level+1)*thick-(o.fall||0)+(o.cameraAtCut==null?0:camera-o.cameraAtCut);
  const A=proj(x0,z0,y),B=proj(x1,z0,y),C=proj(x1,z1,y),D=proj(x0,z1,y);
  if(A[1]>h+2||C[1]+scale*thick<0)return;
  const F=proj(x1,z0,y-thick),G=proj(x1,z1,y-thick),H=proj(x0,z1,y-thick);
  const u=o.u??(1-o.dx)/2,v=o.v??(1-o.dz)/2;
  const points=[A,B,F,G,H,D];
  const radius=Math.min(scale*.05,scale*Math.min(o.dx,o.dz)*.19);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo((D[0]+A[0])/2,(D[1]+A[1])/2);
  // Quadratic fillets stay on their own edge, even at subpixel widths.
  for(let i=0;i<6;i++){
   const p=points[i];
   function toward(q){
    const k=radius/Math.max(1e-8,Math.hypot(q[0]-p[0],q[1]-p[1]));
    return [p[0]+(q[0]-p[0])*k,p[1]+(q[1]-p[1])*k];
   }
   ctx.lineTo(...toward(points[(i+5)%6]));
   ctx.quadraticCurveTo(...p,...toward(points[(i+1)%6]));
  }
  ctx.closePath();ctx.clip();
  ctx.fillStyle='#dda263';
  ctx.fillRect(D[0]-1,A[1]-1,B[0]-D[0]+2,G[1]-A[1]+2);
  function face(id,a,b,d,sx,sy,sw,sh,tint){
   const ax=b[0]-a[0],ay=b[1]-a[1],bx=d[0]-a[0],by=d[1]-a[1];
   const width=Math.hypot(ax,ay),height=Math.hypot(bx,by);
   if(width<.001||height<.001)return;
   const raw=o.raw===id,top=id==='top';
   const art=tile(raw?'endgrain':o.color,!top);
   const edge=Math.min(scale*(raw?.008:.032),width*.13,height*.13);
   ctx.save();
   ctx.transform(ax/256,ay/256,bx/256,by/256,...a);
   const inset=(length)=>Math.min(4,.40*256/(length*dpr));
   const ex=inset(width),ey=inset(height);
   const rect=[-ex,-ey,256+ex*2,256+ey*2];
   ctx.drawImage(art,256*Math.max(0,sx),256*Math.max(0,sy),256*sw,256*sh,...rect);
   ctx.fillStyle=tint;ctx.fillRect(...rect);
   if(!raw){
    function rim(vertical,length){
     const g=ctx.createLinearGradient(0,0,vertical?0:256,vertical?256:0);
     const f=Math.min(.13,edge*1.65/length);
     g.addColorStop(0,'#ffebba96');g.addColorStop(f*.4,'#fff0be40');g.addColorStop(f,'#ffecbf00');
     g.addColorStop(1-f,'#73341600');g.addColorStop(1,'#68220d68');
     ctx.fillStyle=g;ctx.fillRect(0,0,256,256);
    }
    rim(false,width);rim(true,height);
   }
   ctx.restore();
  }
  face('z1',D,C,H,u,0,o.dx,1,'#ffb65b09');
  face('x1',C,B,G,1-v-o.dz,0,o.dz,1,'#4015053e');
  face('top',A,B,D,u,v,o.dx,o.dz,'#fff3c72d');
  const highlight=Math.min(scale*.013,radius*.48);
  if(highlight>.08){
   ctx.lineCap='round';ctx.lineJoin='round';
   ctx.beginPath();ctx.moveTo(...D);ctx.lineTo(...C);ctx.lineTo(...B);
   if(shine){ctx.lineTo(...A);ctx.closePath()}
   ctx.strokeStyle=shine?'#fff8d7':'#fff0caa1';
   ctx.lineWidth=shine?Math.min(2,radius*.75):highlight;ctx.stroke();
   ctx.beginPath();ctx.moveTo(...C);ctx.lineTo(...G);
   ctx.strokeStyle='#ffe0a68f';ctx.lineWidth=highlight;ctx.stroke();
  }
  ctx.restore();
 }
 const tower=stack;
 const flying=moving&&t>=moving.appear?moving:null;
 // Negative-axis overhangs are behind the tower. Never paint them across its front.
 for(const piece of fragments)if(piece.side<0)slab(piece);
 for(let i=0;i<tower.length;i++){
  const item=tower[i];
  slab(item,i===tower.length-1?glint:0);

 }

 for(const piece of fragments)if(piece.side>0)slab(piece);
 if(flying){
  slab(flying);
  lastPose={level:flying.level,target:flying.target,time:t,position:flying[flying.axis]};
 }
 for(const f of particles){
  const u=f.life/f.duration, g=f.gift, [x,y]=proj(g.x,g.z,(g.level+.47)*thick);
  const spread=reduced()?.72:.28+1.24*(1-(1-u)**2);
  const px=x+f.dx*scale*spread;
  const py=y+f.dy*scale*.59*spread+(reduced()?0:scale*(u*u*.69-u*.79));
  ctx.save();ctx.globalAlpha=Math.min(1,(1-u)*2.2);
  ctx.shadowColor='#319ed6';ctx.shadowBlur=5;
  snowCrystal(px,py,f.r*(1-u*.3),f.spin+(reduced()?0:2*u));
  ctx.restore();
 }
}

function frame(now){
 const dt=Math.min(.07,Math.max(0,(now-lastTime)/1000));lastTime=now;
 if(!dialog.open&&!library.open&&!document.hidden){
  age+=dt;
  if(mode==='playing'){
   const t=songTime();advance(t);if(mode!=='playing'){requestAnimationFrame(frame);return}progress(t);
   const countdown=selected.intro && t<selected.intro-.01;
   const section=countdown?'预备 · '+Math.min(4,Math.ceil((selected.intro-t)/selected.beat)):
    selected.notes[Math.min(index,selected.notes.length-1)].section;
   if(section!==lastSection){
    el('section-label').textContent=selected.level?selected.level+' · '+section:section;
    el('coach').textContent=countdown?section:'';
    lastSection=section;
   }
   const target=score*thick;
   camera=reduced()?target:camera+(target-camera)*(1-Math.exp(-11*dt));
   fragments.forEach(f=>fallPiece(f,dt));
   fragments=fragments.filter(f=>f.fall<5);
   for(const f of particles)f.life+=dt;
   particles=particles.filter(f=>f.life<f.duration);
   glint=Math.max(0,glint-dt);
   if(flashTime>0&&(flashTime-=dt)<=0)el('flash').textContent='';
   draw(t);
  }
 }
 requestAnimationFrame(frame);
}
new ResizeObserver(resize).observe(stage);resize();refreshList();choose(catalog[0]);requestAnimationFrame(frame);

