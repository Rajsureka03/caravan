// Caravan assistant: team review screen. Turns student feedback into improvements that every
// student gets: verified answers (new facts with an official source) and team notes (how to explain).
(function(){
const ROOT=document.getElementById("gt-assistant-review");
if(!ROOT)return;
ROOT.classList.add("gta");
const D=window.CARAVAN_DATA||{SCHOOLS:{},SC:[]};
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const SCN=new Map((D.SC||[]).map(r=>[String(r[0]),r[1]]));
const nameOf=k=>!k?"Any school":(D.SCHOOLS[k]?D.SCHOOLS[k].name:(SCN.get(String(k))||String(k)));
const STAGE={prospective:"Applying",incoming:"Admitted",current:"On campus"};
const TOPICS=["intl_office","visa","work","admissions_ug","admissions_grad","cost","housing","dining","health","clubs","cultural_orgs","orientation_events","careers","campus_life","transport","academics"];
const when=ts=>ts?new Date(ts).toLocaleDateString("en-US",{month:"short",day:"numeric"}):"";
ROOT.innerHTML='<div class="gtr"><p class="gta-hint" id="gtr-status">Loading feedback…</p></div>';
const use=n=>(window.claude&&window.claude.use)?window.claude.use(n).catch(()=>null):Promise.resolve(null);
Promise.all([use("db"),use("user")]).then(async([db,user])=>{
  const status=ROOT.querySelector("#gtr-status");
  if(!db){status.textContent="The team review screen works in the published Caravan preview.";return;}
  const admin=user?(await user.canEdit().catch(()=>false))||(await user.isOwner().catch(()=>false)):false;
  if(!admin){status.textContent="Only the Caravan team can see students\u2019 suggestions.";return;}
  const reveal=document.getElementById(ROOT.dataset.reveal||"");if(reveal)reveal.hidden=false;
  let FB=[],GAPS=[],VER=[],NOTES="";
  const box=ROOT.querySelector(".gtr");
  box.innerHTML=`
  <div class="gtr-stats" id="gtr-stats"></div>
  <div class="gtr-cols">
    <section class="gtr-card"><h3>Students who didn’t get what they needed</h3><p class="gta-hint">Each one is waiting on a person. Add a verified answer with its official source, and every student who asks next gets it, marked “Verified by the Caravan team”.</p><div id="gtr-down"></div></section>
    <section class="gtr-card"><h3>Questions waiting for an answer from you</h3><p class="gta-hint">Caravan didn’t have these, so it told the student a person would look. Grouped by school.</p><div id="gtr-gaps"></div></section>
  </div>
  <section class="gtr-card"><h3>Bugs, ideas and general feedback</h3><p class="gta-hint">From the Feedback button in the header. Each shows the page the student was on.</p><div id="gtr-other"></div></section>
  <section class="gtr-card" id="gtr-form-card"><h3>Write a verified answer</h3>
    <div class="gtr-form">
      <label class="gta-field">School<select id="gtr-school"></select></label>
      <label class="gta-field">Topic<select id="gtr-topic">${TOPICS.map(t=>`<option value="${t}">${t.replace(/_/g," ")}</option>`).join("")}</select></label>
      <label class="gta-field">Applies to<select id="gtr-degree"><option value="all">All students</option><option value="undergrad">Undergraduates</option><option value="grad">Graduate students</option></select></label>
      <label class="gta-field gtr-wide">Short title<input type="text" id="gtr-title" maxlength="120" placeholder="e.g. Roommate matching for first-years"></label>
      <label class="gta-field gtr-wide">The verified fact (plain sentences, as the official page states it)<textarea id="gtr-text" rows="4" maxlength="1200"></textarea></label>
      <label class="gta-field gtr-wide">Official source link (the university's own page)<input type="text" id="gtr-url" placeholder="https://"></label>
      <p class="gta-hint gtr-wide" id="gtr-from"></p>
      <div class="gtr-actions gtr-wide"><button type="button" class="gta-send" id="gtr-save">Publish verified answer</button><span class="gta-hint" id="gtr-msg" role="status"></span></div>
    </div>
  </section>
  <section class="gtr-card"><h3>Guidance notes</h3><p class="gta-hint">How should Caravan explain things to your students? For example: "Explain CPT vs OPT in one simple sentence first." Notes change how answers are written, never the facts. Answers shaped by them show “Guided by a Caravan team note”.</p>
    <textarea id="gtr-notes" rows="5" maxlength="3000"></textarea>
    <div class="gtr-actions"><button type="button" class="gta-send" id="gtr-notes-save">Save guidance</button><span class="gta-hint" id="gtr-notes-msg" role="status"></span></div>
  </section>
  <section class="gtr-card"><h3>Verified answers students see now</h3><div id="gtr-ver"></div></section>`;
  const $=id=>ROOT.querySelector("#"+id);
  const schoolSel=$("gtr-school");
  schoolSel.innerHTML=Object.keys(D.SCHOOLS).map(k=>`<option value="${k}">${esc(D.SCHOOLS[k].name)}</option>`).join("");
  let fromRef=null;
  function render(){
    const all=FB.filter(f=>f.rating==="up"||f.rating==="down"), up=all.filter(f=>f.rating==="up").length, down=all.filter(f=>f.rating==="down");
    const KL={bug:"Bug",idea:"Idea",general:"General"}, other=FB.filter(f=>KL[f.rating]&&f.status==="new").sort((a,b)=>b.ts-a.ts);
    $("gtr-other").innerHTML=other.length?other.map(f=>`<article class="gtr-item"><p class="gtr-meta">${esc(KL[f.rating])} · ${esc(f.section||"")} · ${esc(STAGE[f.stage]||"")} · ${esc(when(f.ts))}${f.contact?" · OK to contact":""}</p><p><strong>${esc(f.q)}</strong></p>${f.note?`<p class="gtr-note">${esc(f.note)}</p>`:""}<div class="gtr-actions"><button type="button" data-done="${esc(f._doc)}|${esc(f.id||"")}">Mark done</button><button type="button" data-dismiss="${esc(f._doc)}|${esc(f.id||"")}">Reviewed</button></div></article>`).join(""):'<p class="gta-hint">Nothing new.</p>';
    const byStage=s=>all.filter(f=>f.stage===s).length;
    $("gtr-stats").innerHTML=[["Waiting for you",down.filter(f=>f.status==="new").length+GAPS.filter(g=>g.status==="new").length],["Found answers clear",all.length?Math.round(up/all.length*100)+"%":"–"],["Students who rated",all.length],["Verified answers live",VER.length],["Applying / Admitted / On campus",byStage("prospective")+" / "+byStage("incoming")+" / "+byStage("current")]]
      .map(([k,v])=>`<div class="gtr-stat"><b>${esc(v)}</b><span>${esc(k)}</span></div>`).join("");
    const open=down.filter(f=>f.status==="new").sort((a,b)=>b.ts-a.ts);
    $("gtr-down").innerHTML=open.length?open.map(f=>`<article class="gtr-item"><p class="gtr-meta">${esc(nameOf(f.school))} · ${esc(STAGE[f.stage]||"")} · ${esc(when(f.ts))}</p><p><strong>${esc(f.q)}</strong></p>${(f.reasons||[]).length?`<p class="gtr-tags">${f.reasons.map(r=>`<span>${esc(r)}</span>`).join("")}</p>`:""}${f.note?`<p class="gtr-note">“${esc(f.note)}”</p>`:""}<details><summary>Assistant's answer</summary><p class="gtr-ans">${esc(f.answer)}</p></details><div class="gtr-actions"><button type="button" data-fix="${esc(f._doc)}|${esc(f.id)}">Write a verified answer</button><button type="button" data-dismiss="${esc(f._doc)}|${esc(f.id)}">No change needed</button></div></article>`).join(""):'<p class="gta-hint">No one is waiting. Every flagged answer has been looked at.</p>';
    const groups={};GAPS.filter(g=>g.status==="new").forEach(g=>{(groups[g.school||""]=groups[g.school||""]||[]).push(g);});
    const keys=Object.keys(groups).sort((a,b)=>groups[b].length-groups[a].length);
    $("gtr-gaps").innerHTML=keys.length?keys.map(k=>`<article class="gtr-item"><p class="gtr-meta">${esc(nameOf(k))} · ${groups[k].length} question${groups[k].length>1?"s":""}</p><ul>${groups[k].slice(0,6).map(g=>`<li>${esc(g.q)} <span class="gtr-meta">(${esc(STAGE[g.stage]||"")})</span></li>`).join("")}</ul><div class="gtr-actions"><button type="button" data-gapfix="${esc(k)}">Write a verified answer</button><button type="button" data-gapdone="${esc(k)}">I’ve looked into these</button></div></article>`).join(""):'<p class="gta-hint">Nothing waiting. Caravan has answered every question so far.</p>';
    $("gtr-ver").innerHTML=VER.length?VER.map(v=>`<article class="gtr-item"><p class="gtr-meta">${esc(nameOf(v.school))} · ${esc((v.topic||"").replace(/_/g," "))} · added ${esc(when(v.approvedTs))}</p><p><strong>${esc(v.title)}</strong></p><p>${esc(v.text)}</p><p><a href="${esc(v.url)}" target="_blank" rel="noopener">${esc(v.url)}</a></p><div class="gtr-actions"><button type="button" data-del="${esc(v._id)}">Retire…</button></div></article>`).join(""):'<p class="gta-hint">None yet. Answers you publish appear here, and in Caravan’s answers right away.</p>';
  }
  async function setStatus(col,docId,itemId,newStatus){
    const ref=db.doc(col+"/"+docId);const snap=await ref.get();if(!snap.exists)return;
    const d=snap.data();const items=(d.items||[]).map(it=>it.id===itemId?{...it,status:newStatus}:it);
    await ref.set({...d,items});
  }
  ROOT.addEventListener("click",async e=>{
    const b=e.target.closest("button");if(!b)return;
    if(b.dataset.fix){const [doc,id]=b.dataset.fix.split("|");const f=FB.find(x=>x._doc===doc&&x.id===id);fromRef={col:"feedback",doc,id};
      if(f&&D.SCHOOLS[f.school])schoolSel.value=f.school;$("gtr-title").value="";$("gtr-text").value="";$("gtr-url").value="";
      $("gtr-from").textContent=f?"Fixing: “"+f.q+"”":"";$("gtr-form-card").scrollIntoView({behavior:"smooth",block:"start"});$("gtr-title").focus();}
    if(b.dataset.dismiss){const [doc,id]=b.dataset.dismiss.split("|");await setStatus("feedback",doc,id,"dismissed");}
    if(b.dataset.done){const [doc,id]=b.dataset.done.split("|");await setStatus("feedback",doc,id,"fixed");}
    if(b.dataset.gapfix!=null){const k=b.dataset.gapfix;if(D.SCHOOLS[k])schoolSel.value=k;fromRef={gapSchool:k};$("gtr-from").textContent="Answering unanswered questions for "+nameOf(k);$("gtr-form-card").scrollIntoView({behavior:"smooth",block:"start"});$("gtr-title").focus();}
    if(b.dataset.gapdone!=null){const k=b.dataset.gapdone;for(const g of GAPS.filter(g=>(g.school||"")===k&&g.status==="new"))await setStatus("gaps",g._doc,g.id,"researched");}
    if(b.dataset.del){if(!window.confirm("Retire this verified answer? Students stop seeing it right away."))return;await db.doc("verified/"+b.dataset.del).delete();}
    if(b.id==="gtr-save"){
      const msg=$("gtr-msg"),title=$("gtr-title").value.trim(),text=$("gtr-text").value.trim(),url=$("gtr-url").value.trim();
      if(!title||!text){msg.textContent="Add a title and the verified fact.";return;}
      if(!/^https:\/\/[^\s]+\.[a-z]{2,}/i.test(url)){msg.textContent="Add the official source link, starting with https://";return;}
      const prevRef=fromRef;const added=await db.collection("verified").add({school:schoolSel.value,topic:$("gtr-topic").value,degree:$("gtr-degree").value,title,text,url,approvedTs:Date.now(),tags:[]});
      if(fromRef&&fromRef.col)await setStatus(fromRef.col,fromRef.doc,fromRef.id,"fixed");
      if(fromRef&&fromRef.gapSchool!=null)for(const g of GAPS.filter(g=>(g.school||"")===fromRef.gapSchool&&g.status==="new"))await setStatus("gaps",g._doc,g.id,"researched");
      fromRef=null;$("gtr-from").textContent="";$("gtr-title").value="";$("gtr-text").value="";$("gtr-url").value="";
      msg.textContent="Published to "+nameOf(schoolSel.value)+" students. Answers that use it now show \u201cVerified by the Caravan team\u201d. ";
      const undo=document.createElement("button");undo.type="button";undo.textContent="Undo";undo.addEventListener("click",async()=>{try{await added.delete();if(prevRef&&prevRef.col)await setStatus(prevRef.col,prevRef.doc,prevRef.id,"new");msg.textContent="Undone. Students won\u2019t see that answer.";}catch(e){msg.textContent="Couldn\u2019t undo. Use Retire below.";}});msg.appendChild(undo);
      setTimeout(()=>{if(undo.isConnected)undo.remove();},30000);
    }
    if(b.id==="gtr-notes-save"){await db.doc("settings/assistant").set({notes:$("gtr-notes").value.slice(0,3000),updated:Date.now()});$("gtr-notes-msg").textContent="Saved. Caravan follows this guidance from the next answer it writes.";}
  });
  const flat=(snap)=>snap.docs.flatMap(d=>((d.data()||{}).items||[]).map(it=>({...it,_doc:d.id})));
  db.collection("feedback").onSnapshot(s=>{FB=flat(s);render();},()=>{});
  db.collection("gaps").onSnapshot(s=>{GAPS=flat(s);render();},()=>{});
  db.collection("verified").onSnapshot(s=>{VER=s.docs.map(d=>({...d.data(),_id:d.id})).sort((a,b)=>(b.approvedTs||0)-(a.approvedTs||0));render();},()=>{});
  db.doc("settings/assistant").get().then(s=>{NOTES=s.exists?(s.data().notes||""):"";$("gtr-notes").value=NOTES;}).catch(()=>{});
  render();
});
})();
