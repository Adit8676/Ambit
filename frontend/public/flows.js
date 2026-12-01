(() => {
  'use strict';
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = '/static/flows.css'; document.head.append(style);
  const dialog = document.createElement('dialog');
  dialog.className = 'sheet relay-sheet'; dialog.setAttribute('aria-labelledby','relay-sheet-title');
  document.body.append(dialog);
  const state = () => window.state || {};
  const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const same = (a,b) => String(a) === String(b);
  const includes = (arr,value) => (arr || []).some(i => same(i,value));
  const listing = id => (state().listings || []).find(l => same(l.id,id));
  const split = s => String(s || '').split(',').map(x=>x.trim()).filter(Boolean);
  const date = value => value ? new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00')) : '';
  let handlers = [], formHandler, busy = false;
  function button(label, callback, kind='secondary'){
    const index = handlers.push(callback)-1;
    return '<button type="button" class="rf-btn '+kind+'" data-rf="'+index+'">'+escape(label)+'</button>';
  }
  function field(label,name,value='',opts={}){
    const attrs = (opts.required?' required':'')+(opts.complete?' autocomplete="'+opts.complete+'"':'')+(opts.min?' minlength="'+opts.min+'"':'');
    const choices = opts.choices;
    const input = choices ? '<select name="'+name+'">'+choices.map(x=>'<option '+(x===value?'selected':'')+'>'+escape(x)+'</option>').join('')+'</select>' :
      opts.area ? '<textarea rows="4" name="'+name+'"'+attrs+'>'+escape(value)+'</textarea>' :
      '<input name="'+name+'" type="'+(opts.type||'text')+'" value="'+escape(value)+'"'+attrs+(opts.hint?' placeholder="'+escape(opts.hint)+'"':'')+'>';
    return '<label>'+escape(label)+input+'</label>';
  }
  function show(title,content){
    handlers=[]; formHandler=null;
    const html = content();
    dialog.innerHTML='<header class="rf-head"><h2 id="relay-sheet-title">'+escape(title)+'</h2>'+button('Close',()=>dialog.close(),'close')+'</header><div class="rf-body">'+html+'<p class="rf-error" role="alert"></p></div>';
    if (!dialog.open) dialog.showModal();
    dialog.scrollTop=0;
  }
  const row = (title,sub,action='') => '<article class="rf-row"><div><strong>'+escape(title)+'</strong><small>'+escape(sub)+'</small></div><div class="rf-actions">'+action+'</div></article>';
  const msg = s => '<p class="rf-muted">'+escape(s)+'</p>';
  function form(fields,submit,callback){
    formHandler=callback;
    return '<form class="rf-form">'+fields+'<button class="rf-btn primary">'+escape(submit)+'</button></form>';
  }
  async function run(fn){
    if(busy || !fn) return;
    busy=true; dialog.setAttribute('aria-busy','true');
    const error = dialog.querySelector('.rf-error'); if(error)error.textContent='';
    try { await fn(); } catch(e) { const p=dialog.querySelector('.rf-error'); if(p)p.textContent=e.message; }
    finally {busy=false; dialog.removeAttribute('aria-busy');}
  }
  dialog.addEventListener('click',e=>{
    if(e.target===dialog){const b=dialog.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)dialog.close();}
    const btn=e.target.closest('[data-rf]'); if(btn)run(handlers[Number(btn.dataset.rf)]);
  });
  dialog.addEventListener('submit',e=>{e.preventDefault(); const fields=new FormData(e.target); const data=Object.fromEntries(fields); for(const key of ['skills','interests']) if(e.target.querySelector('input[type=checkbox][name='+key+']')) data[key]=fields.getAll(key);run(()=>formHandler(data));});
  async function mutate(url, data={}, method='POST'){
    const response=await fetch('/api/'+url,{method,headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    if(!response.ok){const body=await response.json().catch(()=>({}));throw Error(body.error || 'Could not save. Please try again.');}
    await window.refresh();
  }
  function auth(reg=false, next=()=>window.needsPreferences() ? profile() : dialog.close(),role='candidate'){
    show(reg?'Create an account':'Sign in',()=>form(
      (reg ? field('Account type','role',role==='organization'?'Organization':'Candidate',{choices:['Candidate','Organization']})+
        field('Your name or organization','name','',{required:true,complete:'name'}) : '')+
      field('Email address','email','',{type:'email',required:true,complete:'email'})+
      field(reg?'Password (8 or more characters)':'Password','password','',{type:'password',min:reg?8:0,required:true,complete:reg?'new-password':'current-password'}),
      reg?'Create account':'Sign in',async d=>{if(d.role)d.role=d.role.toLowerCase();await mutate(reg?'signup':'login',d);next();})+
      '<div class="rf-foot">'+button(reg?'Already registered? Sign in':'New here? Create an account',()=>auth(!reg,next,role),'text')+'</div>');
  }
  const skillPool=['JavaScript','TypeScript','React','Node.js','Python','SQL','PostgreSQL','Git','APIs','AWS','Docker','Terraform','DevOps','Cloud','Backend','Frontend','Machine Learning','PyTorch','Statistics','Data Visualization','Analytics','Figma','Product Design','UX','User Research','Accessibility','Design Systems','Illustration','Typography','Marketing','Copywriting','SEO'];
  const interestPool=['Web Development','Backend','Cloud','DevOps','Machine Learning','AI','Data Science','Analytics','Product Design','UX','Accessibility','Marketing','Hackathon','Workshop','Networking','Seminar','Conference'];
  function picker(label,name,options,selected=[]){
    return '<fieldset class="ambit-pool"><legend>'+label+'</legend>'+[...new Set([...options,...selected])].map(value=>'<label><input type="checkbox" name="'+name+'" value="'+escape(value)+'"'+(selected.includes(value)?' checked':'')+'><span>'+escape(value)+'</span></label>').join('')+'</fieldset>';
  }
  function profile(){
    const u=state().user;if(!u)return auth();
    show(window.needsPreferences()?'Personalize your feed':u.name,()=>'<div class="rf-account">'+(window.needsPreferences()?'Choose your skills and interests to unlock job and event matches.':escape(u.email)+' · '+escape(u.role))+'</div>'+
      (u.role==='candidate'?form(field('Career goal','goal',u.goal,{hint:'e.g. Product designer'})+
      picker('Your skills','skills',skillPool,u.skills)+
      picker('Your interests','interests',interestPool,u.interests)+
      field('Preferred location','location',u.location)+field('Work arrangement','mode',u.mode,{choices:['','Remote','Hybrid','In person']})+
      field('Experience level','level',u.level,{choices:['','Entry level','Mid level','Senior']}),'Save preferences',async d=>{
        if(window.needsPreferences()&&(!d.skills.length||!d.interests.length)) throw Error('Choose at least one skill and one interest.');
        await mutate('profile',d);dialog.close();
      }):button('Open organizer studio',studio,'primary'))+
      '<div class="rf-foot">'+button('Sign out',logout,'text')+'</div>');
  }
  async function logout(){await mutate('logout');dialog.close();}
  function orgs(id){
    const organizations=state().organizations || [];
    const org=organizations.find(o=>same(o.id,id));
    if(org)return show(org.name,()=>msg(org.followers+' followers')+followButton(org)+
      '<h3>Open opportunities</h3>'+listRows((state().listings||[]).filter(l=>same(l.org_id,org.id)))+
      button('All organizations',()=>orgs(),'text'));
    show('Organizations',()=>organizations.map(o=>row(o.name,o.followers+' followers',button('View',()=>orgs(o.id)))).join('')||msg('Organizations will appear here when they join.'));
  }
  function followButton(org){
    if(state().user?.role==='organization')return '';
    return button(includes(state().following,org.id)?'Unfollow':'Follow organization',async()=>{
      if(!state().user)return auth(false,()=>orgs(org.id));
      await mutate('follow',{org_id:org.id});orgs(org.id);
    });
  }
  const listRows = items => items.map(l=>row(l.title,[l.org,l.category].filter(Boolean).join(' · '),button('View',()=>detail(l.id)))).join('')||msg('No opportunities here yet.');
  async function save(id,after){
    if(!state().user)return auth(false,()=>detail(id));
    await mutate('save',{listing_id:Number(id)});if(after)after();
  }
  function detail(id){
    const l=listing(id);if(!l)return show('Opportunity unavailable',()=>msg('This listing may have been removed.'));
    const application=(state().applications||[]).find(a=>same(a.listing_id,id));
    const expired=l.deadline && new Date(l.deadline+'T23:59:59')<new Date();
    show(l.title,()=>'<div class="rf-meta">'+[l.category,l.org,l.location,l.mode].filter(Boolean).map(escape).join(' · ')+'</div>'+
      '<dl>'+[['Compensation',l.compensation],['Level',l.level],['Starts',date(l.start_date)],['Deadline',date(l.deadline)]].filter(x=>x[1]).map(([a,b])=>'<div><dt>'+a+'</dt><dd>'+escape(b)+'</dd></div>').join('')+'</dl>'+
      '<h3>About this opportunity</h3><p class="rf-description">'+escape(l.description)+'</p><div class="rf-tags">'+(l.skills||[]).map(s=>'<span>'+escape(s)+'</span>').join('')+'</div>'+
      (state().user?.role==='candidate' && l.reasons?.length?'<h3>Why this matches</h3>'+msg(l.reasons.join(' · ')):'')+
      '<div class="rf-actions">'+(state().user?.role==='organization'?'':application?button('View status · '+application.status,activity,'primary'):expired?msg('Applications closed'):button(l.kind==='job'?'Apply for this job':'Register for event',()=>apply(l),'primary'))+
      (state().user?.role==='organization'?'':button(includes(state().saved,id)?'Unsave':'Save for later',()=>save(id,()=>detail(id))))+
      button('View organization',()=>orgs(l.org_id),'text')+'</div>');
  }
  function apply(l){
    if(!state().user)return auth(false,()=>detail(l.id));
    show(l.kind==='job'?'Apply for '+l.title:'Register for '+l.title,()=>msg('Submitting as '+state().user.name+' · '+state().user.email)+
      form(field('Message to the organizer (optional)','note','',{area:true}),l.kind==='job'?'Submit application':'Confirm registration',async d=>{
      await mutate('apply',{listing_id:l.id,note:d.note});activity();
    }));
  }
  function activity(){
    if(!state().user)return auth(false,activity);
    if(state().user.role==='organization')return studio();
    show('My activity',()=>'<h3>Applications & registrations</h3>'+((state().applications||[]).map(a=>{
      const l=listing(a.listing_id);return row(l?.title || 'Closed opportunity',a.status,button('Details',()=>detail(a.listing_id))+button('Withdraw',()=>confirmAction('Withdraw from '+(l?.title||'this opportunity')+'?',async()=>{await mutate('applications/'+a.id,{},'DELETE');activity();},activity),'text'));
    }).join('')||msg('Your job applications and event registrations will appear here.'))+
      '<h3>Saved opportunities</h3>'+listRows((state().listings||[]).filter(l=>includes(state().saved,l.id)))+
      '<h3>Following</h3>'+((state().organizations||[]).filter(o=>includes(state().following,o.id)).map(o=>row(o.name,'Organization',button('View',()=>orgs(o.id)))).join('')||msg('Follow an organization to keep its opportunities close.')));
  }
  function confirmAction(title,fn,back){show(title,()=>'<div class="rf-actions">'+button('Confirm',fn,'primary')+button('Cancel',back)+'</div>');}
  const jobTypes=['Full-time','Internship'];const eventTypes=['Hackathon','Workshop','Seminar','Networking','Conference'];
  function editor(l={}){
    show(l.id?'Edit listing':'Publish a listing',()=>form(
      field('Opportunity type','category',l.category,{choices:[...jobTypes,...eventTypes]})+
      field('Title','title',l.title,{required:true})+field('Description','description',l.description,{area:true,required:true})+
      field('Skills (comma separated)','skills',(l.skills||[]).join(', '))+
      field('Location','location',l.location)+
      field('Arrangement','mode',l.mode,{choices:['Remote','Hybrid','On-site']})+
      field('Experience level','level',l.level,{choices:['Entry level','Mid level','Senior','All levels']})+
      field('Compensation or prize','compensation',l.compensation)+
      field('Application deadline','deadline',l.deadline,{type:'date'})+
      field('Start date','start_date',l.start_date,{type:'date'}),'Save listing',async d=>{
        await mutate(l.id?'listings/'+l.id:'listings',{...d,kind:jobTypes.includes(d.category)?'job':'event',skills:split(d.skills)},l.id?'PATCH':'POST');studio();
      }));
  }
  function studio(){
    const u=state().user;if(!u)return auth(true,studio,'organization');
    if(u.role!=='organization')return show('Organizer studio',()=>msg('Sign in with an organization account to publish opportunities and review applicants.')+button('Switch account',async()=>{await mutate('logout');auth(false,studio,'organization');}));
    const owned=(state().listings||[]).filter(l=>l.owned||same(l.org_id,u.org_id));
    const inbox=state().inbox||[];
    show('Organizer studio',()=>msg(owned.length+' listings · '+inbox.length+' submissions')+button('Publish opportunity',()=>editor(),'primary')+
      '<h3>Your listings</h3>'+(owned.map(l=>row(l.title,inbox.filter(a=>same(a.listing_id,l.id)).length+' submissions',
      button('Edit',()=>editor(l))+button('Delete',()=>confirmAction('Delete '+l.title+' and its submissions?',async()=>{await mutate('listings/'+l.id,{},'DELETE');studio();},studio),'text'))).join('')||msg('Publish a job or event to start receiving submissions.'))+
      '<h3>Applicant inbox</h3>'+(inbox.map(a=>row(a.name,a.title+' · '+a.status,button('Review',()=>review(a)))).join('')||msg('Applications and registrations will appear here.')));
  }
  function review(a){
    show(a.name,()=>msg(a.email+' · '+a.title)+msg(a.note||'No message provided.')+msg('Current status: '+a.status)+
      form(field('Update status','status',a.status,{choices:['Shortlisted','Accepted','Declined']}),'Update application',async d=>{await mutate('applications/'+a.id,d,'PATCH');studio();}));
  }
  const actions={auth:()=>auth(),signup:()=>auth(true),'org-signup':()=>auth(true,undefined,'organization'),profile,orgs,studio,detail,activity,save,logout};
  window.flow=(action,id)=>run(()=>actions[action]?.(id));
})();


