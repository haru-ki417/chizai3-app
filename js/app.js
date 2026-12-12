// 画面・出題・採点・成績の保存（成績は端末の localStorage だけに置く）

// ---------- 問題をひとつの一覧にまとめる ----------
// 学科（kind "k"）と実技の小問（kind "j"）を同じ形にする。id は問題文から作るので、問題を足しても成績はずれない
function hashId(s){let h=5381;for(let i=0;i<s.length;i++)h=((h<<5)+h+s.charCodeAt(i))|0;return (h>>>0).toString(36);}
const ITEMS=[],IT={};
Q.forEach(q=>{const it={id:"k"+hashId(q.q),kind:"k",t:q.t,f:TOPIC[q.t].f,q:q.q,c:q.c,a:q.a||0,e:q.e,n:!!q.n};ITEMS.push(it);IT[it.id]=it;});
CASES.forEach((cs,ci)=>{cs.f=TOPIC[cs.t].f;cs.ids=cs.qs.map((s,si)=>{
  const t=s.t||cs.t,ox=s.k==="ox";
  const it={id:"j"+hashId(cs.s.slice(0,60)+"|"+s.q),kind:"j",t,f:TOPIC[t].f,q:s.q,c:ox?["○（適切）","×（不適切）"]:s.c,a:ox?(s.o?0:1):(s.a||0),e:s.e,ox,g:s.k==="g",ci,si};
  ITEMS.push(it);IT[it.id]=it;return it.id;});});
const KQ=ITEMS.filter(x=>x.kind==="k"),JQ=ITEMS.filter(x=>x.kind==="j");

// ---------- 保存 ----------
const KEY="chizai3_v1";
let S={};
try{const r=localStorage.getItem(KEY);if(r)S=JSON.parse(r)||{};}catch(e){}
// st: 問題ごと [正解数, 解答数]／tp: 項目ごと／srs: 復習 [段階, 次に出す日]／mk: チェックした問題／log: 直近の解答 [分野, 種類, 正誤]／mock: 模試の記録／cur: 途中の模試
function initS(){["st","tp","srs","mk"].forEach(k=>S[k]=S[k]||{});["log","mock"].forEach(k=>S[k]=S[k]||[]);}
initS();
function save(){try{localStorage.setItem(KEY,JSON.stringify(S));}catch(e){}}
const today=()=>{const d=new Date();return Math.floor((d.getTime()-d.getTimezoneOffset()*60000)/864e5);};
// 記録をブラウザーに消されにくくする（対応しているブラウザーだけ。断られても今までどおり動く）
try{if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});}catch(e){}

