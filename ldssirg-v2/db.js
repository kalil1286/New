/* =========================================================
   ЛДССИРГ v2 — db.js
   Посты, лайки, комменты, уведомления, ЛС, контент.
   ========================================================= */
const DB = (() => {

  const K = {
    posts:   'ldssirg_v2_posts',
    notifs:  'ldssirg_v2_notifs',
    dms:     'ldssirg_v2_dms',
    content: 'ldssirg_v2_content',
  };

  /* ── утилиты ── */
  function esc(s){
    return (s==null?'':String(s)).replace(/[&<>"']/g,c=>({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }
  function uid(prefix){ return (prefix||'x')+Date.now().toString(36)+Math.random().toString(36).slice(2,7); }
  function nl2br(s){ return esc(s).replace(/\n/g,'<br>'); }

  function timeAgo(ts){
    const d=Date.now()-ts;
    if(d<5000) return 'только что';
    if(d<60000) return Math.floor(d/1000)+' с';
    if(d<3600000) return Math.floor(d/60000)+' мин';
    if(d<86400000) return Math.floor(d/3600000)+' ч';
    if(d<7*86400000) return Math.floor(d/86400000)+' д';
    return new Date(ts).toLocaleDateString('ru-RU',{day:'numeric',month:'short'});
  }

  function timeFull(ts){
    return new Date(ts).toLocaleString('ru-RU',{
      hour:'2-digit',minute:'2-digit',day:'numeric',month:'short',year:'numeric'
    });
  }

  function load(key, fallback){
    if(window.APP_STORAGE) return APP_STORAGE.load(key, fallback);
    try{ const v=JSON.parse(localStorage.getItem(key)); return v==null?fallback:v; }
    catch(e){ return fallback; }
  }
  function save(key, val){
    if(window.APP_STORAGE) APP_STORAGE.save(key, val);
    else localStorage.setItem(key,JSON.stringify(val));
  }
  function remove(key){
    if(window.APP_STORAGE) APP_STORAGE.remove(key);
    else localStorage.removeItem(key);
  }

  /* ============================================================
     КОНТЕНТ
     ============================================================ */
  const CONTENT_DEFAULTS = {
    'site.name':          'ЛДССИРГ',
    'site.tagline':       'Социальная сеть граждан ЛДССИРГ',
    'compose.placeholder':'Что происходит?',
    'compose.official':   'Официальное заявление...',
    'feed.empty':         'Здесь пока пусто. Будьте первым, кто напишет.',
    'official.empty':     'Официальных публикаций пока нет.',
    'notif.empty':        'Уведомлений нет.',
    'login.welcome':      'Добро пожаловать в ЛДССИРГ.',
  };

  function loadContent(){
    return {...CONTENT_DEFAULTS, ...load(K.content,{})};
  }
  function C(key){ return loadContent()[key]||''; }
  function setContent(obj){
    const cur=load(K.content,{});
    const next={...cur,...obj};
    Object.keys(next).forEach(k=>{
      if(next[k]===CONTENT_DEFAULTS[k] || next[k]==null || next[k]==='') delete next[k];
    });
    save(K.content,next);
  }
  function resetContent(){ remove(K.content); }
  function getContentDefaults(){ return {...CONTENT_DEFAULTS}; }

  /* ============================================================
     ПОСТЫ
     ============================================================ */
  function loadPosts(){ return load(K.posts,[]); }
  function savePosts(p){ save(K.posts,p); }

  function seedPosts(){
    if(loadPosts().length>0) return;
    savePosts([
      {id:'p_seed1',authorId:'slip',body:'Граждане! ЛДССИРГ открывает свою социальную сеть. Здесь — официальная позиция.',type:'official',ts:Date.now()-7200000,likes:[],comments:[]},
      {id:'p_seed2',authorId:'slip',body:'Сегодня погода одобрена. Солнце функционирует в штатном режиме.',type:'official',ts:Date.now()-3600000,likes:[],comments:[]},
      {id:'p_seed3',authorId:'slip',body:'Напоминание: критика курса является административным правонарушением согласно указу №47-Б.',type:'feed',ts:Date.now()-1800000,likes:[],comments:[]},
    ]);
  }

  function getPosts(type){
    const posts=loadPosts();
    const list = type ? posts.filter(p=>p.type===type) : posts;
    return [...list].sort((a,b)=>{
      if((b.pinned?1:0)-(a.pinned?1:0)) return (b.pinned?1:0)-(a.pinned?1:0);
      return b.ts-a.ts;
    });
  }

  function getPost(id){ return loadPosts().find(p=>p.id===id)||null; }

  function normalizeImages(images){
    if(!Array.isArray(images)) return [];
    return images
      .filter(src=>typeof src==='string' && /^data:image\/(png|jpe?g|webp|gif);base64,/i.test(src))
      .slice(0,2);
  }

  function addPost(authorId, body, type, images){
    type=type||'feed';
    body=(body||'').trim();
    images=normalizeImages(images);
    if(!body && !images.length) return {ok:false,msg:'Пустой пост'};
    if(body.length>1000) return {ok:false,msg:'Слишком длинно (макс. 1000 символов)'};
    if(!AUTH.canPost(type)) return {ok:false,msg:'Нет прав публиковать в этот раздел'};
    const post={id:uid('p'),authorId,body,type,images,ts:Date.now(),likes:[],comments:[]};
    const posts=loadPosts();
    posts.unshift(post);
    savePosts(posts);
    return {ok:true,post};
  }

  function deletePost(postId, requesterId){
    const requester=AUTH.findUser(requesterId);
    const post=getPost(postId);
    if(!post) return {ok:false,msg:'Пост не найден'};
    if(post.authorId!==requesterId && !(requester&&requester.role==='admin'))
      return {ok:false,msg:'Нет прав'};
    savePosts(loadPosts().filter(p=>p.id!==postId));
    return {ok:true};
  }

  function pinPost(postId, val){
    const posts=loadPosts();
    const p=posts.find(x=>x.id===postId);
    if(!p) return {ok:false};
    p.pinned=!!val;
    savePosts(posts);
    return {ok:true};
  }

  function toggleLike(postId, userId){
    const posts=loadPosts();
    const p=posts.find(x=>x.id===postId);
    if(!p) return {ok:false};
    if(!Array.isArray(p.likes)) p.likes=[];
    const i=p.likes.indexOf(userId);
    let liked;
    if(i===-1){ p.likes.push(userId); liked=true; }
    else{ p.likes.splice(i,1); liked=false; }
    savePosts(posts);
    if(liked && p.authorId!==userId){
      addNotif({toId:p.authorId,type:'like',fromId:userId,postId});
    }
    return {ok:true,liked,count:p.likes.length};
  }

  function addComment(postId, authorId, body){
    body=(body||'').trim();
    if(!body) return {ok:false,msg:'Пустой комментарий'};
    if(body.length>500) return {ok:false,msg:'Слишком длинно (макс. 500)'};
    const posts=loadPosts();
    const p=posts.find(x=>x.id===postId);
    if(!p) return {ok:false,msg:'Пост не найден'};
    if(!Array.isArray(p.comments)) p.comments=[];
    const comment={id:uid('c'),authorId,body,ts:Date.now(),likes:[]};
    p.comments.push(comment);
    savePosts(posts);
    if(p.authorId!==authorId){
      addNotif({toId:p.authorId,type:'comment',fromId:authorId,postId,commentId:comment.id});
    }
    return {ok:true,comment};
  }

  function deleteComment(postId, commentId, requesterId){
    const requester=AUTH.findUser(requesterId);
    const posts=loadPosts();
    const p=posts.find(x=>x.id===postId);
    if(!p) return {ok:false};
    if(!Array.isArray(p.comments)) p.comments=[];
    const c=p.comments.find(x=>x.id===commentId);
    if(!c) return {ok:false};
    if(c.authorId!==requesterId && !(requester&&requester.role==='admin'))
      return {ok:false,msg:'Нет прав'};
    p.comments=p.comments.filter(x=>x.id!==commentId);
    savePosts(posts);
    return {ok:true};
  }

  function toggleCommentLike(postId, commentId, userId){
    const posts=loadPosts();
    const p=posts.find(x=>x.id===postId);
    if(!p) return {ok:false};
    if(!Array.isArray(p.comments)) p.comments=[];
    const c=p.comments.find(x=>x.id===commentId);
    if(!c) return {ok:false};
    if(!Array.isArray(c.likes)) c.likes=[];
    const i=c.likes.indexOf(userId);
    let liked;
    if(i===-1){ c.likes.push(userId); liked=true; }
    else{ c.likes.splice(i,1); liked=false; }
    savePosts(posts);
    return {ok:true,liked,count:c.likes.length};
  }

  /* ============================================================
     УВЕДОМЛЕНИЯ
     ============================================================ */
  function loadNotifs(){ return load(K.notifs,[]); }
  function saveNotifs(n){ save(K.notifs,n); }

  function addNotif({toId,type,fromId,postId,commentId}){
    if(!toId) return null;
    const n={
      id:uid('n'),toId,type,fromId,
      postId:postId||null,commentId:commentId||null,
      ts:Date.now(),read:false
    };
    const notifs=loadNotifs();
    notifs.unshift(n);
    if(notifs.length>200) notifs.length=200;
    saveNotifs(notifs);
    return n;
  }

  function getNotifs(userId){
    return loadNotifs().filter(n=>n.toId===userId).sort((a,b)=>b.ts-a.ts);
  }
  function markNotifsRead(userId){
    const notifs=loadNotifs();
    let changed=false;
    notifs.forEach(n=>{ if(n.toId===userId && !n.read){ n.read=true; changed=true; } });
    if(changed) saveNotifs(notifs);
  }
  function unreadCount(userId){
    return loadNotifs().filter(n=>n.toId===userId && !n.read && n.type!=='dm').length;
  }

  /* ============================================================
     ЛИЧНЫЕ СООБЩЕНИЯ
     ============================================================ */
  function convId(a,b){ return [a,b].sort().join('::'); }

  function loadDMs(){ return load(K.dms,{}); }
  function saveDMs(d){ save(K.dms,d); }

  function sendDM(fromId, toId, body){
    body=(body||'').trim();
    if(!body) return {ok:false,msg:'Пустое сообщение'};
    if(body.length>2000) return {ok:false,msg:'Слишком длинно'};
    if(fromId===toId) return {ok:false,msg:'Нельзя писать себе'};
    if(!AUTH.findUser(toId)) return {ok:false,msg:'Получатель не найден'};

    const dms=loadDMs();
    const cid=convId(fromId,toId);
    if(!dms[cid]){
      dms[cid]={participants:[fromId,toId],messages:[],lastTs:0};
    }
    const msg={id:uid('m'),fromId,body,ts:Date.now(),read:false};
    dms[cid].messages.push(msg);
    dms[cid].lastTs=msg.ts;
    saveDMs(dms);

    addNotif({toId,type:'dm',fromId});
    return {ok:true,msg};
  }

  function getConv(userA, userB){
    const dms=loadDMs();
    const cid=convId(userA,userB);
    return dms[cid]||{participants:[userA,userB],messages:[],lastTs:0};
  }

  function getUserConvs(userId){
    const dms=loadDMs();
    const result=[];
    Object.values(dms).forEach(conv=>{
      if(!conv.participants.includes(userId)) return;
      const other=conv.participants.find(x=>x!==userId);
      const last=conv.messages[conv.messages.length-1]||null;
      const unread=conv.messages.filter(m=>m.fromId!==userId&&!m.read).length;
      result.push({otherId:other,last,unread,lastTs:conv.lastTs||(last?last.ts:0)});
    });
    return result.sort((a,b)=>b.lastTs-a.lastTs);
  }

  function markDMsRead(userA, userB){
    const dms=loadDMs();
    const cid=convId(userA,userB);
    if(!dms[cid]) return;
    let changed=false;
    dms[cid].messages.forEach(m=>{
      if(m.fromId!==userA && !m.read){ m.read=true; changed=true; }
    });
    if(changed) saveDMs(dms);

    const notifs=loadNotifs();
    let nChanged=false;
    notifs.forEach(n=>{
      if(n.toId===userA && n.type==='dm' && n.fromId===userB && !n.read){
        n.read=true; nChanged=true;
      }
    });
    if(nChanged) saveNotifs(notifs);
  }

  function unreadDMs(userId){
    return getUserConvs(userId).reduce((s,c)=>s+c.unread,0);
  }

  /* ============================================================
     HTML карточек
     ============================================================ */
  function postCardHTML(post, currentUserId){
    const author=AUTH.findUser(post.authorId)||{u:post.authorId,name:post.authorId,role:'citizen'};
    const likes=Array.isArray(post.likes)?post.likes:[];
    const comments=Array.isArray(post.comments)?post.comments:[];
    const liked=currentUserId && likes.includes(currentUserId);
    const meta=AUTH.findUser(currentUserId);
    const canDelete = currentUserId && (currentUserId===post.authorId || (meta&&meta.role==='admin'));
    const officialCls = post.type==='official' ? ' official' : '';
    const pinned = post.pinned ? `<div style="color:var(--muted);font-size:13px;display:flex;align-items:center;gap:6px;margin-bottom:4px">📌 Закреплено</div>` : '';
    const media = postImagesHTML(post);

    return `<article class="post${officialCls}" data-id="${post.id}" onclick="openPost('${post.id}')">
  <a href="profile.html?u=${encodeURIComponent(author.u)}" onclick="event.stopPropagation()">${AUTH.avatarHTML(author)}</a>
  <div class="post-col">
    ${pinned}
    <div class="post-head">
      <a class="post-name" href="profile.html?u=${encodeURIComponent(author.u)}" onclick="event.stopPropagation()">${esc(author.name)}</a>
      ${AUTH.roleBadgeHTML(author)}
      <span class="post-handle">@${esc(author.u)}</span>
      <span class="post-sep">·</span>
      <span class="post-time" title="${esc(timeFull(post.ts))}">${timeAgo(post.ts)}</span>
    </div>
    ${post.body ? `<div class="post-text">${nl2br(post.body)}</div>` : ''}
    ${media}
    <div class="post-acts">
      <button class="post-act comment" onclick="event.stopPropagation();openPost('${post.id}')" title="Ответить">
        <span class="pa-icon">${AUTH.ICONS.comment}</span>
        <span>${comments.length||''}</span>
      </button>
      <button class="post-act like${liked?' liked':''}" onclick="event.stopPropagation();toggleLike('${post.id}')" title="Нравится">
        <span class="pa-icon">${AUTH.ICONS.heart}</span>
        <span>${likes.length||''}</span>
      </button>
      ${currentUserId && currentUserId!==post.authorId ? `
        <button class="post-act dm" onclick="event.stopPropagation();openDM('${esc(author.u)}')" title="Написать">
          <span class="pa-icon">${AUTH.ICONS.send}</span>
        </button>` : `<span></span>`}
      ${canDelete ? `
        <button class="post-act more" onclick="event.stopPropagation();confirmDeletePost('${post.id}')" title="Удалить">
          <span class="pa-icon">${AUTH.ICONS.trash}</span>
        </button>` : `<span></span>`}
    </div>
  </div>
</article>`;
  }

  function postImagesHTML(post){
    const images=normalizeImages(post&&post.images);
    if(!images.length) return '';
    return `<div class="post-images count-${images.length}">
      ${images.map(src=>`<img src="${esc(src)}" alt="" loading="lazy">`).join('')}
    </div>`;
  }

  function commentHTML(comment, postId, currentUserId){
    const author=AUTH.findUser(comment.authorId)||{u:comment.authorId,name:comment.authorId,role:'citizen'};
    const likes=Array.isArray(comment.likes)?comment.likes:[];
    const liked=currentUserId && likes.includes(currentUserId);
    const meta=AUTH.findUser(currentUserId);
    const canDelete = currentUserId && (currentUserId===comment.authorId || (meta&&meta.role==='admin'));
    return `<div class="comment" data-id="${comment.id}">
  <a href="profile.html?u=${encodeURIComponent(author.u)}">${AUTH.avatarHTML(author,'sm')}</a>
  <div class="post-col">
    <div class="post-head">
      <a class="post-name" href="profile.html?u=${encodeURIComponent(author.u)}">${esc(author.name)}</a>
      ${AUTH.roleBadgeHTML(author)}
      <span class="post-handle">@${esc(author.u)}</span>
      <span class="post-sep">·</span>
      <span class="post-time">${timeAgo(comment.ts)}</span>
    </div>
    <div class="comment-text">${nl2br(comment.body)}</div>
    <div class="comment-acts">
      <button class="comment-act${liked?' liked':''}" onclick="toggleCommentLike('${postId}','${comment.id}')">
        ${AUTH.ICONS.heart} ${likes.length||''}
      </button>
      ${canDelete ? `<button class="comment-act del" onclick="confirmDeleteComment('${postId}','${comment.id}')">${AUTH.ICONS.trash}</button>` : ''}
    </div>
  </div>
</div>`;
  }

  /* ============================================================
     init
     ============================================================ */
  function init(){ seedPosts(); }

  return {
    init,
    /* контент */
    C, setContent, resetContent, getContentDefaults,
    /* посты */
    getPosts, getPost, addPost, deletePost, pinPost,
    toggleLike, addComment, deleteComment, toggleCommentLike,
    /* уведомления */
    addNotif, getNotifs, markNotifsRead, unreadCount,
    /* ЛС */
    sendDM, getConv, getUserConvs, markDMsRead, unreadDMs,
    /* HTML */
    postCardHTML, commentHTML, postImagesHTML,
    /* утилиты */
    esc, timeAgo, timeFull, uid, nl2br,
  };
})();

/* =========================================================
   Глобальные обёртки для onclick
   ========================================================= */
function toggleLike(postId){
  const u=AUTH.current();
  if(!u){ location.href='login.html?back='+encodeURIComponent(location.pathname+location.search); return; }
  DB.toggleLike(postId,u.u);
  if(typeof refreshFeed==='function') refreshFeed();
  if(typeof renderProfile==='function' && typeof showProfileTab==='function' && typeof profileTab!=='undefined') showProfileTab(profileTab);
  // обновляем счётчик в открытом модале
  if(window._openPostId===postId && typeof openPost==='function') openPost(postId);
}

function confirmDeletePost(postId){
  const u=AUTH.current();
  if(!u) return;
  if(!confirm('Удалить этот пост?')) return;
  const r=DB.deletePost(postId,u.u);
  if(!r.ok){ toast(r.msg,'error'); return; }
  toast('Пост удалён');
  if(typeof refreshFeed==='function') refreshFeed();
  if(typeof showProfileTab==='function' && typeof profileTab!=='undefined') showProfileTab(profileTab);
  if(typeof closeModal==='function') closeModal();
}

function confirmDeleteComment(postId, commentId){
  const u=AUTH.current();
  if(!u) return;
  if(!confirm('Удалить комментарий?')) return;
  DB.deleteComment(postId,commentId,u.u);
  if(window._openPostId===postId && typeof openPost==='function') openPost(postId);
}

function toggleCommentLike(postId,commentId){
  const u=AUTH.current();
  if(!u){ location.href='login.html'; return; }
  DB.toggleCommentLike(postId,commentId,u.u);
  if(window._openPostId===postId && typeof openPost==='function') openPost(postId);
}

function openDM(username){
  location.href='messages.html?u='+encodeURIComponent(username);
}

/* ── toast ── */
function toast(msg, type){
  let t=document.getElementById('toast-el');
  if(!t){
    t=document.createElement('div');
    t.id='toast-el';
    t.className='toast';
    document.body.appendChild(t);
  }
  t.textContent=msg;
  t.className='toast'+(type?' '+type:'');
  // force reflow
  void t.offsetWidth;
  t.classList.add('show');
  clearTimeout(t._tid);
  t._tid=setTimeout(()=>t.classList.remove('show'),2400);
}
