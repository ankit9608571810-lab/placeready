const $=s=>document.querySelector(s);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const BR=['CSE','IT','ECE','EEE','MECH'],TOPICS=['Arrays','Strings','Trees','Graphs','DP','Recursion','SQL','Other'];
let user=null,tab='dash',openCo=null;
async function api(m,u,b){
 const r=await fetch('/api'+u,{method:m,headers:b?{'content-type':'application/json'}:{},body:b?JSON.stringify(b):undefined});
 const j=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(j.error||'Request failed. Try again.'),{status:r.status});return j}
const say=(m,bad)=>{const e=$('#msg');if(e){e.textContent=m;e.className=bad?'bad':'ok'}};
const fail=e=>{if(e.status===401){user=null;authView()}else say(e.message,true)};
const act=(fn)=>async(...a)=>{try{await fn(...a)}catch(e){fail(e)}};
const day=s=>String(s).slice(0,10);
const fmt=s=>new Date(s).toLocaleString('en',{dateStyle:'medium',timeStyle:'short'});

function authView(mode='login'){
 const su=mode==='signup';
 $('#app').innerHTML=`<div class="auth panel"><h1><span class="logo"><i>Place</i>Ready</span></h1>
 <p class="mut">Track practice, see what each company asks, and schedule mock interviews.</p>
 <form id="af">${su?'<label>Full name<input id="n" required></label>':''}
 <label>Email<input id="e" type="email" required autocomplete="email"></label>
 <label>Password (8+ characters)<input id="p" type="password" minlength="8" required autocomplete="${su?'new-password':'current-password'}"></label>
 ${su?`<label style="flex-direction:row;align-items:center;gap:8px"><input id="adm" type="checkbox"> Admin account</label><div id="stu-fields" class="cols"><label>Branch<select id="b">${BR.map(x=>`<option>${x}</option>`).join('')}</select></label>
 <label>CGPA<input id="g" type="number" step="0.01" min="0" max="10" value="7.5" required></label>
 <label>Active backlogs<input id="k" type="number" min="0" value="0" required></label></div>`:''}
 <div class="err" id="er" role="alert"></div>
 <button class="btn" id="go">${su?'Create account':'Log in'}</button>
 <button class="btn ghost" type="button" id="sw">${su?'I already have an account':'Create an account'}</button></form></div>`;
 $('#sw').onclick=()=>authView(su?'login':'signup');if(su)$('#adm').onchange=e=>{const s=!e.target.checked;$('#stu-fields').style.display=s?'':'none';$('#g').required=s;$('#k').required=s;};
 $('#af').addEventListener('submit',e=>{e.preventDefault();$('#go').click()});
 $('#go').onclick=async()=>{if(!$('#af').reportValidity())return;
  const body={email:$('#e').value,password:$('#p').value};
  if(su){const isAdm=$('#adm')?.checked;Object.assign(body,isAdm?{name:$('#n').value}:{name:$('#n').value,branch:$('#b').value,cgpa:+$('#g').value,backlogs:+$('#k').value});}
  try{user=await api('POST','/auth/'+mode,body);tab='dash';render()}catch(e){$('#er').textContent=e.message}}}

const views={dash,code,co,mock,batch,me};

function render(){
 const tabs=[
  ['dash','Dashboard'],
  ...(user.role==='student'?[['code','Coding']]:[]),
  ['co','Companies'],
  ['mock','Mock interviews'],
  ...(user.role==='admin'?[['batch','Batch']]:[]),
  ['me','Profile']
 ];

 $('#app').innerHTML=`<header class="top"><span class="logo"><i>Place</i>Ready</span><span><span class="mut">${esc(user.name)}</span> <button class="btn ghost sm" id="lo">Log out</button></span></header>
 <nav role="tablist">${tabs.map(([k,l])=>`<button role="tab" aria-selected="${tab===k}" data-t="${k}">${l}</button>`).join('')}</nav><div id="msg" role="status"></div><main id="v"></main>`;
 document.querySelectorAll('nav button').forEach(b=>b.onclick=()=>{tab=b.dataset.t;render()});
 $('#lo').onclick=act(async()=>{await api('POST','/auth/logout',{});user=null;authView()});
 views[tab]().catch(fail)}

function streak(pr){const s=new Set(pr.map(p=>day(p.solved_on)));let n=0,d=new Date();
 const k=()=>d.toISOString().slice(0,10);if(!s.has(k()))d.setDate(d.getDate()-1);
 while(s.has(k())){n++;d.setDate(d.getDate()-1)}return n}
function weekChart(w){const m=Math.max(3,...w.map(x=>x.n));
 return `<svg viewBox="0 0 320 130" width="100%" role="img" aria-label="Problems solved in the last 7 days">${w.map((x,i)=>{const h=x.n/m*85;
 return `<rect x="${i*45+8}" y="${100-h}" width="30" height="${h}" rx="3" fill="var(--hi)" stroke="var(--ink)" stroke-width="1.5"/><text x="${i*45+23}" y="116" text-anchor="middle">${new Date(day(x.day)+'T12:00').toLocaleDateString('en',{weekday:'short'})}</text><text x="${i*45+23}" y="${94-h}" text-anchor="middle">${x.n||''}</text>`}).join('')}</svg>`}
const pct=p=>p==null?'<span class="mut">No questions added yet</span>':`<div class="bar" style="flex:1;min-width:90px"><i style="width:${p}%"></i></div><b>${p}%</b>`;