const $=id=>document.getElementById(id);
const pc=(a,b)=>b?Math.round(a/b*100)+"%":"—";
const sum=a=>a.reduce((x,y)=>x+y,0);
const nl=s=>String(s).replace(/\n/g,"<br>");
function shuffle(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
const KINDN={k:"学科",j:"実技"};

// 復習の間隔（日）：正解するたびに段階が上がり、間違えると今日に戻る
const IV=[0,1,3,7,14,30];
function record(q,ok){
  const inc=(o,k)=>{const v=o[k]||[0,0];v[1]++;if(ok)v[0]++;o[k]=v;};
  inc(S.tp,q.t);const first=!S.st[q.id];inc(S.st,q.id);
  const s=S.srs[q.id]||[0,0];s[0]=ok?Math.min(first?2:s[0]+1,5):0;s[1]=today()+IV[s[0]];S.srs[q.id]=s;
  S.log.push([q.f,q.kind,ok?1:0]);if(S.log.length>1000)S.log.splice(0,S.log.length-1000);
}
const dueList=()=>ITEMS.filter(q=>S.srs[q.id]&&S.srs[q.id][1]<=today());
// 範囲（全体・分野・項目・学科/実技）で絞る
const inScope=o=>q=>(o.tid?q.t===o.tid:o.fid?q.f===o.fid:true)&&(o.kind?q.kind===o.kind:true);
function lists(o){
  o=o||{};const L=ITEMS.filter(inScope(o));
  return {un:L.filter(q=>!S.st[q.id]),wr:L.filter(q=>S.srs[q.id]&&S.srs[q.id][0]===0)};
}

// ---------- チェック（復習したい問題に印を付ける） ----------
const isMarked=q=>!!S.mk[q.id];
function toggleMark(q){if(isMarked(q))delete S.mk[q.id];else S.mk[q.id]=Date.now();save();return isMarked(q);}
const markedList=o=>Object.keys(S.mk).map(id=>IT[id]).filter(q=>q&&inScope(o||{})(q));
const markBtn=(on,js)=>`<button class="mark ${on?"on":""}" onclick="${js}">${on?"★ チェック済み":"☆ チェック"}</button>`;
function markCur(b){const on=toggleMark(set[idx]);b.outerHTML=markBtn(on,"markCur(this)");}
function filterBtns(o,cls){
  const L=lists(o),a=JSON.stringify(o).replace(/"/g,"'"),u=L.un.length,w=L.wr.length,m=markedList(o).length;
  return `<button class="${cls}" onclick="start(Object.assign(${a},{mode:'un'}))" ${u?"":"disabled"}>未回答<b>${u}</b></button>
  <button class="${cls}" onclick="start(Object.assign(${a},{mode:'wrong'}))" ${w?"":"disabled"}>間違い<b>${w}</b></button>
  <button class="${cls}" onclick="start(Object.assign(${a},{mode:'mark'}))" ${m?"":"disabled"}>★チェック<b>${m}</b></button>`;
}

// 推定の正答率：学科・実技それぞれ、分野ごとの直近の正答率を模試の配分で重み付け（データのない分野は全体の正答率で補う）
const NEED=15;
function estimate(kind){
  const L=S.log.filter(x=>x[1]===kind).slice(-200);
  if(L.length<NEED)return {need:NEED-L.length};
  const all=sum(L.map(x=>x[2]))/L.length,w=kind==="k"?"m":"mj";let tot=0;
  for(const f of FIELDS){const F=L.filter(x=>x[0]===f.id).slice(-30);tot+=f[w]*(F.length>=3?sum(F.map(x=>x[2]))/F.length:all);}
  return {score:Math.round(tot/30*100)};
}
function coverage(kind){const L=kind?ITEMS.filter(q=>q.kind===kind):ITEMS;return {a:L.filter(q=>S.st[q.id]).length,n:L.length};}
function topicInfo(t){
  const kq=KQ.filter(q=>q.t===t.id),jq=JQ.filter(q=>q.t===t.id),all=kq.length+jq.length,seen=kq.concat(jq).filter(q=>S.st[q.id]).length,st=S.tp[t.id]||[0,0];
  const acc=st[1]?st[0]/st[1]:0;
  const status=!st[1]?["未着手","s0"]:acc<0.7?["要復習","s1"]:seen<all?["途中","s2"]:["仕上がり","s3"];
  return {kq:kq.length,jq:jq.length,seen,all,st,acc,status};
}
const accOf=L=>{let a=0,b=0;L.forEach(q=>{const s=S.st[q.id];if(s){a+=s[0];b+=s[1];}});return pc(a,b);};

// ---------- 学習（ホーム） ----------
function scoreBox(label,kind){
  const e=estimate(kind);
  return `<div><div class="small">${label}</div>${e.score!==undefined?`<div class="big-num ${e.score>=70?"ok":"ng"}">${e.score}<small>%</small></div>`:`<div class="big-num muted">—</div><div class="small">あと${e.need}問</div>`}</div>`;
}
function home(){
  const cv=coverage(),due=dueList().length;
  let h=`<div class="card"><p class="small" style="margin:0 0 6px">${EXAM.name}　法令基準日 ${EXAM.base}</p>
   <div class="score-row">${scoreBox("推定（学科）","k")}${scoreBox("推定（実技）","j")}
   <div><div class="small">合格ライン</div><div class="big-num">70<small>%</small></div><div class="small">学科・実技とも</div></div></div>
   <div class="meta"><span>網羅率</span><span>${cv.a} / ${cv.n}</span></div><div class="bar"><i style="width:${cv.a/cv.n*100}%"></i></div>
   <button class="big" onclick="start({mode:'review'})" ${due?"":"disabled"}>今日の復習（${due}問）</button>
   <button class="big sec" onclick="go('mockhome')">模擬試験（学科・実技 各30問・45分）</button></div>
  <div class="card"><p class="small" style="margin:0 0 8px">練習する</p>
   <div class="row"><button class="big" onclick="start({mode:'k',n:10})">学科10問</button><button class="big" onclick="start({mode:'j',n:3})">実技 事例3題</button></div>
   <div class="row"><button class="big sec" onclick="start({mode:'mix',n:10})">ミックス</button><button class="big sec" onclick="start({mode:'num',n:10})">期間・数字ドリル</button></div>
   <div class="row">${filterBtns({},"big sec cnt")}</div>
   <p class="small" style="margin:2px 0 0">「間違い」は直近の解答が不正解だった問題で、正解すると外れます。「★チェック」は問題画面で ☆ を押した問題です。</p></div>
  <p class="small" style="margin:12px 2px 8px">分野別（％は正答率）</p>`;
  FIELDS.forEach(f=>{
    const k=KQ.filter(q=>q.f===f.id),j=JQ.filter(q=>q.f===f.id);
    h+=`<div class="fbox"><div class="fname">${f.name}<small>${f.sub}</small></div><div class="row">
    <button class="fbtn" onclick="start({mode:'k',fid:'${f.id}'})">学科 ${k.length}問<b>${accOf(k)}</b></button>
    <button class="fbtn" onclick="start({mode:'j',fid:'${f.id}'})">実技 ${j.length}問<b>${accOf(j)}</b></button></div>
    <div class="row chips">${filterBtns({fid:f.id},"chip")}</div></div>`;
  });
  h+=`<button class="link" onclick="go('backup')">記録の引き継ぎ・控え</button><br><button class="link" onclick="resetAll()">成績をリセット</button><span id="rs" class="small"></span>`;
  $("home").innerHTML=h;
}
// ---------- 記録の引き継ぎ（機種変更・別のブラウザーへ／念のための控え） ----------
const toCode=o=>btoa(unescape(encodeURIComponent(JSON.stringify(o))));
const fromCode=t=>JSON.parse(decodeURIComponent(escape(atob(String(t).replace(/\s+/g,"")))));
function backup(){
  $("backup").innerHTML=`<button class="link" onclick="go('home')">← 学習へ</button>
  <div class="card"><p style="margin:0 0 6px"><b>記録の引き継ぎ・控え</b></p>
   <p class="small" style="margin:0 0 8px">成績はこの端末のブラウザーの中にだけ保存されています。「コードを作る」で出た文字列をコピーし、新しい端末のこの画面に貼り付けて「読み込む」を押すと、記録を移せます。メモアプリなどに貼っておけば、念のための控えにもなります。</p>
   <button class="big sec" id="bk">コードを作る</button>
   <textarea id="bkt" rows="4" placeholder="ここにコードが出ます／新しい端末ではここに貼り付け" autocomplete="off" autocapitalize="off" spellcheck="false"></textarea>
   <div class="row"><button class="big sec" id="cp">コピー</button><button class="big sec" id="rd">読み込む</button></div>
   <p class="small" id="bkm" style="margin:4px 0 0"></p></div>`;
  const msg=t=>$("bkm").textContent=t,rd=$("rd"),disarm=()=>{delete rd.dataset.arm;rd.textContent="読み込む";};
  $("bkt").oninput=disarm;
  $("bk").onclick=()=>{$("bkt").value=toCode(S);disarm();msg("コードを作りました。全部コピーして、新しい端末や控えに貼り付けてください。");};
  $("cp").onclick=()=>{const t=$("bkt");if(!t.value){msg("先に「コードを作る」を押してください。");return;}t.select();const done=()=>msg("コピーしました。");try{navigator.clipboard.writeText(t.value).then(done,()=>{document.execCommand("copy");done();});}catch(e){document.execCommand("copy");done();}};
  rd.onclick=()=>{
    let o;try{o=fromCode($("bkt").value);if(!o||typeof o!=="object"||!o.st||typeof o.st!=="object")throw 0;}
    catch(e){disarm();msg("コードを読み込めませんでした。途中で切れずに全部コピーできているか確かめてください。");return;}
    if(!rd.dataset.arm){rd.dataset.arm=1;rd.textContent="もう一度押すと読み込みます";
      msg(`このコードの記録（解いた問題 ${Object.keys(o.st).length}問・模擬試験 ${(o.mock||[]).length}回）で、この端末の今の記録（${Object.keys(S.st).length}問・${S.mock.length}回）を置き換えます。`);return;}
    S=o;initS();save();disarm();msg("読み込みました。");
  };
}
let confirmReset=false;
function resetAll(){
  if(!confirmReset){confirmReset=true;$("rs").textContent=" もう一度押すとすべての記録を消します";return;}
  S={};initS();save();confirmReset=false;home();
}

// ---------- 範囲チェック ----------
function topics(){
  const cv=coverage();
  let h=`<div class="card"><p style="margin:0 0 6px"><b>出題範囲チェック</b></p>
  <p class="small" style="margin:0 0 8px">項目ごとに、問題がどれだけあり、どこまで解けているかを表示します。項目をタップすると要点と練習。</p>
  <div class="meta"><span>網羅率 ${cv.a} / ${cv.n}</span><span>${Math.round(cv.a/cv.n*100)}%</span></div><div class="bar"><i style="width:${cv.a/cv.n*100}%"></i></div>
  <p class="small" style="margin:0"><span class="badge s0">未着手</span> <span class="badge s1">要復習</span>（正答率70%未満） <span class="badge s2">途中</span> <span class="badge s3">仕上がり</span></p></div>`;
  FIELDS.forEach(f=>{
    h+=`<p class="small" style="margin:14px 2px 6px"><b>${f.name}</b></p>`;
    TOPICS.filter(t=>t.f===f.id).forEach(t=>{const i=topicInfo(t);
      h+=`<button class="trow" onclick="openTopic('${t.id}')"><span class="tname">${t.name}<small>学科${i.kq}・実技${i.jq}　${i.seen}/${i.all}　正答率 ${pc(i.st[0],i.st[1])}</small></span><span class="badge ${i.status[1]}">${i.status[0]}</span></button>`;});
  });
  $("topics").innerHTML=h;
}
function openTopic(id){
  const t=TOPIC[id],i=topicInfo(t),f=FIELDS.find(x=>x.id===t.f);
  $("topic").innerHTML=`<button class="link" onclick="go('topics')">← 範囲チェックへ</button>
  <div class="card"><p class="small" style="margin:0">${f.name}</p><h2 style="margin:2px 0 4px;font-size:18px">${t.name}</h2>
  <p class="small" style="margin:0 0 8px">${t.terms}</p>
  <div class="meta"><span>解いた ${i.seen} / ${i.all}　正答率 ${pc(i.st[0],i.st[1])}</span><span class="badge ${i.status[1]}">${i.status[0]}</span></div>
  <button class="big" onclick="start({mode:'all',tid:'${id}'})">この項目をすべて解く（${i.all}問）</button>
  <div class="row">${i.kq?`<button class="big sec" onclick="start({mode:'k',tid:'${id}'})">学科 ${i.kq}問</button>`:""}${i.jq?`<button class="big sec" onclick="start({mode:'j',tid:'${id}'})">実技 ${i.jq}問</button>`:""}</div>
  <div class="row chips">${filterBtns({tid:id},"chip")}</div></div>
  <div class="card f"><h3>要点</h3>${t.n.map(x=>`<p>・${x}</p>`).join("")}</div>`;
  go("topic");
}

// ---------- 練習の出題 ----------
let set=[],idx=0,correct=0,missed=[],hits=[],last=null,backTo="home";
const rate=q=>{const s=S.st[q.id];return s?s[0]/s[1]:-1;};
function pickK(L,n){// まだ解いていない問題・正答率の低い問題を先に出す
  L=L.map(q=>[rate(q)+Math.random()*0.35,q]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);return n?L.slice(0,n):shuffle(L);
}
// 実技は事例ごとにまとめ、事例の中は設問の順に出す
function groupCases(L){
  const by={};L.forEach(q=>{const k=q.kind==="j"?"c"+q.ci:q.id;(by[k]=by[k]||[]).push(q);});
  return shuffle(Object.values(by)).flatMap(g=>g.sort((a,b)=>(a.si||0)-(b.si||0)));
}
function pickCases(o,n){// 事例を選ぶ（範囲内の小問を含む事例。未回答・正答率の低い事例を先に）
  const sc=inScope(o);
  const cs=CASES.map((c,ci)=>({ci,qs:c.ids.map(id=>IT[id]).filter(sc)})).filter(x=>x.qs.length);
  const w=x=>{const r=x.qs.map(rate);return sum(r)/r.length+Math.random()*0.35;};
  const sorted=cs.map(x=>[w(x),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1]);
  return (n?sorted.slice(0,n):shuffle(sorted)).flatMap(x=>x.qs);
}
function start(o){
  last=o;backTo=o.tid?"topic":"home";
  const sc=inScope(o);
  if(o.mode==="review")set=groupCases(shuffle(dueList()).slice(0,30));
  else if(o.mode==="mark")set=groupCases(markedList(o)).slice(0,30);
  else if(o.mode==="un"||o.mode==="wrong"){const L=lists(o);set=groupCases(o.mode==="un"?L.un:L.wr).slice(0,20);}
  else if(o.mode==="k")set=pickK(KQ.filter(sc),o.n);
  else if(o.mode==="num")set=pickK(KQ.filter(q=>q.n),o.n);
  else if(o.mode==="j")set=pickCases(o,o.n);
  else if(o.mode==="all")set=pickK(KQ.filter(sc)).concat(pickCases(o));
  else{const j=pickCases(o,1),k=pickK(KQ.filter(sc),Math.max(0,(o.n||10)-j.length));set=k.concat(j);}
  if(!set.length){go(backTo);return;}
  idx=0;correct=0;missed=[];hits=[];go("quiz");render();
}
// 実技の事例文（タップでたためる）
function caseBox(q,open){
  const cs=CASES[q.ci];
  return `<details class="case" ${open?"open":""}><summary>事例　<span class="small">設問 ${q.si+1} / ${cs.qs.length}</span></summary><div class="ctext">${nl(cs.s)}</div></details>`;
}
function choiceHtml(q,i,cls,js){return `<button class="choice ${cls}" data-i="${i}" ${js||""}>${nl(q.c[i])}</button>`;}
const orderOf=q=>q.ox?[0,1]:shuffle(q.c.map((_,i)=>i));
function render(){
  const q=set[idx],f=FIELDS.find(x=>x.id===q.f),t=TOPIC[q.t];
  let h=`<div class="meta"><span>${KINDN[q.kind]}・${f.name}</span><span>${idx+1} / ${set.length}</span></div><div class="bar"><i style="width:${idx/set.length*100}%"></i></div>
  ${q.kind==="j"?caseBox(q,true):""}
  <div class="card"><div class="mrow"><span class="small tlabel">${t.name}</span>${markBtn(isMarked(q),"markCur(this)")}</div><div class="qtext">${nl(q.q)}</div>`;
  if(q.g)h+=`<p class="small" style="margin:-6px 0 8px">【　】に入る語句を選んでください。</p>`;
  h+=`<div class="${q.ox?"oxrow":""}">${orderOf(q).map(i=>choiceHtml(q,i,"")).join("")}</div>`;
  h+=`<div id="fb"></div></div><button class="link" onclick="go(backTo)">← やめる</button>`;
  $("quiz").innerHTML=h;
  document.querySelectorAll("#quiz .choice").forEach(b=>b.onclick=()=>answer(+b.dataset.i));
  window.scrollTo(0,0);
}
function answer(i){
  const q=set[idx],ok=i===q.a;
  document.querySelectorAll("#quiz .choice").forEach(b=>{b.disabled=true;const k=+b.dataset.i;if(k===q.a)b.classList.add("ok");else if(k===i)b.classList.add("ng");});
  record(q,ok);if(ok){correct++;hits.push(q);}else missed.push(q);save();
  const due=S.srs[q.id]?S.srs[q.id][1]-today():null;
  $("fb").innerHTML=`<div class="exp ${ok?"ok":"ng"}"><b class="v">${ok?"正解":"不正解"}</b>${nl(q.e)}
  ${due!==null?`<div class="small" style="margin-top:6px">${due<=0?"今日の復習にもう一度出ます":`次の復習：${due}日後`}</div>`:""}</div>
  <button class="big" id="nx">${idx+1<set.length?"次の問題":"結果を見る"}</button>`;
  $("nx").onclick=()=>{idx++;idx<set.length?render():result();};
  $("fb").scrollIntoView({behavior:"smooth",block:"nearest"});
}
function result(){
  let h=`<div class="card"><p class="small" style="text-align:center;margin:0">結果</p><div class="score">${correct} / ${set.length}</div>
  <p style="text-align:center;margin:0 0 12px" class="small">正答率 ${Math.round(correct/set.length*100)}%</p>`;
  if(last&&last.mode==="mark"){const r=markedList(last).length;if(r)h+=`<button class="big" id="more">もう一度チェックした問題を解く（${r}問）</button>`;}
  else if(last&&(last.mode==="un"||last.mode==="wrong")){const L=lists(last),r=last.mode==="un"?L.un.length:L.wr.length;
    h+=r?`<button class="big" id="more">続けて解く（${last.mode==="un"?"未回答":"間違い"} 残り ${r}問）</button>`:`<p class="small" style="text-align:center;margin:0 0 10px">${last.mode==="un"?"未回答の問題はもうありません":"間違えた問題はもうありません"}</p>`;}
  else if(last&&["mix","num"].includes(last.mode)||last&&["k","j"].includes(last.mode)&&last.n)h+=`<button class="big" id="more">続けて解く</button>`;
  const hm=hits.filter(isMarked);
  if(last&&last.mode==="mark"&&hm.length)h+=`<button class="big sec" id="um">正解した ${hm.length} 問のチェックを外す</button>`;
  if(missed.length)h+=`<button class="big sec" id="rm">間違えた ${missed.length} 問をもう一度</button>`;
  h+=`<button class="big sec" onclick="go(backTo)">戻る</button></div>`;
  $("quiz").innerHTML=h;
  if($("more"))$("more").onclick=()=>start(Object.assign({},last));
  if(missed.length)$("rm").onclick=()=>{set=groupCases(missed);idx=0;correct=0;missed=[];hits=[];render();};
  if($("um"))$("um").onclick=function(){hm.forEach(q=>{if(isMarked(q))toggleMark(q);});this.outerHTML=`<p class="small" style="text-align:center;margin:0 0 10px">チェックを外しました（残り ${markedList(last).length}問）</p>`;};
  window.scrollTo(0,0);
}

// ---------- 模擬試験（学科・実技 各30問・45分） ----------
const MOCK_MS=45*60*1000,PASS=70;let timer=null,mockSubmitArm=false;
function mockHome(){
  const c=S.cur;
  let h=`<div class="card"><p style="margin:0 0 6px"><b>模擬試験</b></p>
  <p class="small" style="margin:0 0 10px">本番と同じく、学科は3肢択一30問・45分、実技は事例問題30問・45分。分野の配分は本番の傾向に合わせています。解答中は正誤を表示しません。それぞれ満点の70%以上が合格ラインです。</p>
  ${c?`<button class="big" onclick="mockResume()">${KINDN[c.type]}の続きから（残り ${fmtTime(c.start+MOCK_MS-Date.now())}）</button><button class="big sec" id="mnew">破棄して新しく始める</button>`:
  `<button class="big" onclick="mockStart('k')">学科の模擬試験を始める</button><button class="big" onclick="mockStart('j')">実技の模擬試験を始める</button>`}</div>`;
  ["k","j"].forEach(k=>{const H=S.mock.filter(m=>m.type===k);if(!H.length)return;
    h+=`<div class="card"><p class="small" style="margin:0 0 6px">${KINDN[k]}のこれまでの成績</p><div class="trend">${H.slice(-12).map(m=>`<i class="${m.s>=PASS?"ok":"ng"}" style="height:${Math.max(4,m.s)}%" title="${m.s}"></i>`).join("")}<span class="line70"></span></div>
    ${tblHtml(["日付","正解","時間",""],H.slice().reverse().slice(0,10).map(m=>[new Date(m.d).toLocaleDateString("ja-JP",{month:"numeric",day:"numeric"}),`<b>${m.c}</b> / ${m.n}`,fmtTime(m.sec*1000),m.s>=PASS?`<span class="badge s3">合格圏</span>`:`<span class="badge s1">あと${Math.ceil(m.n*PASS/100)-m.c}問</span>`]))}</div>`;});
  $("mockhome").innerHTML=h;
  if($("mnew"))$("mnew").onclick=function(){if(this.dataset.arm){S.cur=null;save();mockHome();}else{this.dataset.arm=1;this.textContent="もう一度押すと破棄します";}};
}
function tblHtml(head,rows){return `<table class="qt"><tr>${head.map(x=>`<th>${x}</th>`).join("")}</tr>${rows.map(r=>`<tr>${r.map(x=>`<td>${x}</td>`).join("")}</tr>`).join("")}</table>`;}
function fmtTime(ms){ms=Math.max(0,ms);const s=Math.round(ms/1000);return `${Math.floor(s/60)}:${String(s%60).padStart(2,"0")}`;}
// 実技：分野ごとの問題数に合わせて事例を選ぶ（事例はまとめて出し、足りない分だけ事例の途中までを使う）
function mockJ(){
  const out=[];
  FIELDS.forEach(f=>{
    let need=f.mj;
    for(const c of shuffle(CASES.filter(c=>c.f===f.id))){if(need<=0)break;
      const ids=c.ids.slice(0,need);out.push(...ids);need-=ids.length;}
  });
  return out;
}
function mockStart(type){
  let qs;
  if(type==="k"){qs=[];FIELDS.forEach(f=>{qs.push(...shuffle(KQ.filter(q=>q.f===f.id&&!q.n)).slice(0,f.m).map(q=>q.id));});}
  else qs=mockJ();
  S.cur={type,qs,order:qs.map(id=>orderOf(IT[id])),ans:qs.map(()=>null),flag:qs.map(()=>false),start:Date.now(),idx:0};save();
  mockResume();
}
function mockResume(){if(!S.cur)return go("mockhome");if(Date.now()-S.cur.start>=MOCK_MS)return mockFinish();go("mock");mockRender();
  clearInterval(timer);timer=setInterval(()=>{if(!S.cur){clearInterval(timer);return;}const r=S.cur.start+MOCK_MS-Date.now();const el=$("mtime");if(el){el.textContent=fmtTime(r);el.classList.toggle("warn",r<5*60*1000);}if(r<=0)mockFinish();},1000);}
function mockRender(pal){
  const M=S.cur,q=IT[M.qs[M.idx]],f=FIELDS.find(v=>v.id===q.f),done=M.ans.filter(a=>a!==null).length;mockSubmitArm=false;
  let h=`<div class="mhead"><span>${KINDN[M.type]} ${M.idx+1}/${M.qs.length}　<span class="small">解答 ${done}</span></span><span id="mtime" class="mtime">${fmtTime(M.start+MOCK_MS-Date.now())}</span></div>
  <div class="bar"><i style="width:${done/M.qs.length*100}%"></i></div>`;
  if(pal){h+=`<div class="card"><p class="small" style="margin:0 0 8px">問題の一覧（★は見直し）</p><div class="pal">${M.qs.map((_,i)=>`<button class="${M.ans[i]!==null?"done":""} ${i===M.idx?"cur":""}" onclick="mockGo(${i})">${i+1}${M.flag[i]?"★":""}</button>`).join("")}</div>
    <button class="big" id="msub">提出する（未解答 ${M.qs.length-done}問）</button><button class="big sec" onclick="mockRender()">問題に戻る</button></div>`;
    $("mock").innerHTML=h;$("msub").onclick=function(){if(mockSubmitArm)mockFinish();else{mockSubmitArm=true;this.textContent="もう一度押すと提出します";}};return;}
  if(q.kind==="j")h+=caseBox(q,true);
  h+=`<div class="card"><p class="small" style="margin:0 0 4px">${f.name}</p><div class="qtext">${nl(q.q)}</div>`;
  if(q.g)h+=`<p class="small" style="margin:-6px 0 8px">【　】に入る語句を選んでください。</p>`;
  h+=`<div class="${q.ox?"oxrow":""}">${M.order[M.idx].map(i=>choiceHtml(q,i,M.ans[M.idx]===i?"sel":"",`onclick="mockPick(${i})"`)).join("")}</div>`;
  h+=`</div><div class="row"><button class="big sec" onclick="mockGo(${M.idx-1})" ${M.idx?"":"disabled"}>← 前</button>
  <button class="big sec" onclick="mockFlag()">${M.flag[M.idx]?"★ 見直し中":"☆ 見直し"}</button>
  <button class="big sec" onclick="mockGo(${M.idx+1})" ${M.idx+1<M.qs.length?"":"disabled"}>次 →</button></div>
  <button class="big" onclick="mockRender(true)">問題の一覧・提出</button>
  <button class="link" onclick="clearInterval(timer);go('mockhome')">← 中断（時間は進みます）</button>`;
  $("mock").innerHTML=h;window.scrollTo(0,0);
}
function mockPick(i){const M=S.cur;M.ans[M.idx]=M.ans[M.idx]===i?null:i;save();mockRender();}
function mockGo(i){const M=S.cur;if(i<0||i>=M.qs.length)return;M.idx=i;save();mockRender();}
function mockFlag(){const M=S.cur;M.flag[M.idx]=!M.flag[M.idx];save();mockRender();}
let REV=[];
function mockFinish(){
  clearInterval(timer);const M=S.cur;if(!M)return;
  const sec=Math.min(MOCK_MS,Date.now()-M.start)/1000,byF={};let c=0;
  M.qs.forEach((id,i)=>{const q=IT[id],ok=M.ans[i]===q.a;if(ok)c++;record(q,ok);const v=byF[q.f]||[0,0];v[1]++;if(ok)v[0]++;byF[q.f]=v;});
  const n=M.qs.length,s=Math.round(c/n*100),need=Math.ceil(n*PASS/100);
  S.mock.push({type:M.type,d:Date.now(),s,c,n,sec:Math.round(sec),f:byF});if(S.mock.length>60)S.mock.shift();
  const R=M;S.cur=null;save();
  let h=`<div class="card"><p class="small" style="text-align:center;margin:0">${KINDN[R.type]}の模擬試験の結果</p><div class="score ${s>=PASS?"okc":"ngc"}">${c}<small> / ${n}</small></div>
  <p style="text-align:center;margin:0 0 6px">${s>=PASS?`<span class="badge s3">合格ライン到達（${need}問以上）</span>`:`<span class="badge s1">合格ライン（${need}問）まであと ${need-c}問</span>`}</p>
  <p class="small" style="text-align:center;margin:0 0 10px">正答率 ${s}%　時間 ${fmtTime(sec*1000)}</p>
  ${tblHtml(["分野","正解",""],FIELDS.filter(f=>byF[f.id]).map(f=>{const v=byF[f.id];return [f.name,`${v[0]} / ${v[1]}`,`<span class="minibar"><i style="width:${v[0]/v[1]*100}%"></i></span>`];}))}
  <button class="big" style="margin-top:10px" onclick="go('mockhome')">模試のページへ</button></div>
  <p class="small" style="margin:12px 2px 6px">見直し（タップで解説）</p>`;
  REV=R.qs.map(id=>IT[id]);
  REV.forEach((q,i)=>{const a=R.ans[i],ok=a===q.a,first=q.kind==="j"&&(i===0||REV[i-1].ci!==q.ci);
    if(first)h+=`<div class="card case-rev"><p class="small" style="margin:0 0 4px"><b>事例</b></p><div class="ctext">${nl(CASES[q.ci].s)}</div></div>`;
    h+=`<details class="rev ${ok?"ok":"ng"}"><summary>${ok?"○":"×"} ${i+1}. ${FIELDS.find(f=>f.id===q.f).name}・${TOPIC[q.t].name}</summary><div class="mrow">${markBtn(isMarked(q),`markRev(${i},this)`)}</div><div class="qtext">${nl(q.q)}</div>
    <p class="small">あなたの答え：${a===null?"未解答":nl(q.c[a])}<br>正解：<b>${nl(q.c[q.a])}</b></p><div class="exp ${ok?"ok":"ng"}">${nl(q.e)}</div></details>`;});
  $("mock").innerHTML=h;go("mock");window.scrollTo(0,0);
}
function markRev(i,b){const on=toggleMark(REV[i]);b.outerHTML=markBtn(on,`markRev(${i},this)`);}

// ---------- まとめ ----------
let stab="term";
function summary(){
  const T=[["term","期間・比較"],["cmp","まぎらわしい点"],["law","法改正・基準日"]];
  $("summary").innerHTML=`<div class="subtabs">${T.map(([k,n])=>`<button class="${k===stab?"on":""}" onclick="stab='${k}';summary()">${n}</button>`).join("")}</div>${SUMMARY[stab]}
  <button class="big sec" onclick="start({mode:'num',n:10})">期間・数字ドリル（${KQ.filter(q=>q.n).length}問から10問）</button>`;
}

// ---------- 画面切り替え ----------
const VIEWS=["home","topics","topic","mockhome","mock","summary","quiz","backup"];
const TABOF={home:"home",quiz:"home",topics:"topics",topic:"topics",mockhome:"mockhome",mock:"mockhome",summary:"summary",backup:"home"};
function go(v){
  VIEWS.forEach(x=>$(x).classList.toggle("hide",x!==v));
  document.querySelectorAll(".tab").forEach(t=>t.classList.toggle("on",t.dataset.v===TABOF[v]));
  if(v==="home")home();else if(v==="topics")topics();else if(v==="mockhome")mockHome();else if(v==="summary")summary();else if(v==="backup")backup();
  if(v!=="mock")clearInterval(timer);
  window.scrollTo(0,0);
}
document.querySelectorAll(".tab").forEach(t=>t.onclick=()=>go(t.dataset.v));
save();
go("home");
// オフライン対応（ホーム画面アプリ用）
if("serviceWorker" in navigator&&(location.protocol==="https:"||location.hostname==="localhost")){
  window.addEventListener("load",()=>{navigator.serviceWorker.register("sw.js").catch(()=>{});});
}
