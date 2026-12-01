const $=id=>document.getElementById(id);
const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
window.state={listings:[],saved:[],organizations:[],applications:[],following:[],inbox:[],user:null};
window.needsPreferences=()=>window.state.user?.role==='candidate'&&(!window.state.user.skills?.length||!window.state.user.interests?.length);
let page='discover', category='All';
function selectPage(next,scroll=true){
 page=['jobs','events'].includes(next)?next:'discover';category='All';$('query').value='';$('mode').value='';render();
 if(scroll)$('board').scrollIntoView({block:'start'});
}
function render(){
 const {listings,user,saved}=window.state;
 const setup=window.needsPreferences();
 $('welcome').hidden=Boolean(user);
 $('setup').hidden=!setup;
 $('member').hidden=!user||setup;
 $('membernav').hidden=$('member').hidden;
 $('account').textContent=user?user.name:'Sign in ↗';$('account').dataset.flow=user?'profile':'auth';
 document.querySelectorAll('nav [data-page]').forEach(b=>b.setAttribute('aria-current',String(b.dataset.page===page)));
 $('boardtitle').textContent={jobs:'Explore jobs',events:'Explore events',discover:'Opportunity board'}[page];
 const base=listings.filter(x=>page==='discover'||x.kind===(page==='jobs'?'job':'event'));
 const options=page==='discover'?['All','Full-time','Internship','Events']:['All',...new Set(base.map(x=>x.category))];
 $('tabs').innerHTML=options.map(v=>'<button data-category="'+safe(v)+'" aria-pressed="'+(v===category)+'">'+safe(({All:'All opportunities','Full-time':'Full-time jobs',Internship:'Internships'})[v]||v)+'</button>').join('');
 const q=$('query').value.trim().toLowerCase();
 const rows=base.filter(x=>(category==='All'||x.category===category||(category==='Events'&&x.kind==='event'))&&(!$('mode').value||x.mode===$('mode').value)&&[x.title,x.org,x.location,x.category,...x.skills].join(' ').toLowerCase().includes(q));
 $('count').textContent=rows.length+' results';
 $('matchcopy').textContent=user?.skills?.length?'Your feed uses your skills and interests. Open an opportunity to see why it matches.':'Add your interests and skills to discover roles that fit you.';
 $('cards').innerHTML=rows.map(x=>{
 const palette=['#d7e6d5','#eadfce','#f0e5c8','#d5e5de'];const n=x.org.length%4;
 return '<article class="card"><div class="cardtop"><span class="monogram" style="--t:'+palette[n]+'">'+safe(x.org.split(' ').map(w=>w[0]).slice(0,2).join(''))+'</span><div><div class="orgname">'+safe(x.org)+'</div><span class="type">'+safe(x.category)+'</span></div><button data-flow="save" data-id="'+Number(x.id)+'" class="save" aria-label="Save '+safe(x.title)+'" aria-pressed="'+saved.includes(x.id)+'"><svg viewBox="0 0 20 22" fill="'+(saved.includes(x.id)?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.7"><path d="M4 2h12v17l-6-4-6 4z"/></svg></button></div><button class="rolename" data-flow="detail" data-id="'+Number(x.id)+'">'+safe(x.title)+'</button><div class="meta">'+[x.location,x.mode,x.compensation].filter((v,i,a)=>v&&a.indexOf(v)===i).map(safe).join(' &nbsp;·&nbsp; ')+'</div><div class="cardfoot">'+x.skills.slice(0,3).map(v=>'<span class="tag">'+safe(v)+'</span>').join('')+(x.score!=null?'<span class="match">'+Number(x.score)+'% match</span>':'')+'</div></article>'
 }).join('')||'<p class="empty">No opportunities match these filters. Try another search or category.</p>';
}
window.refresh=async function(){const res=await fetch('/api/state');if(!res.ok)throw Error('Could not load opportunities');window.state=await res.json();render()};
document.addEventListener('click',e=>{const b=e.target.closest('[data-page],[data-category],[data-flow]');if(!b||b.closest('dialog'))return;if(b.dataset.page){location.hash=b.dataset.page;selectPage(b.dataset.page)}else if(b.dataset.category){category=b.dataset.category;render()}else if(b.dataset.flow)window.flow(b.dataset.flow,b.dataset.id?Number(b.dataset.id):undefined)});
window.addEventListener('hashchange',()=>{if(['','#discover','#jobs','#events'].includes(location.hash))selectPage(location.hash.slice(1),Boolean(window.state.user))});
$('query').oninput=render;$('mode').onchange=render;selectPage(location.hash.slice(1),false);window.refresh().catch(()=>$('cards').textContent='Unable to load opportunities. Refresh to try again.');