async function dash(){

 if(user.role==='admin'){
  const events=await api('GET','/interviews');
  const upcoming=events
   .filter(ev=>new Date(ev.scheduled_at)>new Date())
.sort((a,b)=>new Date(a.scheduled_at)-new Date(b.scheduled_at))
.slice(0,3);

  $('#v').innerHTML=`<div class="panel">
   <h2>Welcome, ${esc(user.name.split(' ')[0])}</h2>
   <p class="mut">Manage companies, mock interviews and student performance.</p>
  </div>
  <div class="panel">
   <h3>Upcoming scheduled interviews</h3>
   ${upcoming.map(x=>`
    <div class="row">
     <div>
      <b>${esc(x.type)}${x.company?' · '+esc(x.company):''}</b>
      <div class="mut">${esc(x.interviewer)} · ${fmt(x.scheduled_at)}</div>
      <div class="mut">Assigned students: ${x.students.length}</div>
     </div>
    </div>
   `).join('')||'<p class="mut">Nothing scheduled.</p>'}
  </div>`;
  return;
 }

 const mk=await api('GET','/mocks');
 const up=mk.filter(m=>!m.done&&new Date(m.scheduled_at)>new Date()).slice(0,3);

 const[a,rd,pr]=await Promise.all([
  api('GET','/analytics/me'),
  api('GET','/readiness'),
  api('GET','/problems')
 ]);

 $('#v').innerHTML=`<div class="panel"><h2>Hi ${esc(user.name.split(' ')[0])}, here’s where you stand</h2>
 <div class="grid"><div class="stat"><b>${a.total}</b><span>problems solved</span></div><div class="stat"><b>${streak(pr)}</b><span>day streak</span></div>
 <div class="stat"><b>${a.hard}</b><span>hard problems</span></div><div class="stat"><b>${a.mocks.avg_score??'–'}</b><span>average mock score /10</span></div></div></div>
 <div class="panel"><h3>Readiness by company</h3><p class="mut">Share of each company’s asked problems you have solved, weighted by how often they’re asked.</p>
 ${rd.map(c=>`<div class="row"><span style="min-width:140px"><b>${esc(c.name)}</b><br><span class="mut">${c.solved}/${c.asked} solved · drive ${day(c.drive_date)}</span></span>${pct(c.coverage_pct)}</div>`).join('')||'<p class="mut">No companies yet.</p>'}</div>
 <div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(280px,1fr))"><div class="panel"><h3>Last 7 days</h3>${weekChart(a.week)}</div>
 <div class="panel"><h3>Next mock interviews</h3>${up.map(x=>`<div class="row"><span>${esc(x.type)}${x.company?' · '+esc(x.company):''}</span><span class="mut">${fmt(x.scheduled_at)}</span></div>`).join('')||'<p class="mut">Nothing scheduled. Book one in the Mock interviews tab.</p>'}</div></div>`;
}

async function code(){
 const[pr,a]=await Promise.all([api('GET','/problems'),api('GET','/analytics/me')]);
 const mx=Math.max(5,...a.topics.map(t=>t.n));
 $('#v').innerHTML=`<div class="panel"><h2>LeetCode sync</h2><p class="mut">Imports your recent accepted problems (up to 20 per sync) and re-checks hourly. Your LeetCode profile must be public.</p>
 <div class="row" style="border:0"><input id="lu" placeholder="LeetCode username" style="max-width:240px" value="${esc(user.leetcode_username||'')}"><button class="btn" id="sync">Save and sync</button></div></div>
 <div class="panel"><h3>Log a problem manually</h3><form id="f" class="cols" style="margin-top:10px"><label>Problem<input id="t" required></label>
 <label>Topic<select id="tp">${TOPICS.map(x=>`<option>${x}</option>`).join('')}</select></label>
 <label>Difficulty<select id="d"><option>Easy</option><option>Medium</option><option>Hard</option></select></label>
 <label>Date<input id="dt" type="date" value="${new Date().toISOString().slice(0,10)}"></label></form><button class="btn" id="add">Log problem</button></div>
 <div class="panel"><h3>Progress by topic</h3>${a.topics.map(t=>`<div class="row"><span style="width:90px">${esc(t.topic)}</span><div class="bar" style="flex:1"><i style="width:${t.n/mx*100}%"></i></div><b>${t.n}</b></div>`).join('')||'<p class="mut">Nothing yet. Sync LeetCode or log your first problem.</p>'}</div>
 <div class="panel"><h3>Recent</h3>${pr.slice(0,15).map(x=>`<div class="row"><span>${esc(x.title)} <span class="mut">${esc(x.topic)}</span></span><span><span class="tag ${x.difficulty==='Easy'?'ok':x.difficulty==='Hard'?'bad':'warn'}">${x.difficulty}</span> <span class="mut">${day(x.solved_on)}</span> <button class="btn ghost sm" data-del="${x.id}" aria-label="Remove ${esc(x.title)}">Remove</button></span></div>`).join('')||'<p class="mut">No problems logged yet.</p>'}</div>`;
 $('#sync').onclick=act(async()=>{say('Syncing…');await api('PATCH','/me/leetcode',{username:$('#lu').value});
  const r=await api('POST','/leetcode/sync',{});user.leetcode_username=$('#lu').value.trim();await code();say(`Synced. ${r.added} new problem${r.added===1?'':'s'} added.`)});
 $('#add').onclick=act(async()=>{if(!$('#f').reportValidity())return;await api('POST','/problems',{title:$('#t').value,topic:$('#tp').value,difficulty:$('#d').value,solved_on:$('#dt').value});code()});
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=act(async()=>{await api('DELETE','/problems/'+b.dataset.del);code()}))}

