(() => {
  'use strict';
  const style = document.createElement('link');
  style.rel = 'stylesheet'; style.href = '/static/flows.css'; document.head.append(style);
  const dialog = document.createElement('dialog');
  dialog.className = 'sheet relay-sheet'; dialog.setAttribute('aria-labelledby','relay-sheet-title');
  document.body.append(dialog);
  const authPage = document.createElement('section');
  authPage.className = 'auth-page'; authPage.id = 'auth-page'; authPage.hidden = true;
  authPage.setAttribute('aria-labelledby','auth-title'); document.body.append(authPage);
  const state = () => window.state || {};
  const escape = v => String(v ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const eyeIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.4 12s3.5-6.5 9.6-6.5 9.6 6.5 9.6 6.5-3.5 6.5-9.6 6.5S2.4 12 2.4 12Z"/><circle cx="12" cy="12" r="3"/></svg>';
  const eyeOffIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 3 18 18M10.6 10.6a2 2 0 0 0 2.8 2.8M9.8 5.2A10.5 10.5 0 0 1 12 5c6.1 0 9.6 7 9.6 7a16.7 16.7 0 0 1-3.1 3.9M6.2 6.2A16.7 16.7 0 0 0 2.4 12s3.5 6.5 9.6 6.5c1 0 2-.2 2.9-.5"/></svg>';
  const same = (a,b) => String(a) === String(b);
  const includes = (arr,value) => (arr || []).some(i => same(i,value));
  const listing = id => (state().listings || []).find(l => same(l.id,id));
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
    const control = opts.reveal ? '<span class="auth-password-control">'+input+'<button class="auth-password-toggle" type="button" aria-label="Show password" aria-pressed="false" data-password-toggle>'+eyeOffIcon+'</button></span>' : input;
    return '<label>'+escape(label)+control+'</label>';
  }
  function show(title,content,fullProfile=false){
    dialog.classList.toggle("candidate-profile",fullProfile);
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
  const resumeInput = '<label data-resume-field>Resume (PDF, up to 2 MB)<input type="file" name="resume" accept=".pdf,application/pdf"></label>';
  async function prepareResume(data){
    const file=data.resume;
    delete data.resume;
    if(!file?.size)return;
    if(file.size>2097152)throw Error('Choose a PDF up to 2 MB.');
    data.resume=await new Promise((resolve,reject)=>{
      const reader=new FileReader();
      reader.onload=()=>resolve(reader.result.split(',')[1]);
      reader.onerror=()=>reject(Error('Could not read the file. Please choose it again.'));
      reader.readAsDataURL(file);
    });
  }
  let authReturnHash = '#top';
  let authNext = ()=>window.needsPreferences() ? profile() : dialog.close();
  let authRole = 'candidate';
  async function authRequest(path,data){
    const response=await fetch('/api/'+path,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
    const body=await response.json();
    if(!response.ok)throw Error(response.status===503?'Email delivery is unavailable. Please try again later.':body.error||'Please try again.');
    return body;
  }
  function authStep(title,description,fields,label,handler){
    authPage.querySelector('#auth-title').textContent=title;
    authPage.querySelector('.auth-subtitle').textContent=description;
    const form=authPage.querySelector('.auth-form');
    form.innerHTML=fields+'<p class="auth-error" role="alert"></p><button class="auth-submit" type="submit">'+label+'</button>';
    formHandler=handler;
    authPage.querySelector('[data-forgot]')?.remove();
    form.querySelector('input')?.focus();
  }
  function codeStep(purpose,challenge,email){
    const signup=purpose==='signup';
    authStep('Check your email', (signup?'Enter the code sent to ':'If an account exists, a code has been sent to ')+email+'. It expires in 10 minutes.',
      '<label>Verification code<input name="code" autocomplete="one-time-code" inputmode="numeric" pattern="[0-9]{6}" maxlength="6" required></label>',
      'Verify code',async ({code})=>{
        const result=await authRequest(signup?'signup/verify':'recovery/verify',{challenge,code});
        if(signup){
          await window.refresh();authPage.hidden=true;document.body.classList.remove('auth-open');
          location.hash=state().user?.role==='organization'?'#organizer-home':'#discover';authNext();return;
        }
        authStep('Choose a new password','Use at least eight characters.',field('New password','password','',{type:'password',min:8,required:true,complete:'new-password',reveal:true}),'Save password',async ({password})=>{
          await authRequest('recovery/password',{token:result.token,password});
          renderAuth(false);authPage.querySelector('.auth-subtitle').textContent='Password updated. Sign in with your new password.';
        });
      });
  }
  function renderAuth(reg){
    const isOrg = authRole === 'organization';
    const title = reg?(isOrg?'Create your organization account':'Create your account'):'Welcome back.';
    const subtitle = reg?'Set up your Ambit profile and start finding your next step.':'Sign in to pick up where your search left off.';
    let fields = '';
    fields = (reg ? field('I’m here as','role',isOrg?'Organization':'Candidate',{choices:['Candidate','Organization']})+
      field(isOrg?'Your name or organization':'Your name','name','',{required:true,complete:'name'}) : '')+
      field('Email address','email','',{type:'email',required:true,complete:'email'})+
      field('Password','password','',{type:'password',min:reg?8:0,required:true,complete:reg?'new-password':'current-password',reveal:true});

    formHandler = async data=>{
      if(data.role)data.role=data.role.toLowerCase();
      if(reg){
        const {challenge}=await authRequest('signup',data);
        codeStep('signup',challenge,data.email);
        return;
      }
      await mutate('login',data);
      authPage.hidden=true; document.body.classList.remove('auth-open');
      if(['#signup','#login'].includes(location.hash))location.hash=state().user?.role==='organization'?'#organizer-home':'#discover';
      authNext();
    };
    const benefits = isOrg ?
      [['work','Publish opportunities','Share jobs, internships, events and workshops.'],['people','Meet the right people','Help candidates discover what you are building.'],['inbox','Manage responses','Review applications and registrations in your studio.']] :
      [['work','Find work that fits','Jobs and internships shaped around your skills.'],['events','Build something real','Discover hackathons, workshops and communities.'],['inbox','Keep your search together','Save roles, apply and follow your next steps.']];
    const benefitIcons={
      work:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8.5h16v11H4zM9 8.5V5h6v3.5M4 12h16M10 12v2h4v-2"/></svg>',
      people:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="9" cy="8" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M17 14a5 5 0 0 1 3.5 4.8"/></svg>',
      events:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="3.5" y="5" width="25" height="23" rx="3"/><path d="M3.5 11h25M9 3v5M23 3v5M11 16l-3 3 3 3M21 16l3 3-3 3M18 15l-4 9"/></svg>',
      inbox:'<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="5" y="3.5" width="20" height="25" rx="2.5"/><path d="M10 10h10M10 15h10M10 20h5M21 23l3 3 5-6"/></svg>'
    };
    const topLabel=reg?'Create a profile':'';
    const switchCopy=reg?'Already have an account?':'New to Ambit?';
    const switchText=reg?'Sign in':'Create an account';
    const switchRoute=reg?'login':'signup';
    const switchLink='<p class="auth-switch">'+switchCopy+' <a href="#'+switchRoute+'" data-auth-switch="'+switchRoute+'">'+switchText+'</a></p>';
    authPage.innerHTML = '<div class="auth-page-grid">'+
      '<aside class="auth-story"><a class="brand" href="#top" data-auth-close aria-label="Ambit home"><img src="/static/ambit.svg" alt="" width="42" height="42"><span class="brand-lockup"><strong class="brand-name">ambit<span>.</span></strong><small class="brand-tagline">Where ambition meets opportunity.</small></span></a>'+
      '<div class="auth-story-copy"><h1>'+(isOrg?'Bring people and opportunities together.':'Make room for your next move.')+'</h1><p>'+(isOrg?'Create a home for your jobs, events and community, all in one place.':'Bring your skills, opportunities and the people you meet along one clear path.')+'</p>'+
      '<div class="auth-benefits">'+benefits.map(([icon,heading,copy])=>'<div><span>'+benefitIcons[icon]+'</span><p><b>'+heading+'</b><small>'+copy+'</small></p></div>').join('')+'</div></div>'+
      '<div class="auth-story-bottom"><span>JOBS</span><i></i><span>EVENTS</span><i></i><span>COMMUNITY</span></div></aside>'+
      '<main class="auth-panel"><div class="auth-panel-top"><a class="auth-back" href="#top" data-auth-close>← <span>Back to Ambit</span></a><a class="brand auth-mobile-brand" href="#top" data-auth-close aria-label="Ambit home"><img src="/static/ambit.svg" alt="" width="36" height="36"><span class="brand-lockup"><strong class="brand-name">ambit<span>.</span></strong><small class="brand-tagline">Where ambition meets opportunity.</small></span></a>'+(topLabel?'<span class="auth-route-label">'+topLabel+'</span>':'')+'</div>'+
      '<div class="auth-form-wrap"><h2 id="auth-title">'+escape(title)+'</h2><p class="auth-subtitle">'+escape(subtitle)+'</p>'+
      '<form class="auth-form">'+fields+'<p class="auth-error" role="alert" aria-live="polite"></p><button class="auth-submit" type="submit">'+(reg?'Create account':'Sign in')+' <span aria-hidden="true">↗</span></button></form>'+
      (reg?'':'<button type="button" class="rf-btn text" data-forgot>Forgot password?</button>')+switchLink+'<p class="auth-terms">'+(isOrg?'Manage your organization and listings from the organizer studio.':'Your profile and preferences can be updated any time.')+'</p></div></main></div>';
    const roleSelect=authPage.querySelector('[name="role"]'); if(roleSelect)roleSelect.value=isOrg?'Organization':'Candidate';
    authPage.hidden=false; document.body.classList.add('auth-open');
    const firstField=authPage.querySelector('input,select'); if(firstField)firstField.focus({preventScroll:true});
  }
  function auth(reg=false, next=()=>window.needsPreferences() ? profile() : dialog.close(),role='candidate'){
    if(authPage.hidden)authReturnHash=['#signup','#login'].includes(location.hash)?'#top':location.hash||'#top';
    authNext=next; authRole=role;
    const route=reg?'#signup':'#login';
    if(location.hash!==route)location.hash=route;
    renderAuth(reg);
  }
  function closeAuth(){
    authPage.hidden=true; document.body.classList.remove('auth-open');
    if(['#signup','#login'].includes(location.hash))location.hash=authReturnHash||'#top';
  }
  authPage.addEventListener('click',e=>{
    if(e.target.closest('[data-forgot]')){
      authStep('Reset your password','Enter the email you use for Ambit.',field('Email address','email','',{type:'email',required:true,complete:'email'}),'Send verification code',async ({email})=>{
        const {challenge}=await authRequest('recovery/start',{email});
        codeStep('reset',challenge,email);
      });return;
    }
    const passwordToggle=e.target.closest('[data-password-toggle]');
    if(passwordToggle){
      const input=passwordToggle.parentElement.querySelector('input');
      if(input){
        const visible=input.type==='password';
        input.type=visible?'text':'password';
        passwordToggle.setAttribute('aria-label',visible?'Hide password':'Show password');
        passwordToggle.setAttribute('aria-pressed',String(visible));
        passwordToggle.innerHTML=visible?eyeIcon:eyeOffIcon;
      }
      return;
    }
    const close=e.target.closest('[data-auth-close]'); if(close){e.preventDefault();closeAuth();return;}
    const switcher=e.target.closest('[data-auth-switch]'); if(switcher){e.preventDefault();authRole=authPage.querySelector('[name="role"]')?.value.toLowerCase()||authRole;if(['signup','login'].includes(switcher.dataset.authSwitch))auth(switcher.dataset.authSwitch==='signup',authNext,authRole);}
  });
  authPage.addEventListener('submit',e=>{
    if(!e.target.matches('.auth-form'))return;
    e.preventDefault(); if(busy)return;
    const data=Object.fromEntries(new FormData(e.target));
    const submit=e.target.querySelector('.auth-submit'),error=authPage.querySelector('.auth-error');
    busy=true; submit.disabled=true; submit.setAttribute('aria-busy','true'); error.textContent='';
    Promise.resolve(formHandler(data)).catch(err=>{error.textContent=err.message||'Could not continue. Please try again.';}).finally(()=>{busy=false;if(submit.isConnected){submit.disabled=false;submit.removeAttribute('aria-busy');}});
  });
  window.addEventListener('hashchange',()=>{
    if(['#signup','#login'].includes(location.hash)){
      if(!authPage.hidden){const selected=authPage.querySelector('[name="role"]')?.value.toLowerCase();if(selected)authRole=selected;}
      renderAuth(location.hash==='#signup');
    }else if(!authPage.hidden){authPage.hidden=true;document.body.classList.remove('auth-open');}
  });
  if(['#signup','#login'].includes(location.hash))setTimeout(()=>auth(location.hash==='#signup',undefined),0);
  const skillPool=['JavaScript','TypeScript','React','Node.js','Python','SQL','PostgreSQL','Git','APIs','AWS','Docker','Terraform','DevOps','Cloud','Backend','Frontend','Machine Learning','PyTorch','Statistics','Data Visualization','Analytics','Figma','Product Design','UX','User Research','Accessibility','Design Systems','Illustration','Typography','Marketing','Copywriting','SEO'];
  window.ambitSkills=Object.freeze(skillPool);
  const interestPool=['Web Development','Backend','Cloud','DevOps','Machine Learning','AI','Data Science','Analytics','Product Design','UX','Accessibility','Marketing','Hackathon','Workshop','Networking','Seminar','Conference'];
  function picker(label,name,options,selected=[]){
    return '<fieldset class="ambit-pool"><legend>'+label+'</legend>'+[...new Set([...options,...selected])].map(value=>'<label><input type="checkbox" name="'+name+'" value="'+escape(value)+'"'+(selected.includes(value)?' checked':'')+'><span>'+escape(value)+'</span></label>').join('')+'</fieldset>';
  }
  function profile(){
    const u=state().user;if(!u)return auth();
    show(window.needsPreferences()?'Personalize your feed':u.name,()=>'<div class="rf-account">'+(window.needsPreferences()?'Choose your skills and interests to unlock job and event matches.':escape(u.email)+' · '+escape(u.role))+'</div>'+
      (u.role==='candidate'?form(field('Career goal','goal',u.goal,{hint:'e.g. Product designer'})+
      (u.hasResume?msg('Resume attached. Choose a new PDF below to replace it.'):'')+resumeInput+
      picker('Your skills','skills',skillPool,u.skills)+
      picker('Your interests','interests',interestPool,u.interests)+
      field('Preferred location','location',u.location)+field('Work arrangement','mode',u.mode,{choices:['','Remote','Hybrid','In person']})+
      field('Experience level','level',u.level,{choices:['','Entry level','Mid level','Senior']}),'Save preferences',async d=>{
        if(window.needsPreferences()&&(!d.skills.length||!d.interests.length)) throw Error('Choose at least one skill and one interest.');
        await prepareResume(d);await mutate('profile',d);dialog.close();
      }):button('Open organizer studio',studio,'primary'))+
      '<div class="rf-foot">'+button('Sign out',logout,'text')+'</div>',u.role==='candidate');
  }
  async function logout(){await mutate('logout');dialog.close();}
  function orgs(id){
    const organizations=state().organizations || [];
    const org=organizations.find(o=>same(o.id,id));
    if(!org){dialog.close();if(location.hash!=='#organizations')location.hash='#organizations';return;}
    if(org)return show(org.name,()=>msg(org.followers+' followers')+followButton(org)+
      '<h3>Open opportunities</h3>'+listRows((state().listings||[]).filter(l=>same(l.org_id,org.id)))+
      button('All organizations',()=>orgs(),'text'));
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
      '<div class="rf-actions">'+(state().user?.role==='organization'?'':application?button('View status · '+application.status,activity,'primary'):expired?msg('Applications closed'):button(l.kind==='job'?'Apply for this job':'Register for event',()=>apply(l),'primary'))+
      (state().user?.role==='organization'?'':button(includes(state().saved,id)?'Unsave':'Save for later',()=>save(id,()=>detail(id))))+
      button('View organization',()=>orgs(l.org_id),'text')+'</div>');
  }
  function apply(l){
    if(!state().user)return auth(false,()=>detail(l.id));
    show(l.kind==='job'?'Apply for '+l.title:'Register for '+l.title,()=>msg('Submitting as '+state().user.name+' · '+state().user.email)+
      (l.kind==='job'?msg(state().user.hasResume?'Your profile resume will be available to the hiring team.':'Add a PDF resume in your profile to share it with the hiring team.'):'')+
      form(field(l.kind==='job'?'Note to the hiring team (optional)':'Message to the organizer (optional)','note','',{area:true}),l.kind==='job'?'Submit application':'Confirm registration',async d=>{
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
  function studio(){
    const u=state().user;if(!u)return auth(true,studio,'organization');
    if(u.role!=='organization')return show('Organizer studio',()=>msg('Sign in with an organization account to publish opportunities and review applicants.')+button('Switch account',async()=>{await mutate('logout');auth(false,studio,'organization');}));
    dialog.close();
    location.hash='#organizer-home';
    document.getElementById('organizer-home').scrollIntoView();
  }
  function ownedPosting(id){
    const user=state().user;
    const item=listing(id);
    return user?.role==='organization' && item && same(item.org_id,user.id) ? item : null;
  }
  function deletePosting(id){
    const item=ownedPosting(id);
    if(!item)return;
    confirmAction('Delete '+item.title+' and its submissions?',async()=>{
      await mutate('listings/'+item.id,{},'DELETE');
      dialog.close();
    },()=>dialog.close());
  }
  function review(a){
    const choices=[...new Set([a.status,'Shortlisted','Accepted','Declined'])];
    const job=listing(a.listing_id)?.kind==='job';
    const note=(a.note||'').trim();
    show(a.name,()=>msg(a.email+' · '+a.title)+(job?'<h3>Candidate resume</h3>'+(a.hasResume?'<a class="rf-btn secondary" download href="/api/applications/'+Number(a.id)+'/resume">Download resume (PDF)</a>':msg('No resume attached.')):'')+
      (note&&!/^i am interested[.!]?$/i.test(note)?'<h3>Candidate note</h3>'+msg(note):'')+msg('Current status: '+a.status)+
      form(field('Update status','status',a.status,{choices}),'Save status',async d=>{
        if(d.status!==a.status)await mutate('applications/'+a.id,d,'PATCH');
        dialog.close();
      }));
  }
  const actions={
    auth:()=>auth(),signup:()=>auth(true),'org-signup':()=>auth(true,undefined,'organization'),
    profile,orgs,studio,detail,activity,save,logout,deletePosting,
    reviewResponse:id=>{const item=state().inbox.find(a=>same(a.id,id));if(item&&ownedPosting(item.listing_id))review(item);}
  };
  window.flow=(action,id)=>run(()=>actions[action]?.(id));
})();


