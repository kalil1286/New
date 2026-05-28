window.APP_STORAGE = (() => {
  const SERVER_KEYS = new Set([
    'ldssirg_v2_users',
    'ldssirg_v2_posts',
    'ldssirg_v2_notifs',
    'ldssirg_v2_dms',
    'ldssirg_v2_content',
  ]);

  function canUseServer(key){
    return SERVER_KEYS.has(key) && location.protocol !== 'file:';
  }

  function localLoad(key, fallback){
    try{
      const raw = localStorage.getItem(key);
      if(raw == null) return fallback;
      const parsed = JSON.parse(raw);
      return parsed == null ? fallback : parsed;
    }catch(e){
      return fallback;
    }
  }

  function localSave(key, value){
    localStorage.setItem(key, JSON.stringify(value));
  }

  function request(method, key, value){
    if(!canUseServer(key)) return null;
    try{
      const xhr = new XMLHttpRequest();
      xhr.open(method, '/api/store/' + encodeURIComponent(key), false);
      xhr.setRequestHeader('Accept', 'application/json');
      if(method === 'PUT') xhr.setRequestHeader('Content-Type', 'application/json');
      xhr.send(method === 'PUT' ? JSON.stringify({ value }) : null);
      if(xhr.status < 200 || xhr.status >= 300) return null;
      return xhr.responseText ? JSON.parse(xhr.responseText) : { ok: true };
    }catch(e){
      return null;
    }
  }

  function load(key, fallback){
    const remote = request('GET', key);
    if(remote && remote.ok){
      if(remote.exists) return remote.value == null ? fallback : remote.value;

      const localValue = localLoad(key, undefined);
      if(localValue !== undefined){
        save(key, localValue);
        return localValue;
      }
      return fallback;
    }
    return localLoad(key, fallback);
  }

  function save(key, value){
    const remote = request('PUT', key, value);
    if(remote && remote.ok){
      localStorage.removeItem(key);
      return true;
    }
    localSave(key, value);
    return false;
  }

  function remove(key){
    request('DELETE', key);
    localStorage.removeItem(key);
  }

  return { load, save, remove };
})();