async function co(){
 const adm=user.role==='admin';
 const[cs,det]=await Promise.all([api('GET','/companies'),openCo?api('GET',`/companies/${openCo}/readiness`):null]);
 $('#v').innerHTML=`<div class="panel"><h2>Companies</h2><p class="mut">Eligibility is checked against your profile: ${esc(user.branch)}, CGPA ${user.cgpa}, ${user.backlogs} active backlogs.</p>
 ${cs.map(c=>`<div class="row" style="align-items:flex-start"><div style="flex:1;min-width:220px"><h3>${esc(c.name)} <span class="mut">· ${esc(c.role)}</span></h3>
 <div class="mut">${c.package_lpa} LPA · min CGPA ${c.min_cgpa} · max ${c.max_backlogs} backlogs · ${c.branches.map(esc).join(', ')} · drive ${day(c.drive_date)}</div>
 ${c.reasons.map(r=>`<div class="bad" style="font-size:.88rem">${esc(r)}</div>`).join('')}
 <button class="btn ghost sm" data-open="${c.id}" style="margin-top:6px">${openCo==c.id?'Hide prep plan':'Prep plan'}</button>
 ${adm?` <button class="btn ghost sm" data-rm="${c.id}">Remove company</button>`:''}
 ${openCo==c.id&&det?plan(c,det,adm):''}</div><span class="tag ${c.eligible?'ok':'bad'}">${c.eligible?'Eligible':'Not eligible'}</span></div>`).join('')||'<p class="mut">No companies yet.</p>'}</div>
 ${adm?`<div class="panel"><h3>Add a company</h3><form id="cf" class="cols" style="margin-top:10px"><label>Company<input id="cn" required></label><label>Role<input id="cr" required></label>
 <label>Package (LPA)<input id="cp" type="number" min="0" step="0.1" required></label><label>Min CGPA<input id="cg" type="number" min="0" max="10" step="0.1" required></label>
 <label>Max backlogs<input id="cb" type="number" min="0" value="0" required></label><label>Drive date<input id="cd" type="date" required></label></form>
 <label>Eligible branches (comma separated)<input id="cbr" value="CSE, IT"></label><button class="btn" id="ac">Add company</button></div>`:''}`;
 document.querySelectorAll('[data-open]').forEach(b=>b.onclick=act(async()=>{openCo=openCo==b.dataset.open?null:b.dataset.open;await co()}));
 document.querySelectorAll('[data-rm]').forEach(b=>b.onclick=act(async()=>{if(!confirm('Remove this company and its questions?'))return;await api('DELETE','/companies/'+b.dataset.rm);openCo=null;co()}));
 document.querySelectorAll('[data-rq]').forEach(b=>b.onclick=act(async()=>{await api('DELETE',`/companies/${openCo}/problems/${b.dataset.rq}`);co()}));
 const aq=$('#aq');if(aq)aq.onclick=act(async()=>{
  const items=$('#qt').value.split('\n').map(l=>l.trim()).filter(Boolean).map(l=>{const[slug,topic,difficulty,frequency,...t]=l.split(',').map(x=>x.trim());return{slug,topic,difficulty,frequency:+frequency||1,title:t.join(', ')}});
  if(!items.length)return say('Add at least one line.',true);await api('POST',`/companies/${openCo}/problems`,items);co();say('Questions saved.')});
 const ac=$('#ac');if(ac)ac.onclick=act(async()=>{if(!$('#cf').reportValidity())return;
  await api('POST','/companies',{name:$('#cn').value,role:$('#cr').value,package_lpa:+$('#cp').value,min_cgpa:+$('#cg').value,max_backlogs:+$('#cb').value,drive_date:$('#cd').value,branches:$('#cbr').value.split(',').map(x=>x.trim().toUpperCase()).filter(Boolean)});co()})}
function plan(c,d,adm){
 const t=Object.entries(d.topics);
 return `<div style="margin-top:10px;border-left:5px solid var(--hi);padding-left:12px"><h3>Your coverage: ${d.coverage_pct==null?'no questions recorded yet':d.coverage_pct+'%'}</h3>
 <p class="mut">${d.solved} of ${d.asked} asked problems solved.</p>
 ${t.map(([k,v])=>`<div class="row"><span>${esc(k)}</span><span class="${v.solved===v.asked?'ok':'warn'}">${v.solved}/${v.asked} solved</span></div>`).join('')}
 ${d.next_up.length?`<h3 style="margin-top:10px">Solve next</h3>${d.next_up.map(p=>`<div class="row"><a href="https://leetcode.com/problems/${esc(p.slug)}/" target="_blank" rel="noopener">${esc(p.title)}</a><span class="mut">${esc(p.topic)} · ${p.difficulty} · asked ${p.frequency}×</span></div>`).join('')}`:d.asked?'<p class="ok">You’ve solved every recorded question for this company.</p>':''}
 ${adm?`<h3 style="margin-top:10px">Manage questions</h3>${d.problems.map(p=>`<div class="row"><span>${esc(p.title)} <span class="mut">${esc(p.slug)}</span></span><button class="btn ghost sm" data-rq="${esc(p.slug)}" aria-label="Remove ${esc(p.title)}">Remove</button></div>`).join('')}
 <label style="margin-top:10px">Add questions, one per line: slug, topic, difficulty, times asked, title<textarea id="qt" placeholder="two-sum, Arrays, Easy, 3, Two Sum"></textarea></label><button class="btn" id="aq">Save questions</button>`:''}</div>`}


let interviewSection = 'schedule';
let editingInterview = null;


