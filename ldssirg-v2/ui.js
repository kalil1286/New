/* =========================================================
   ЛДССИРГ v2 — ui.js
   Единая навигация: левый сайдбар + правая колонка + мобильный таб-бар.
   Подключается ПОСЛЕ auth.js и db.js.
   ========================================================= */
const UI = (() => {

  function renderSidebar(activeKey){
    const me = AUTH.current();
    const I = AUTH.ICONS;

    const items = [
      {key:'home',     label:'Главная',         icon:I.home,   href:'index.html?tab=feed'},
      {key:'notif',    label:'Уведомления',     icon:I.bell,   href:'index.html?tab=notifs',   loggedOnly:true, badge:me?DB.unreadCount(me.u):0},
      {key:'messages', label:'Сообщения',       icon:I.mail,   href:'messages.html', loggedOnly:true, badge:me?DB.unreadDMs(me.u):0},
      {key:'profile',  label:'Профиль',         icon:I.user,   href: me ? 'profile.html?u='+encodeURIComponent(me.u) : 'login.html', loggedOnly:true},
      {key:'admin',    label:'Админ',            icon:I.shield, href:'admin.html', adminOnly:true},
    ];

    const itemsHTML = items.map(it => {
      if(it.loggedOnly && !me) return '';
      if(it.adminOnly && !AUTH.isAdmin()) return '';
      const isActive = it.key===activeKey ? ' active' : '';
      const badgeHTML = (it.badge && it.badge>0)
        ? `<span class="nav-badge">${it.badge>99?'99+':it.badge}</span>` : '';
      return `<a class="nav-item${isActive}" href="${it.href}" data-nav="${it.key}">
        <span class="nav-icon">${it.icon}</span>
        <span class="nav-label">${it.label}</span>
        ${badgeHTML}
      </a>`;
    }).join('');

    const userBoxHTML = me ? `
      <div class="sidebar-spacer"></div>
      <a class="sidebar-user" href="profile.html?u=${encodeURIComponent(me.u)}" title="${AUTH.esc(me.name)}">
        ${AUTH.avatarHTML(me)}
        <div class="su-info">
          <div class="su-name">${AUTH.esc(me.name)} ${AUTH.roleBadgeHTML(me)}</div>
          <div class="su-handle">@${AUTH.esc(me.u)}</div>
        </div>
        <span class="su-dots" onclick="event.preventDefault();event.stopPropagation();if(confirm('Выйти из аккаунта?')){AUTH.logout();location.href='index.html'}">···</span>
      </a>
    ` : `
      <div class="sidebar-spacer"></div>
      <div class="sidebar-login">
        <div class="sl-title">Не вошли в аккаунт</div>
        <div class="sl-sub">Войдите, чтобы публиковать посты и общаться.</div>
        <a class="btn btn-full" href="login.html">Войти</a>
      </div>
    `;

    const postBtn = me ? `<button class="post-btn" onclick="UI.openCompose()">Опубликовать</button>` : '';

    return `
      <nav class="sidebar">
        <a class="brand" href="index.html?tab=feed">
          <img src="flag.png" alt="">
          <span class="brand-text">ЛДССИРГ</span>
        </a>
        ${itemsHTML}
        ${postBtn}
        ${userBoxHTML}
      </nav>
    `;
  }

  function renderRight(opts){
    opts = opts || {};
    const me = AUTH.current();

    // Виджет: «Кого подписать в гражданство» — список других пользователей
    const others = AUTH.listUsers()
      .filter(u => !me || u.u!==me.u)
      .slice(0,5);

    const sugHTML = others.map(u => `
      <a class="suggest-item" href="profile.html?u=${encodeURIComponent(u.u)}">
        ${AUTH.avatarHTML(u,'sm')}
        <div class="si-info">
          <div class="si-name">${AUTH.esc(u.name)} ${AUTH.roleBadgeHTML(u)}</div>
          <div class="si-handle">@${AUTH.esc(u.u)}</div>
        </div>
      </a>
    `).join('') || '<div style="padding:16px;color:var(--muted);font-size:14px">Других граждан пока нет.</div>';

    // Виджет официальных постов
    const official = DB.getPosts('official').slice(0,3);
    const offHTML = official.length ? official.map(p => `
      <div class="widget-item" onclick="location.href='index.html'">
        <div style="color:var(--muted);font-size:13px;margin-bottom:2px">Официальное</div>
        <div style="color:var(--text-strong);font-weight:700;font-size:15px;line-height:1.3">
          ${AUTH.esc(p.body.slice(0,80))}${p.body.length>80?'…':''}
        </div>
        <div style="color:var(--muted);font-size:13px;margin-top:4px">${DB.timeAgo(p.ts)}</div>
      </div>
    `).join('') : '<div style="padding:16px;color:var(--muted);font-size:14px">Пока тишина.</div>';

    return `
      <aside class="right">
        <div class="search-wrap">
          <input class="search-input" type="search" placeholder="Поиск" oninput="UI.search(this.value)">
        </div>
        <div class="widget">
          <div class="widget-title">Официальное</div>
          ${offHTML}
        </div>
        <div class="widget">
          <div class="widget-title">Граждане</div>
          ${sugHTML}
        </div>
      </aside>
    `;
  }

  function renderMobileNav(activeKey){
    const me = AUTH.current();
    const I = AUTH.ICONS;
    const items = [
      {key:'home', icon:I.home, href:'index.html'},
      {key:'notif', icon:I.bell, href:'index.html?tab=notifs', loggedOnly:true},
      {key:'messages', icon:I.mail, href:'messages.html', loggedOnly:true},
      {key:'profile', icon:I.user, href: me?'profile.html?u='+encodeURIComponent(me.u):'login.html'},
    ];
    return `<nav class="mobile-nav">${items.map(it => {
      if(it.loggedOnly && !me) return '';
      return `<a href="${it.href}" class="${it.key===activeKey?'active':''}">${it.icon}</a>`;
    }).join('')}</nav>`;
  }

  /* мини-функции для inline-вызовов */
  function search(query){
    query=(query||'').trim();
    if(!query) return;
    // простой поиск по логину: переход к профилю
    if(query.length>=2){
      // ничего не делаем в realtime, просто показываем подсказку
    }
  }

  /* Открыть форму публикации (на главной — фокус на textarea, в других — переход) */
  function openCompose(){
    if(location.pathname.endsWith('index.html') || location.pathname.endsWith('/') ){
      const ta=document.getElementById('compose-text');
      if(ta){ ta.focus(); window.scrollTo({top:0,behavior:'smooth'}); return; }
    }
    location.href='index.html#compose';
  }

  /* Установить layout страницы: вставляет sidebar+main+right в body */
  function setupLayout(opts){
    opts = opts || {};
    const activeKey = opts.active || 'home';

    // body должен содержать только <div id="app-root"></div> и <script>-блоки
    const root = document.getElementById('app-root');
    if(!root) return;

    root.outerHTML = `
      <div class="app">
        ${renderSidebar(activeKey)}
        <main class="main${opts.mainClass?' '+opts.mainClass:''}" id="main-content">${opts.mainHTML||''}</main>
        ${opts.noRight ? '' : renderRight(opts)}
      </div>
      ${renderMobileNav(activeKey)}
    `;
  }

  return {
    renderSidebar, renderRight, renderMobileNav,
    setupLayout, openCompose, search,
  };
})();
