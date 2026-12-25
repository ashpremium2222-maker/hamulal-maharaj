(()=>{
  if(!document.documentElement.classList.contains('auth-locked'))return;
  const overlay=document.createElement('div');overlay.className='login-overlay';
  overlay.innerHTML='<form class="login-card"><img class="login-logo" src="logo.png" alt="HAMULAL MAHARAJ logo"><h1>HAMULAL MAHARAJ</h1><p>Sign in to open your workspace.</p><label>Password<input type="password" name="password" autocomplete="current-password" required autofocus></label><p class="login-error" role="alert"></p><button class="button primary" type="submit">Login</button></form>';
  document.body.append(overlay);
  const form=overlay.querySelector('form'),input=form.elements.password,error=overlay.querySelector('.login-error');
  function unlock(){document.documentElement.classList.remove('auth-locked');overlay.remove();window.dispatchEvent(new Event('workspace-authenticated'));}
  window.openWorkspaceLogin=()=>{document.documentElement.classList.add('auth-locked');document.body.append(overlay);input.focus();};
  form.onsubmit=async e=>{
    e.preventDefault();error.textContent='';
    try{
      const r=await fetch('/api/login',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({password:input.value})});
      if(!r.ok){const d=await r.json();throw Error(d.error||'Login failed.');}
      input.value='';unlock();
    }catch(e){error.textContent=e.message||'Login failed.';}
  };
  fetch('/api/login').then(r=>r.json()).then(d=>{if(d.authenticated)unlock();}).catch(()=>{error.textContent='Login service unavailable.';});
})();