async function assessmentAdmin(students){
 const box=$('#assessmentWorkspace');
 if(!box)return;

 const localDate=d=>{
  const x=new Date(d.getTime()-d.getTimezoneOffset()*60000);
  return x.toISOString().slice(0,16);
 };

 const now=new Date();
 const start=new Date(now.getTime()+5*60000);
 const deadline=new Date(now.getTime()+24*60*60000);

 const load=async()=>{
  const assessments=await api('GET','/assessments');
  box.innerHTML=`
   <h3>Create Assessment</h3>
   <form id="assessmentForm">
    <label>Assessment title</label>
    <input name="title" required minlength="3" maxlength="150" placeholder="e.g. JavaScript Technical Test">
    <label>Description</label>
    <textarea name="description" maxlength="2000"></textarea>

    <div class="grid">
     <div><label>Start date and time</label><input name="starts_at" type="datetime-local" value="${localDate(start)}" required></div>
     <div><label>Deadline</label><input name="deadline_at" type="datetime-local" value="${localDate(deadline)}" required></div>
    </div>

    <div class="grid">
     <div><label>Time limit (minutes)</label><input name="time_limit_minutes" type="number" min="1" max="240" value="60" required></div>
     <div><label>Status</label><select name="status"><option value="Draft">Save as Draft</option><option value="Published">Publish Now</option></select></div>
    </div>

    <label>Assign assessment to</label>
    <select name="target" id="assessmentTarget">
     <option value="all">All students</option>
     <option value="selected">Selected students</option>
     <option value="top">Top performers</option>
    </select>

    <div id="assessmentStudentPicker" style="display:none;max-height:180px;overflow:auto">
     ${students.map(st=>`<label class="row"><input type="checkbox" name="studentIds" value="${st.id}"> ${esc(st.name)} · ${esc(st.email)}</label>`).join('')}
    </div>
    <div id="assessmentTopLimit" style="display:none">
     <label>Number of top students</label>
     <input name="topLimit" type="number" min="1" max="500" value="10">
    </div>

    <hr>
    <h3>Questions</h3>
    <div id="assessmentQuestions">
     ${questionRow(1)}
    </div>
    <button type="button" class="btn ghost" id="addAssessmentQuestion">+ Add Question</button>
    <br><br>
    <button class="btn" type="submit">Save Assessment</button>
    <p id="assessmentMessage" class="mut"></p>
   </form>

   <hr>
   <h3>Existing Assessments</h3>
   <div id="assessmentList">
    ${assessments.map(a=>`
     <div class="panel">
      <b>${esc(a.title)}</b>
      <span class="tag">${esc(a.status)}</span>
      <p class="mut">${a.question_count} questions · ${a.assigned_count} assigned · ${a.submitted_count} submitted</p>
      <p class="mut">Deadline: ${esc(a.deadline_at)}</p>
      ${a.status==='Draft'?`<button type="button" class="btn sm" data-publish-assessment="${a.id}">Publish</button>`:''}
      <button type="button" class="btn sm" data-view-results="${a.id}">View Results</button>
     </div>`).join('')||'<p class="mut">No assessments created yet.</p>'}
   </div>`;
 };

 function questionRow(n){
  return `<div class="panel assessment-question" data-question="${n}">
   <h4>Question ${n}</h4>
   <label>Question type</label>
   <select class="aq-type">
    <option>MCQ</option><option>Coding</option><option>Technical</option><option>HR</option>
   </select>
   <label>Question</label>
   <textarea class="aq-text" required maxlength="5000"></textarea>
   <label>Marks</label>
   <input class="aq-marks" type="number" min="0.01" step="0.01" value="1" required>
   <div class="aq-mcq">
    <label>Options (one option per line)</label>
    <textarea class="aq-options" placeholder="Option A&#10;Option B&#10;Option C&#10;Option D"></textarea>
    <label>Correct option (write the exact option text)</label>
    <input class="aq-correct" type="text">
   </div>
   <button type="button" class="btn ghost sm aq-remove">Remove question</button>
  </div>`;
 }


 async function showAssessmentResults(id){
  box.dataset.resultsAssessment=id;
  try{
   const data=await api('GET',`/assessments/${id}/results`);
   const {assessment,students,answers}=data;

   box.innerHTML=`
    <div class="row">
     <div>
      <h3>${esc(assessment.title)} — Results</h3>
      <p class="mut">${students.length} assigned students</p>
     </div>
     <button type="button" class="btn ghost" data-back-assessments>Back</button>
    </div>

    ${students.map(st=>{
     const studentAnswers=answers.filter(a=>Number(a.assignment_id)===Number(st.assignment_id));
     const total=Number(st.auto_score||0)+Number(st.manual_score||0);
     const pending=studentAnswers.filter(a=>a.type!=='MCQ'&&a.marks_awarded===null).length;

     return `
      <div class="panel">
       <h3>${esc(st.name)}</h3>
       <p class="mut">${esc(st.email)} · ${esc(st.branch||'')}</p>
       <p>Status: <span class="tag">${esc(st.status)}</span></p>
       <p class="mut">Submitted: ${st.submitted_at?fmt(st.submitted_at):'Not submitted'}</p>

       <div class="grid">
        <div class="stat"><b>${Number(st.auto_score||0)}</b><span>MCQ score</span></div>
        <div class="stat"><b>${Number(st.manual_score||0)}</b><span>Manual score</span></div>
        <div class="stat"><b>${total}</b><span>Total score</span></div>
       </div>

       ${st.status==='Submitted'?
        `<p class="mut">${pending} written questions awaiting grading.</p>`:
        '<p class="mut">Student has not submitted this assessment yet.</p>'}

       ${studentAnswers.map(a=>`
        <div class="panel">
         <h4>Question ${a.question_order} · ${esc(a.type)}</h4>
         <p>${esc(a.question)}</p>
         <p><b>Student answer:</b></p>
         <div style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(a.answer??'No answer submitted')}</div>
         <p class="mut">Maximum marks: ${Number(a.maximum_marks)}</p>

         ${a.type==='MCQ'?`
          <p>Selected option: ${esc(a.answer||'Not answered')}</p>
          <p>Correct option: ${esc(a.correct_option||'')}</p>
          <p class="ok">Automatically awarded: ${Number(a.marks_awarded||0)} marks</p>
         `:`
          <div class="grade-answer">
           <label>Marks awarded</label>
           <input class="grade-marks" type="number"
            min="0" max="${Number(a.maximum_marks)}" step="0.01"
            value="${a.marks_awarded===null?'':Number(a.marks_awarded)}"
            ${st.status!=='Submitted'?'disabled':''}>

           <label>Feedback</label>
           <textarea class="grade-feedback" maxlength="2000"
            ${st.status!=='Submitted'?'disabled':''}>${esc(a.feedback||'')}</textarea>

           ${st.status==='Submitted'?`
            <button type="button" class="btn sm"
             data-grade-answer="${a.answer_id}">Save Grade</button>
           `:''}
          </div>
         `}
        </div>
       `).join('')||'<p class="mut">No answers submitted yet.</p>'}
      </div>
     `;
    }).join('')}
   `;
  }catch(err){
   fail(err);
  }
 }


 await load();

 box.onchange=e=>{
  if(e.target.id==='assessmentTarget'){
   $('#assessmentStudentPicker').style.display=e.target.value==='selected'?'block':'none';
   $('#assessmentTopLimit').style.display=e.target.value==='top'?'block':'none';
  }
  if(e.target.classList.contains('aq-type')){
   const row=e.target.closest('.assessment-question');
   row.querySelector('.aq-mcq').style.display=e.target.value==='MCQ'?'block':'none';
  }
 };

 box.onclick=e=>{
  const resultsButton=e.target.closest('[data-view-results]');
  if(resultsButton){
   showAssessmentResults(Number(resultsButton.dataset.viewResults));
   return;
  }

  if(e.target.closest('[data-back-assessments]')){
   load();
   return;
  }

  const gradeButton=e.target.closest('[data-grade-answer]');
  if(gradeButton){
   const answerId=Number(gradeButton.dataset.gradeAnswer);
   const row=gradeButton.closest('.grade-answer');
   const marks=Number(row.querySelector('.grade-marks').value);
   const feedback=row.querySelector('.grade-feedback').value;

   if(row.querySelector('.grade-marks').value.trim()===''||
      !Number.isFinite(marks)||marks<0||
      marks>Number(row.querySelector('.grade-marks').max)){
    say('Enter valid marks within the maximum allowed.',true);
    return;
   }

   gradeButton.disabled=true;
   (async()=>{
    try{
     await api('PATCH',`/assessments/${box.dataset.resultsAssessment}/answers/${answerId}/grade`,{
      marks_awarded:marks,
      feedback
     });
     say('Grade saved successfully.');
     await showAssessmentResults(Number(box.dataset.resultsAssessment));
    }catch(err){
     gradeButton.disabled=false;
     fail(err);
    }
   })();
   return;
  }

  const publishButton=e.target.closest('[data-publish-assessment]');
  if(publishButton){
   const id=publishButton.dataset.publishAssessment;
   if(!confirm('Publish this assessment? Assigned students will be able to see it.'))return;
   publishButton.disabled=true;
   (async()=>{
    try{
     await api('PATCH',`/assessments/${id}/publish`,{});
     await load();
     say('Assessment published successfully.');
    }catch(err){
     publishButton.disabled=false;
     say(err.message,true);
    }
   })();
   return;
  }

  if(e.target.id==='addAssessmentQuestion'){
   const list=$('#assessmentQuestions');
   const n=list.querySelectorAll('.assessment-question').length+1;
   list.insertAdjacentHTML('beforeend',questionRow(n));
  }
  if(e.target.classList.contains('aq-remove')){
   const list=$('#assessmentQuestions');
   if(list.querySelectorAll('.assessment-question').length>1){
    e.target.closest('.assessment-question').remove();
   }
  }
 };

 box.onsubmit=async e=>{
  if(e.target.id!=='assessmentForm')return;
  e.preventDefault();

  const form=e.target;
  const message=$('#assessmentMessage');
  const questions=[...form.querySelectorAll('.assessment-question')].map(row=>{
   const type=row.querySelector('.aq-type').value;
   const question={
    type,
    question:row.querySelector('.aq-text').value.trim(),
    marks:Number(row.querySelector('.aq-marks').value)
   };
   if(type==='MCQ'){
    const optionTexts=row.querySelector('.aq-options').value.split('\n').map(x=>x.trim()).filter(Boolean);
    question.options=optionTexts.map((text,index)=>({key:String.fromCharCode(65+index),text}));
    const correctText=row.querySelector('.aq-correct').value.trim();
    question.correct_option=question.options.find(option=>option.text===correctText)?.key||'';
   }
   return question;
  });

  const target=form.elements.target.value;
  const payload={
   title:form.elements.title.value.trim(),
   description:form.elements.description.value.trim(),
   starts_at:new Date(form.elements.starts_at.value).toISOString(),
   deadline_at:new Date(form.elements.deadline_at.value).toISOString(),
   time_limit_minutes:Number(form.elements.time_limit_minutes.value),
   status:form.elements.status.value,
   target,
   questions
  };

  if(target==='selected'){
   payload.studentIds=[...form.querySelectorAll('input[name="studentIds"]:checked')].map(x=>Number(x.value));
   if(!payload.studentIds.length){
    message.textContent='Select at least one student.';
    return;
   }
  }
  if(target==='top')payload.topLimit=Number(form.elements.topLimit.value);

  if(questions.some(q=>!q.question||!Number.isFinite(q.marks)||q.marks<=0)){
   message.textContent='Check every question and its marks.';
   return;
  }
  if(questions.some(q=>q.type==='MCQ'&&(q.options.length<2||q.options.length>6||!q.correct_option))){
   message.textContent='Each MCQ needs 2 to 6 options and a correct option matching one of them.';
   return;
  }
  if(new Date(payload.deadline_at)<=new Date(payload.starts_at)){
   message.textContent='Deadline must be after the start time.';
   return;
  }

  try{
   message.textContent='Saving assessment...';
   await api('POST','/assessments',payload);
   await load();
   say('Assessment saved successfully.');
  }catch(err){
   message.textContent=err.message;
  }
 };
}


