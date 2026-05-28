/* =========================================================
   ЛДССИРГ v2 — auth.js
   Логин/регистрация/роли. Пользователи хранятся на сервере через APP_STORAGE,
   сессия остается локальной для каждого браузера.
   ========================================================= */
const AUTH = (() => {
  const USERS_KEY = 'ldssirg_v2_users';
  const SESS_KEY  = 'ldssirg_v2_session';

  const SUPREME = { u:'slip', name:'Эль Президенте Слип', role:'admin', supreme:true };
  const SUPREME_PASS = 'slip2026';

  function hash(s){
    let h = 5381;
    for(let i=0;i<s.length;i++){ h=((h<<5)+h)^s.charCodeAt(i); }
    return 'h'+(h>>>0).toString(16);
  }

  function esc(s){
    return (s==null?'':String(s)).replace(/[&<>"']/g,c=>({
      '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'
    }[c]));
  }

  function loadUsers(){
    let users=[];
    try{
      users = window.APP_STORAGE
        ? APP_STORAGE.load(USERS_KEY, [])
        : JSON.parse(localStorage.getItem(USERS_KEY)) || [];
    }catch(e){ users=[]; }
    if(!users.some(x=>x.u===SUPREME.u)){
      users.unshift({
        ...SUPREME,
        p:hash(SUPREME_PASS),
        bio:'Верховный правитель ЛДССИРГ. Единственный легитимный президент.',
        mcName:'',
        created:Date.now()
      });
      saveUsers(users);
    }
    return users;
  }
  function saveUsers(u){
    if(window.APP_STORAGE) APP_STORAGE.save(USERS_KEY, u);
    else localStorage.setItem(USERS_KEY,JSON.stringify(u));
  }

  function findUser(username){
    const uname=(username||'').trim().toLowerCase();
    if(!uname) return null;
    return loadUsers().find(x=>x.u.toLowerCase()===uname)||null;
  }

  function register(username, pass){
    username=(username||'').trim();
    if(!/^[A-Za-zА-Яа-яЁё0-9_]{3,20}$/.test(username))
      return {ok:false,msg:'Логин: 3–20 символов, буквы/цифры/_'};
    if((pass||'').length<4)
      return {ok:false,msg:'Пароль слишком короткий (минимум 4 символа)'};
    if(findUser(username))
      return {ok:false,msg:'Такой логин уже занят'};
    const users=loadUsers();
    const user={
      u:username, name:username, role:'citizen',
      p:hash(pass), bio:'', mcName:'',
      created:Date.now()
    };
    users.push(user);
    saveUsers(users);
    setSession(username);
    return {ok:true,user};
  }

  function login(username, pass){
    const user=findUser(username);
    if(!user||user.p!==hash(pass))
      return {ok:false,msg:'Неверный логин или пароль'};
    if(user.banned)
      return {ok:false,msg:'Аккаунт заблокирован: '+(user.banReason||'без указания причины')};
    setSession(user.u);
    return {ok:true,user};
  }

  function setSession(username){ localStorage.setItem(SESS_KEY,username); }
  function logout(){ localStorage.removeItem(SESS_KEY); }

  function current(){
    const uname=localStorage.getItem(SESS_KEY);
    if(!uname) return null;
    return findUser(uname);
  }
  function isLogged(){ return !!current(); }
  function isAdmin(){ const u=current(); return !!u&&u.role==='admin'; }
  function isOfficial(){ const u=current(); return !!u&&(u.role==='admin'||u.role==='official'); }

  function canPost(type){
    const u=current();
    if(!u) return false;
    if(u.banned) return false;
    if(type==='official') return isOfficial();
    return true;
  }

  function updateProfile(patch){
    const u=current();
    if(!u) return {ok:false,msg:'Не авторизован'};
    const users=loadUsers();
    const idx=users.findIndex(x=>x.u===u.u);
    if(idx===-1) return {ok:false,msg:'Пользователь не найден'};
    const allowed=['name','bio','mcName'];
    allowed.forEach(k=>{
      if(patch[k]!==undefined){
        const v=(''+patch[k]).trim();
        if(k==='name') users[idx][k]=v.slice(0,40)||u.u;
        else if(k==='bio') users[idx][k]=v.slice(0,200);
        else if(k==='mcName') users[idx][k]=v.slice(0,16);
      }
    });
    saveUsers(users);
    return {ok:true,user:users[idx]};
  }

  function listUsers(){ return loadUsers(); }

  function setRole(username, role){
    if(!isAdmin()) return {ok:false,msg:'Нет прав'};
    if(!['citizen','official','admin'].includes(role)) return {ok:false,msg:'Неверная роль'};
    const users=loadUsers();
    const user=users.find(x=>x.u===username);
    if(!user) return {ok:false,msg:'Пользователь не найден'};
    if(user.supreme) return {ok:false,msg:'Эль Президенте неприкосновенен'};
    user.role=role;
    saveUsers(users);
    return {ok:true};
  }

  function banUser(username, reason){
    if(!isAdmin()) return {ok:false,msg:'Нет прав'};
    const users=loadUsers();
    const user=users.find(x=>x.u===username);
    if(!user) return {ok:false,msg:'Пользователь не найден'};
    if(user.supreme) return {ok:false,msg:'Эль Президенте неприкосновенен'};
    user.banned=true;
    user.banReason=reason||'Нарушение правил';
    user.bannedAt=Date.now();
    saveUsers(users);
    return {ok:true};
  }

  function unbanUser(username){
    if(!isAdmin()) return {ok:false,msg:'Нет прав'};
    const users=loadUsers();
    const user=users.find(x=>x.u===username);
    if(!user) return {ok:false,msg:'Пользователь не найден'};
    delete user.banned; delete user.banReason; delete user.bannedAt;
    saveUsers(users);
    return {ok:true};
  }

  /* Дать/убрать галочку верификации (отдельно от роли) */
  function setVerified(username, val){
    if(!isAdmin()) return {ok:false,msg:'Нет прав'};
    const users=loadUsers();
    const user=users.find(x=>x.u===username);
    if(!user) return {ok:false,msg:'Пользователь не найден'};
    if(val){ user.verified=true; user.verifiedAt=Date.now(); }
    else { delete user.verified; delete user.verifiedAt; }
    saveUsers(users);
    return {ok:true};
  }

  function deleteUser(username){
    if(!isAdmin()) return {ok:false,msg:'Нет прав'};
    const user=findUser(username);
    if(user&&user.supreme) return {ok:false,msg:'Эль Президенте неудаляем'};
    saveUsers(loadUsers().filter(x=>x.u!==username));
    const c=current();
    if(c&&c.u===username) logout();
    return {ok:true};
  }

  /* --- HTML-хелперы --- */

  function avatarHTML(user, size){
    const sizeCls = size==='sm'?' sm':size==='lg'?' lg':size==='xl'?' xl':'';
    if(!user) return `<div class="avatar${sizeCls}">?</div>`;
    const mc=(user.mcName||'').trim();
    const initial = ((user.name||user.u||'?')[0]||'?').toUpperCase();
    if(mc){
      const px = size==='xl'?256:size==='lg'?96:size==='sm'?64:80;
      const safeMc = encodeURIComponent(mc);
      const safeInitial = esc(initial);
      return `<div class="avatar${sizeCls}"><img class="mc-head" src="https://mc-heads.net/avatar/${safeMc}/${px}" alt="" onerror="this.parentNode.innerHTML='${safeInitial}'"></div>`;
    }
    return `<div class="avatar${sizeCls}">${esc(initial)}</div>`;
  }

  /* SVG-значок верификации (как у X).
     Любой пользователь может быть verified (admin даёт галочку).
     Роли подсвечивают галочку особым цветом. */
  function roleBadgeHTML(user){
    if(!user) return '';
    const check = `<svg viewBox="0 0 22 22"><path d="M20.396 11c-.018-.646-.215-1.275-.57-1.816-.354-.54-.852-.972-1.438-1.246.223-.607.27-1.264.14-1.897-.131-.634-.437-1.218-.882-1.687-.47-.445-1.053-.75-1.687-.882-.633-.13-1.29-.083-1.897.14-.273-.587-.704-1.086-1.245-1.44S11.647 1.62 11 1.604c-.646.017-1.273.213-1.813.568s-.969.854-1.24 1.44c-.608-.223-1.267-.272-1.902-.14-.635.13-1.22.436-1.69.882-.445.47-.749 1.055-.878 1.688-.13.633-.08 1.29.144 1.896-.587.274-1.087.705-1.443 1.245-.356.54-.555 1.17-.574 1.817.02.647.218 1.276.574 1.817.356.54.856.972 1.443 1.245-.224.606-.274 1.263-.144 1.896.13.634.433 1.218.877 1.688.47.443 1.054.747 1.687.878.633.132 1.29.084 1.897-.136.274.586.705 1.084 1.246 1.439.54.354 1.17.551 1.816.569.647-.016 1.276-.213 1.817-.567s.972-.854 1.245-1.44c.604.239 1.266.296 1.903.164.636-.132 1.22-.447 1.68-.907.46-.46.776-1.044.908-1.681s.075-1.299-.165-1.903c.586-.274 1.084-.705 1.439-1.246.354-.54.551-1.17.569-1.816zM9.662 14.85l-3.429-3.428 1.293-1.302 2.072 2.072 4.4-4.794 1.347 1.246z"/></svg>`;
    if(user.supreme) return `<span class="role-badge supreme" title="Президент">${check}</span>`;
    if(user.role==='admin') return `<span class="role-badge admin" title="Админ">${check}</span>`;
    if(user.role==='official') return `<span class="role-badge official" title="Представитель государства">${check}</span>`;
    if(user.verified) return `<span class="role-badge verified" title="Верифицированный аккаунт">${check}</span>`;
    return '';
  }

  /* --- SVG-иконки навигации (из Feather) --- */
  const ICONS = {
    home:    '<svg viewBox="0 0 24 24"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>',
    search:  '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>',
    bell:    '<svg viewBox="0 0 24 24"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    mail:    '<svg viewBox="0 0 24 24"><path d="M4 4h16c1.1 0 2 .9 2 2v12c0 1.1-.9 2-2 2H4c-1.1 0-2-.9-2-2V6c0-1.1.9-2 2-2z"/><polyline points="22,6 12,13 2,6"/></svg>',
    user:    '<svg viewBox="0 0 24 24"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    shield:  '<svg viewBox="0 0 24 24"><path d="M12 2L4 5v6c0 5 3.5 9.5 8 11 4.5-1.5 8-6 8-11V5l-8-3z"/></svg>',
    logout:  '<svg viewBox="0 0 24 24"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>',
    login:   '<svg viewBox="0 0 24 24"><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/><polyline points="10 17 15 12 10 7"/><line x1="15" y1="12" x2="3" y2="12"/></svg>',
    heart:   '<svg viewBox="0 0 24 24"><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>',
    comment: '<svg viewBox="0 0 24 24"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>',
    send:    '<svg viewBox="0 0 24 24"><path d="M22 2L11 13"/><path d="M22 2l-7 20-4-9-9-4 20-7z"/></svg>',
    more:    '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/><circle cx="5" cy="12" r="1"/></svg>',
    trash:   '<svg viewBox="0 0 24 24"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>',
    plus:    '<svg viewBox="0 0 24 24"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>',
    image:   '<svg viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2" ry="2"/><circle cx="8.5" cy="8.5" r="1.5"/><path d="M21 15l-5-5L5 21"/></svg>',
    edit:    '<svg viewBox="0 0 24 24"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>',
    back:    '<svg viewBox="0 0 24 24"><line x1="19" y1="12" x2="5" y2="12"/><polyline points="12 19 5 12 12 5"/></svg>',
    feather: '<svg viewBox="0 0 24 24"><path d="M20.24 12.24a6 6 0 0 0-8.49-8.49L5 10.5V19h8.5z"/><line x1="16" y1="8" x2="2" y2="22"/><line x1="17.5" y1="15" x2="9" y2="15"/></svg>',
  };

  return {
    register, login, logout,
    current, isLogged, isAdmin, isOfficial, canPost,
    updateProfile, listUsers, findUser,
    setRole, setVerified, banUser, unbanUser, deleteUser,
    avatarHTML, roleBadgeHTML, esc,
    ICONS, SUPREME_PASS
  };
})();