let assessmentTimer = null;

async function openAssessment(id) {
 try {
  const attempt = await api('POST', `/assessments/${id}/start`, {});
  const {assessment, assignment, questions} = attempt;

  if (assessmentTimer) clearInterval(assessmentTimer);

  $('#v').innerHTML = `
   <div class="panel">
    <h2>${esc(assessment.title)}</h2>
    <p class="mut">${esc(assessment.description || '')}</p>
    <p>Time remaining: <b id="assessmentTimer">Loading...</b></p>
    <p class="mut">Deadline: ${fmt(assessment.deadline_at)}</p>
   </div>
   <form id="assessmentAnswerForm">
    ${questions.map((q,i)=>`
     <div class="panel">
      <h3>Question ${i+1} · ${esc(q.type)} · ${q.marks} marks</h3>
      <p>${esc(q.question)}</p>
      ${q.type === 'MCQ'
       ? (Array.isArray(q.options) ? q.options : []).map(o=>`
         <label style="display:block;margin:10px 0">
          <input type="radio" name="q${q.id}" value="${esc(o.key)}">
          ${esc(o.key)}. ${esc(o.text)}
         </label>
        `).join('')
       : `<textarea data-answer-question="${q.id}" rows="5" maxlength="20000" placeholder="Write your answer here"></textarea>`
      }
     </div>
    `).join('')}
    <div class="panel">
     <button class="btn" type="submit" id="submitAssessment">Submit assessment</button>
     <button class="btn ghost" type="button" id="backAssessments">Back</button>
    </div>
   </form>
  `;

  const expiry = new Date(assignment.expires_at).getTime();
  const timerElement = $('#assessmentTimer');
  const submitButton = $('#submitAssessment');

  function updateTimer() {
   const remaining = Math.max(0, expiry - Date.now());
   const minutes = Math.floor(remaining / 60000);
   const seconds = Math.floor((remaining % 60000) / 1000);

   timerElement.textContent =
    `${String(minutes).padStart(2,'0')}:${String(seconds).padStart(2,'0')}`;

   if (remaining <= 0) {
    clearInterval(assessmentTimer);
    submitButton.disabled = true;
    timerElement.textContent = 'Time expired';
   }
  }

  updateTimer();
  assessmentTimer = setInterval(updateTimer, 1000);

  $('#backAssessments').onclick = () => {
   clearInterval(assessmentTimer);
   mock();
  };

  $('#assessmentAnswerForm').onsubmit = async e => {
   e.preventDefault();

   if (!confirm('Are you sure you want to submit this assessment?')) return;

   submitButton.disabled = true;

   const answers = questions.map(q => {
    let answer = '';

    if (q.type === 'MCQ') {
     answer = document.querySelector(`input[name="q${q.id}"]:checked`)?.value || '';
    } else {
     answer = $(`[data-answer-question="${q.id}"]`).value;
    }

    return {question_id:q.id,answer};
   });

   try {
    const result = await api('POST', `/assessments/${assessment.id}/submit`, {answers});
    clearInterval(assessmentTimer);

    $('#v').innerHTML = `
     <div class="panel">
      <h2>Assessment submitted successfully!</h2>
      <p>Automatically graded marks: <b>${result.auto_score}</b></p>
      <p>Questions awaiting manual evaluation: <b>${result.manual_questions_pending}</b></p>
      <p>Total questions: ${result.total_questions}</p>
      <button class="btn" id="backToAssessments">Back to assessments</button>
     </div>
    `;

    $('#backToAssessments').onclick = mock;
   } catch(err) {
    submitButton.disabled = false;
    fail(err);
   }
  };

 } catch(err) {
  fail(err);
 }
}

async function mock(){
 if(user.role==='admin'){
  const [events,students]=await Promise.all([
   api('GET','/interviews'),api('GET','/interviews/students')
  ]);
  const localDate=v=>{
   const d=new Date(v);
   d.setMinutes(d.getMinutes()-d.getTimezoneOffset());
   return d.toISOString().slice(0,16);
  };

  $('#v').innerHTML=`
   <div class="panel"><h2>Mock Interviews</h2>
    <button class="btn" id="showSchedule">Schedule Interview</button>
    <button class="btn ghost" id="showQuestions">Publish Questions</button>
   </div>
   ${interviewSection==='schedule'?`
   <div class="panel">
    <h3>${editingInterview?'Edit Interview':'Schedule Interview'}</h3>
    <form id="interviewForm" class="cols">
     <label>Type<select id="it">
      <option>Coding round</option><option>Technical interview</option>
      <option>HR interview</option><option>System design</option>
     </select></label>
     <label>Company<input id="ic" maxlength="100"></label>
     <label>Interviewer<input id="ii" maxlength="100" required></label>
     <label>Date and time<input id="iw" type="datetime-local" required></label>
     <label>Duration in minutes<input id="iduration" type="number" min="10" max="240" value="30" required></label>
     <label>Notes<textarea id="inotes" maxlength="2000"></textarea></label>
     ${editingInterview?'':`
      <label>Assign to<select id="itarget">
       <option value="all">All students</option>
       <option value="selected">Selected students</option>
      </select></label>
      <div id="studentPicker" style="display:none;grid-column:1/-1">
       <input id="studentFilter" placeholder="Search students">
       <div style="max-height:240px;overflow:auto">
        ${students.map(st=>`
         <label class="row" data-student="${esc((st.name+' '+st.email+' '+st.branch).toLowerCase())}">
          <span><input type="checkbox" name="interviewStudent" value="${st.id}">
          ${esc(st.name)} · ${esc(st.email)} · ${esc(st.branch)} · CGPA ${st.cgpa}</span>
         </label>`).join('')||'<p>No students registered.</p>'}
       </div>
      </div>`}
    </form>
    <button class="btn" id="saveInterview">${editingInterview?'Save Changes':'Schedule Interview'}</button>
    ${editingInterview?'<button class="btn ghost" id="cancelEdit">Cancel</button>':''}
   </div>
   <div class="panel"><h3>Scheduled Interviews</h3>
    ${events.map(ev=>`
     <div class="panel">
      <div class="row"><div><b>${esc(ev.type)}</b> ${ev.company?'· '+esc(ev.company):''}
       <div class="mut">${esc(ev.interviewer)} · ${fmt(ev.scheduled_at)} · ${ev.duration_minutes} minutes</div>
      </div><div>
       <button class="btn sm" data-edit="${ev.id}">Edit</button>
       <button class="btn ghost sm" data-cancel="${ev.id}">Cancel</button>
      </div></div>
      ${ev.notes?`<p class="mut">${esc(ev.notes)}</p>`:''}
      <p class="mut">Assigned students: ${ev.students.length}</p>
      ${ev.students.map(st=>`<div class="row">${esc(st.name)} · ${esc(st.email)} <span class="tag">${esc(st.status)}</span></div>`).join('')}
     </div>`).join('')||'<p class="mut">No interviews scheduled yet.</p>'}
   </div>`:`
   <div class="panel" id="assessmentWorkspace"></div>`}`;

  $('#showSchedule').onclick=()=>{interviewSection='schedule';editingInterview=null;mock()};
  $('#showQuestions').onclick=()=>{interviewSection='questions';editingInterview=null;mock()};
  if(interviewSection==='questions'){
   await assessmentAdmin(students);
   return;
  }


  if(interviewSection==='schedule'){
   if($('#itarget')) $('#itarget').onchange=e=>{
    $('#studentPicker').style.display=e.target.value==='selected'?'block':'none';
   };
   if($('#studentFilter')) $('#studentFilter').oninput=e=>{
    const v=e.target.value.toLowerCase();
    document.querySelectorAll('[data-student]').forEach(x=>{
     x.style.display=x.dataset.student.includes(v)?'':'none';
    });
   };
   if(editingInterview){
    const ev=events.find(x=>x.id===editingInterview);
    if(ev){
     $('#it').value=ev.type;$('#ic').value=ev.company||'';
     $('#ii').value=ev.interviewer;$('#iw').value=localDate(ev.scheduled_at);
     $('#iduration').value=ev.duration_minutes;$('#inotes').value=ev.notes||'';
    }
   }
   $('#saveInterview').onclick=act(async()=>{
    if(!$('#interviewForm').reportValidity())return;
    const body={
     type:$('#it').value,company:$('#ic').value,
     interviewer:$('#ii').value,
     scheduled_at:new Date($('#iw').value).toISOString(),
     duration_minutes:+$('#iduration').value,notes:$('#inotes').value
    };
    if(editingInterview){
     await api('PATCH','/interviews/'+editingInterview,body);
    }else{
     body.target=$('#itarget').value;
     body.studentIds=[...document.querySelectorAll('input[name="interviewStudent"]:checked')].map(x=>Number(x.value));
     if(body.target==='selected'&&!body.studentIds.length){
      say('Select at least one student.',true);return;
     }
     await api('POST','/interviews',body);
    }
    editingInterview=null;mock();
   });
   if($('#cancelEdit')) $('#cancelEdit').onclick=()=>{editingInterview=null;mock()};
   document.querySelectorAll('[data-edit]').forEach(b=>b.onclick=()=>{
    editingInterview=Number(b.dataset.edit);mock();
   });
   document.querySelectorAll('[data-cancel]').forEach(b=>b.onclick=act(async()=>{
    if(!confirm('Cancel this interview and remove its assignments?'))return;
    await api('DELETE','/interviews/'+b.dataset.cancel);mock();
   }));
  }
  return;
 }

 const [mocks,assigned,assessments]=await Promise.all([
  api('GET','/mocks'),
  api('GET','/interviews'),
  api('GET','/assessments')
 ]);
 $('#v').innerHTML=`
  <div class="panel">
   <h2>Online Assessments</h2>
   ${assessments.map(a=>{
    const expired = a.assignment_status === 'Expired' ||
     (a.assignment_status === 'In Progress' &&
      a.expires_at && new Date(a.expires_at) <= new Date()) ||
     new Date(a.deadline_at) <= new Date();

    const future = new Date(a.starts_at) > new Date();
    const status = expired ? 'Expired' : a.assignment_status;

    return `
     <div class="row">
      <div>
       <b>${esc(a.title)}</b>
       <div class="mut">${esc(a.description || '')}</div>
       <div class="mut">Questions: ${a.question_count} · Time: ${a.time_limit_minutes} minutes</div>
       <div class="mut">Starts: ${fmt(a.starts_at)} · Deadline: ${fmt(a.deadline_at)}</div>
      </div>
      <span>
       <span class="tag">${esc(status)}</span>
       ${!expired && ['Assigned','In Progress'].includes(a.assignment_status)
        ? `<button class="btn sm" data-start-assessment="${a.id}" ${future?'disabled':''}>
            ${a.assignment_status === 'In Progress' ? 'Resume' : 'Start'} Assessment
           </button>`
        : ''}
      </span>
     </div>
     ${a.assignment_status === 'Submitted'
       ? (a.results_released
          ? `<div class="panel">
              <h3>Final Assessment Result</h3>
              <div class="grid">
               <div class="stat"><b>${Number(a.auto_score)}</b><span>MCQ Score</span></div>
               <div class="stat"><b>${Number(a.manual_score)}</b><span>Written Score</span></div>
               <div class="stat"><b>${Number(a.total_score)} / ${Number(a.total_marks)}</b><span>Total Score</span></div>
              </div>
              <h4>Admin Feedback</h4>
              ${(a.grading_feedback || []).map(f => `
                <div class="mut">
                 Question ${Number(f.question_order)}:
                 ${f.feedback ? esc(f.feedback) : 'No feedback provided'}
                 · ${Number(f.marks_awarded)} / ${Number(f.maximum_marks)} marks
                </div>
              `).join('') || '<p class="mut">No written questions.</p>'}
             </div>`
          : '<p class="tag">Results Pending — Admin is checking your written answers.</p>')
       : ''}
    `;
   }).join('') || '<p class="mut">No assessments assigned to you yet.</p>'}
  </div>
  <div class="panel"><h2>Interviews assigned to you</h2>
   ${assigned.map(x=>`
    <div class="row"><div><b>${esc(x.type)}</b> ${x.company?'· '+esc(x.company):''}
     <div class="mut">${esc(x.interviewer)} · ${fmt(x.scheduled_at)} · ${x.duration_minutes} minutes</div>
     ${x.notes?`<div class="mut">${esc(x.notes)}</div>`:''}
    </div><span class="tag">${esc(x.status)}</span></div>
   `).join('')||'<p class="mut">No interviews assigned to you yet.</p>'}
  </div>
    ${user.role==='admin' ? `
  <div class="panel"><h2>Schedule a mock interview</h2>
   <form id="mf" class="cols">
    <label>Type<select id="mt"><option>Technical</option><option>HR</option><option>Behavioral</option></select></label>
    <label>Company<input id="mc" maxlength="100"></label>
    <label>Interviewer<input id="mi" required></label>
    <label>Date and time<input id="mw" type="datetime-local" required></label>
   </form><button class="btn" id="ms">Schedule mock</button>
  </div>
  ` : ''}
  <div class="panel"><h3>Your personal mocks</h3>
   ${mocks.map(x=>`
    <div class="row"><div><b>${esc(x.type)}</b> ${x.company?'· '+esc(x.company):''}
     <div class="mut">${esc(x.interviewer)} · ${fmt(x.scheduled_at)}</div>
    </div><span>
     ${x.done?`<span class="tag ok">Done · ${x.score}/10</span>`:
      `<span id="s${x.id}"><button class="btn sm" data-fin="${x.id}">Mark done</button></span>`}
     <button class="btn ghost sm" data-del="${x.id}">Remove</button>
    </span></div>`).join('')||'<p class="mut">No personal mocks yet.</p>'}
  </div>`;

 document.querySelectorAll('[data-start-assessment]').forEach(b=>{
  b.onclick=()=>openAssessment(Number(b.dataset.startAssessment));
 });

  if(user.role==='admin') $('#ms').onclick=act(async()=>{
  if(!$('#mf').reportValidity())return;
  await api('POST','/mocks',{
   type:$('#mt').value,company:$('#mc').value,
   interviewer:$('#mi').value,
   scheduled_at:new Date($('#mw').value).toISOString()
  });
  mock();
 });
 document.querySelectorAll('[data-fin]').forEach(b=>b.onclick=()=>{
  const id=b.dataset.fin;
  $('#s'+id).innerHTML='<input type="number" min="1" max="10" id="sc" placeholder="Score /10"><button class="btn sm" id="sv">Save score</button>';
  $('#sv').onclick=act(async()=>{
   await api('PATCH',`/mocks/${id}/complete`,{score:+$('#sc').value});mock();
  });
 });
 document.querySelectorAll('[data-del]').forEach(b=>b.onclick=act(async()=>{
  await api('DELETE','/mocks/'+b.dataset.del);mock();
 }));
}
async function batch() {
  const d = await api('GET', '/analytics/batch'), mx = Math.max(1, ...d.perCompany.map(c => c.eligible));
  $('#v').innerHTML = `
    <div class="panel">
      <h2>Batch overview</h2>
      <div class="grid">
        <div class="stat"><b>${d.students}</b><span>students</span></div>
        <div class="stat"><b>${d.avg_cgpa ?? '-'}</b><span>average CGPA</span></div>
      </div>
    </div>
    <div class="panel">
      <h3>Student problem analysis</h3>
      <input id="studentSearch" placeholder="Search student by name or email..." style="margin-bottom:10px">
      <div id="studentList">
        ${(d.students || []).map(st => `
          <div class="row" data-student-search="${esc((st.name+' '+st.email+' '+st.branch).toLowerCase())}">
            <div>
              <b>${esc(st.name)}</b>
              <div class="mut">${esc(st.email)} · ${esc(st.branch)} · CGPA ${st.cgpa}</div>
              <div class="mut">${st.solved} problems solved</div>
            </div>
            <button class="btn sm" data-student="${st.id}">View Analysis</button>
          </div>
        `).join('') || '<p class="mut">No students registered yet.</p>'}
      </div>
    </div>
    <div class="panel">
      <h3>Eligible students per company</h3>
      ${d.perCompany.map(c => `<div class="row"><span style="width:140px">${esc(c.name)}</span><div class="bar" style="flex:1"><i style="width:${c.eligible / mx * 100}%"></i></div><b>${c.eligible}</b></div>`).join('')}
    </div>
    <div class="panel">
      <h3>Top problem solvers</h3>
      ${d.leaders.map(l => `<div class="row"><span>${esc(l.name)}</span><b>${l.solved}</b></div>`).join('') || '<p class="mut">No students yet.</p>'}
    </div>
    <div class="panel">
      <h3>Questions solved by students</h3>
      <input id="qs" placeholder="Search question, topic, or student..." style="margin-bottom:10px">
      <div id="ql">
        ${(d.solvedQuestions || []).map(q => `
          <div class="row" data-s="${esc((q.title + ' ' + q.topic + ' ' + q.difficulty + ' ' + (q.students || []).join(' ')).toLowerCase())}">
            <div>
              <b>${esc(q.title)}</b> <span class="mut">(${esc(q.topic)} · ${esc(q.difficulty)})</span>
              <div class="mut" style="font-size:12px">Solved by: ${(q.students || []).map(esc).join(', ')}</div>
            </div>
            <b>${q.solved_count}</b>
          </div>
        `).join('') || '<p class="mut">No solved questions yet.</p>'}
      </div>
    </div>`;
  document.querySelectorAll('[data-student]').forEach(b => {
    b.onclick = act(async () => studentAnalysis(b.dataset.student));
  });

  if ($('#studentSearch')) $('#studentSearch').oninput = e => {
    const value = e.target.value.toLowerCase();
    document.querySelectorAll('#studentList [data-student-search]').forEach(row => {
      row.style.display = row.dataset.studentSearch.includes(value) ? '' : 'none';
    });
  };

  if ($('#qs')) $('#qs').oninput = e => {
    const v = e.target.value.toLowerCase();
    document.querySelectorAll('#ql .row').forEach(r => r.style.display = r.dataset.s.includes(v) ? '' : 'none');
  };
}


async function studentAnalysis(id) {
  const d = await api('GET', '/analytics/student/' + encodeURIComponent(id));
  const st = d.student;
  const mx = Math.max(1, ...d.topics.map(t => t.total));

  $('#v').innerHTML = `
    <div class="panel">
      <button class="btn ghost sm" id="backToBatch">← Back to Batch</button>
      <h2 style="margin-top:14px">${esc(st.name)}</h2>
      <p class="mut">${esc(st.email)} · ${esc(st.branch)} · CGPA ${st.cgpa} · Backlogs ${st.backlogs}</p>
    </div>

    <div class="panel">
      <h3>Problem-solving overview</h3>
      <div class="grid">
        <div class="stat"><b>${d.summary.total}</b><span>Total solved</span></div>
        <div class="stat"><b>${d.summary.easy}</b><span>Easy</span></div>
        <div class="stat"><b>${d.summary.medium}</b><span>Medium</span></div>
        <div class="stat"><b>${d.summary.hard}</b><span>Hard</span></div>
      </div>
    </div>

    <div class="panel">
      <h3>Topic-wise performance</h3>
      ${d.topics.map(t => `
        <div class="row">
          <span style="width:100px">${esc(t.topic)}</span>
          <div class="bar" style="flex:1"><i style="width:${t.total/mx*100}%"></i></div>
          <b>${t.total}</b>
        </div>
      `).join('') || '<p class="mut">No problems solved yet.</p>'}
    </div>

    <div class="panel">
      <h3>Last 30 days</h3>
      ${d.week.filter(x => x.total > 0).map(x => `
        <div class="row"><span>${day(x.day)}</span><b>${x.total} solved</b></div>
      `).join('') || '<p class="mut">No problems solved in the last 30 days.</p>'}
    </div>

    <div class="panel">
      <h3>Solved problem history (${d.problems.length})</h3>
      <input id="problemSearch" placeholder="Search title or topic..." style="margin-bottom:10px">
      <div id="studentProblems">
        ${d.problems.map(p => `
          <div class="row" data-problem-search="${esc((p.title+' '+p.topic+' '+p.difficulty).toLowerCase())}">
            <div>
              <b>${esc(p.title)}</b>
              <div class="mut">${esc(p.topic)} · ${day(p.solved_on)} · ${esc(p.source || 'manual')}</div>
            </div>
            <span class="tag ${p.difficulty==='Easy'?'ok':p.difficulty==='Hard'?'bad':'warn'}">${esc(p.difficulty)}</span>
          </div>
        `).join('') || '<p class="mut">No problems logged yet.</p>'}
      </div>
    </div>
  `;

  $('#backToBatch').onclick = act(batch);

  $('#problemSearch').oninput = e => {
    const value = e.target.value.toLowerCase();
    document.querySelectorAll('#studentProblems [data-problem-search]').forEach(row => {
      row.style.display = row.dataset.problemSearch.includes(value) ? '' : 'none';
    });
  };
}


async function me(){if(user.role==='admin'){$('#v').innerHTML=`<div class="panel"><h2>Admin profile</h2><p class="mut">Signed in as <b>${esc(user.name)}</b> (${esc(user.email)}) · Role: <b>Admin</b></p></div>`;return;}
 $('#v').innerHTML=`<div class="panel"><h2>Your profile</h2><p class="mut">Eligibility results update when you change these.</p><form id="pf" class="cols">
 <label>Branch<select id="b">${BR.map(x=>`<option ${x===user.branch?'selected':''}>${x}</option>`).join('')}</select></label>
 <label>CGPA<input id="g" type="number" step="0.01" min="0" max="10" value="${user.cgpa}"></label>
 <label>Active backlogs<input id="k" type="number" min="0" value="${user.backlogs}"></label></form><button class="btn" id="sp">Save profile</button></div>`;
 $('#sp').onclick=act(async()=>{const u=await api('PATCH','/me',{branch:$('#b').value,cgpa:+$('#g').value,backlogs:+$('#k').value});Object.assign(user,u);say('Profile saved.')})}

(async()=>{try{user=await api('GET','/me');render()}catch{authView()}})();
