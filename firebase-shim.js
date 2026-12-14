/* Mantenimiento de autos — capa de conexión con Firebase.
   Reemplaza la base de datos de Claude por Cloud Firestore y agrega
   inicio de sesión con Google, roles (administrador / usuario),
   descargas e impresión para la versión web publicada en Vercel. */
(function () {
  'use strict';
  var cfg = window.FIREBASE_CONFIG || {};
  var ADMIN_COLS = ['caja', 'documentos', 'config'];
  var state = { user: null, email: '', isAdmin: false, isMember: false };
  var readyResolve, ready = new Promise(function (r) { readyResolve = r; });
  var dbWrapped = null;

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }

  /* ---------- pantalla de acceso ---------- */
  var css = '#fbGate[hidden]{display:none!important}' +
    '#fbGate{position:fixed;inset:0;z-index:60;background:linear-gradient(160deg,#0b3fa8,#062a75);color:#fff;display:grid;place-items:center;padding:20px;font:16px/1.5 Barlow,system-ui,sans-serif}' +
    '#fbGate .card{background:#fff;color:#0f1a2e;border-radius:20px;padding:28px 24px;width:min(420px,100%);box-shadow:0 20px 50px rgba(0,0,0,.35);text-align:center}' +
    '#fbGate h1{font:700 30px/1.1 "Barlow Condensed",sans-serif;margin:0 0 6px}#fbGate p{margin:8px 0;color:#4a5668}' +
    '#fbGate button{width:100%;min-height:48px;border-radius:12px;border:1px solid #062a75;background:linear-gradient(180deg,#3d72e6,#0b3fa8);color:#fff;font:600 17px Barlow,sans-serif;cursor:pointer;margin-top:14px;box-shadow:0 4px 0 #062a75}' +
    '#fbGate button.sec{background:#fff;color:#0b3fa8;border-color:#aab4c8;box-shadow:0 4px 0 #aab4c8}' +
    '#fbGate input{width:100%;min-height:46px;border:1px solid #c7d0e0;border-radius:10px;padding:0 12px;font:16px Barlow,sans-serif;margin-top:10px}' +
    '#fbGate .err{color:#c4320a;font-size:14px;min-height:20px}#fbGate .plate{display:inline-block;border:3px solid #111;border-radius:8px;overflow:hidden;margin-bottom:12px}' +
    '#fbGate .plate i{display:block;background:#0b3fa8;color:#fff;font:600 9px Barlow,sans-serif;font-style:normal;padding:3px 0;letter-spacing:.06em}#fbGate .plate b{display:block;font:700 30px/1.1 "Barlow Condensed",sans-serif;letter-spacing:.08em;padding:0 16px}' +
    '#fbGate details{text-align:left;margin-top:14px;font-size:14px}#fbGate code{background:#eef2f8;padding:1px 5px;border-radius:4px}';
  function gate(html) {
    var g = document.getElementById('fbGate');
    if (!g) {
      var st = document.createElement('style'); st.textContent = css; document.head.appendChild(st);
      g = document.createElement('div'); g.id = 'fbGate'; g.setAttribute('role', 'dialog'); g.setAttribute('aria-modal', 'true');
      (document.body || document.documentElement).appendChild(g);
    }
    g.innerHTML = '<div class="card"><div class="plate"><i>REPÚBLICA ARGENTINA</i><b>AUTOS</b></div>' + html + '</div>';
    g.hidden = false; return g;
  }
  function hideGate() { var g = document.getElementById('fbGate'); if (g) g.hidden = true; }
  function whenBody(fn) { if (document.body) fn(); else document.addEventListener('DOMContentLoaded', fn); }

  function showConfigMissing() {
    gate('<h1>Falta configurar Firebase</h1><p>Completá el archivo <code>firebase-config.js</code> con los datos de tu proyecto de Firebase (Configuración del proyecto → Tus apps → App web).</p><p>Los pasos completos están en el archivo <code>README.md</code> del repositorio.</p>');
  }
  function showLogin(msg) {
    var g = gate('<h1>Mantenimiento de autos</h1><p>Ingresá con tu cuenta para ver y cargar los datos.</p>' +
      '<button id="fbGoogle">Ingresar con Google</button>' +
      '<details><summary>Ingresar con email y contraseña</summary><input id="fbMail" type="email" placeholder="Email" autocomplete="email"><input id="fbPass" type="password" placeholder="Contraseña" autocomplete="current-password"><button class="sec" id="fbMailBtn">Ingresar</button></details>' +
      '<p class="err" id="fbErr">' + esc(msg || '') + '</p>');
    var err = g.querySelector('#fbErr');
    g.querySelector('#fbGoogle').onclick = function () {
      var prov = new firebase.auth.GoogleAuthProvider(); prov.setCustomParameters({ prompt: 'select_account' });
      firebase.auth().signInWithPopup(prov).catch(function (e) {
        if (e && (e.code === 'auth/popup-blocked' || e.code === 'auth/operation-not-supported-in-this-environment')) return firebase.auth().signInWithRedirect(prov);
        err.textContent = textoError(e);
      });
    };
    g.querySelector('#fbMailBtn').onclick = function () {
      var m = g.querySelector('#fbMail').value.trim(), p = g.querySelector('#fbPass').value;
      if (!m || !p) { err.textContent = 'Completá email y contraseña.'; return; }
      firebase.auth().signInWithEmailAndPassword(m, p).catch(function (e) { err.textContent = textoError(e); });
    };
  }
  function showNoAccess(email) {
    var g = gate('<h1>Sin acceso</h1><p>La cuenta <b>' + esc(email) + '</b> no está habilitada para usar la app.</p><p>Pedile al administrador que te agregue en <b>Usuarios habilitados</b>.</p><button class="sec" id="fbOut">Usar otra cuenta</button>');
    g.querySelector('#fbOut').onclick = function () { firebase.auth().signOut(); };
  }
  function textoError(e) {
    var c = e && e.code || '';
    if (c.indexOf('wrong-password') >= 0 || c.indexOf('invalid-credential') >= 0 || c.indexOf('user-not-found') >= 0) return 'Email o contraseña incorrectos.';
    if (c.indexOf('unauthorized-domain') >= 0) return 'Este dominio no está autorizado en Firebase (Authentication → Configuración → Dominios autorizados).';
    if (c.indexOf('popup-closed') >= 0) return 'Se cerró la ventana de inicio de sesión.';
    if (c.indexOf('network') >= 0) return 'Sin conexión. Revisá internet.';
    return 'No se pudo ingresar (' + c + ').';
  }

  /* ---------- base de datos ---------- */
  function emptyQuery() {
    return {
      onSnapshot: function (next) { setTimeout(function () { next({ docs: [], size: 0, empty: true, metadata: { fromCache: false, hasPendingWrites: false }, docChanges: function () { return []; } }); }); return function () {}; },
      get: function () { return Promise.resolve({ docs: [], size: 0, empty: true }); },
      where: function () { return emptyQuery(); }, orderBy: function () { return emptyQuery(); }, limit: function () { return emptyQuery(); }
    };
  }
  function deniedDoc(path) {
    var rej = function () { return Promise.reject({ code: 'permission-denied', message: 'Solo el administrador puede modificar ' + path }); };
    return { id: path.split('/').pop(), path: path, get: function () { return Promise.resolve({ exists: false, data: function () {} }); },
      onSnapshot: function (next) { setTimeout(function () { next({ exists: false, data: function () {}, metadata: { fromCache: false } }); }); return function () {}; },
      set: rej, update: rej, delete: rej };
  }
  function isAdminPath(p) { return ADMIN_COLS.indexOf(String(p).split('/')[0]) >= 0; }
  function wrapDb(fs) {
    return {
      collection: function (p) {
        if (!state.isAdmin && isAdminPath(p)) { var q = emptyQuery(); q.doc = function (id) { return deniedDoc(p + '/' + id); }; q.path = p; return q; }
        return fs.collection(p);
      },
      doc: function (p) { return (!state.isAdmin && isAdminPath(p)) ? deniedDoc(p) : fs.doc(p); }
    };
  }

  /* ---------- menú: usuario, usuarios habilitados, cerrar sesión ---------- */
  function addMenu() {
    var dd = document.getElementById('ddMenu'); if (!dd || document.getElementById('fbUser')) return;
    var salir = document.getElementById('ddSalir');
    var info = document.createElement('div'); info.id = 'fbUser';
    info.style.cssText = 'padding:8px 12px;font-size:13px;color:var(--mute);border-top:1px solid var(--line);margin-top:4px;overflow-wrap:anywhere';
    info.textContent = (state.isAdmin ? 'Administrador · ' : 'Usuario · ') + state.email;
    var out = document.createElement('a'); out.href = '#inicio'; out.setAttribute('role', 'menuitem'); out.textContent = 'Cerrar sesión';
    out.onclick = function (e) { e.preventDefault(); firebase.auth().signOut().then(function () { location.hash = 'inicio'; location.reload(); }); };
    if (state.isAdmin) {
      var us = document.createElement('a'); us.href = '#inicio'; us.setAttribute('role', 'menuitem'); us.textContent = 'Usuarios habilitados';
      us.onclick = function (e) { e.preventDefault(); usuariosDlg(); };
      dd.insertBefore(us, salir);
    }
    dd.insertBefore(out, salir); dd.appendChild(info);
  }
  function usuariosDlg() {
    var fs = firebase.firestore(), ov = document.getElementById('ov'), dlg = document.getElementById('dlg');
    function cerrar() { ov.classList.add('hidden'); dlg.innerHTML = ''; }
    function pintar() {
      Promise.all([fs.collection('usuarios').get(), fs.collection('admins').get()]).then(function (r) {
        var us = r[0].docs.map(function (d) { return d.id; }), ad = r[1].docs.map(function (d) { return d.id; });
        dlg.innerHTML = '<form novalidate><h3>Usuarios habilitados</h3><p class="hint2" style="margin-top:0">Las personas de esta lista pueden ingresar y cargar vehículos, ítems, services, insumos y contactos. Los administradores además ven la caja chica y la documentación.</p>' +
          '<table><tbody>' + ad.map(function (e) { return '<tr><td>' + esc(e) + '</td><td><b>Administrador</b></td><td></td></tr>'; }).join('') +
          us.map(function (e) { return '<tr><td>' + esc(e) + '</td><td>Usuario</td><td><button type="button" class="btn del" data-quitar="' + esc(e) + '">Quitar</button></td></tr>'; }).join('') + '</tbody></table>' +
          '<div class="fg" style="margin-top:12px"><label class="full">Agregar usuario (email de su cuenta)<input name="mail" type="email" placeholder="nombre@gmail.com"></label></div><p class="err"></p>' +
          '<div class="dact"><button type="button" class="btn" data-cerrar>Cerrar</button><button class="btn pri">Agregar</button></div></form>';
        var f = dlg.querySelector('form');
        f.querySelector('[data-cerrar]').onclick = cerrar;
        f.onsubmit = function (e) {
          e.preventDefault(); var m = f.mail.value.trim().toLowerCase();
          if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(m)) { f.querySelector('.err').textContent = 'Escribí un email válido.'; return; }
          fs.doc('usuarios/' + m).set({ agregado: new Date().toISOString(), por: state.email }).then(pintar).catch(function () { f.querySelector('.err').textContent = 'No se pudo agregar.'; });
        };
        Array.prototype.forEach.call(f.querySelectorAll('[data-quitar]'), function (b) {
          b.onclick = function () { fs.doc('usuarios/' + b.getAttribute('data-quitar')).delete().then(pintar); };
        });
      }).catch(function () { dlg.innerHTML = '<p>No se pudo leer la lista de usuarios.</p>'; });
    }
    ov.classList.remove('hidden'); dlg.innerHTML = '<p>Cargando…</p>'; pintar();
    var dd = document.getElementById('ddMenu'); if (dd) dd.classList.add('hidden');
  }

  /* ---------- descargas e impresión ---------- */
  var MIME = { html: 'text/html', json: 'application/json', csv: 'text/csv', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf', txt: 'text/plain' };
  var downloads = {
    save: function (req) {
      var name = req.filename || 'archivo', ext = (name.split('.').pop() || '').toLowerCase();
      var blob = req.data instanceof Blob ? req.data : new Blob([req.data], { type: (MIME[ext] || 'application/octet-stream') + (ext === 'html' || ext === 'json' || ext === 'csv' ? ';charset=utf-8' : '') });
      var url = URL.createObjectURL(blob);
      if (ext === 'html') { var w = window.open(url, '_blank'); if (w) { setTimeout(function () { URL.revokeObjectURL(url); }, 60000); return Promise.resolve({ status: 'saved' }); } }
      var a = document.createElement('a'); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(function () { URL.revokeObjectURL(url); }, 60000);
      return Promise.resolve({ status: 'saved' });
    }
  };

  /* ---------- puente con la app (misma interfaz que en Claude) ---------- */
  var user = {
    canEdit: function () { return ready.then(function () { return state.isAdmin; }); },
    isOwner: function () { return ready.then(function () { return state.isAdmin; }); },
    can: function () { return ready.then(function () { return state.isMember; }); },
    id: function () { return ready.then(function () { return state.user ? state.user.uid : null; }); },
    me: function () { return ready.then(function () { return { id: state.user && state.user.uid, name: state.user && state.user.displayName || '', email: state.email, isOwner: state.isAdmin, canEdit: state.isAdmin, avatarUrl: '', color: '#0b3fa8' }; }); }
  };
  window.claude = {
    use: function (name) {
      if (name === 'downloads') return Promise.resolve(downloads);
      if (name === 'user') return Promise.resolve(user);
      if (name === 'db') return ready.then(function () { return dbWrapped; });
      return Promise.resolve(null);
    }
  };

  /* ---------- arranque ---------- */
  whenBody(function () {
    if (!window.firebase || !cfg.apiKey || /PEGAR|TU_/.test(cfg.apiKey)) { showConfigMissing(); return; }
    firebase.initializeApp(cfg);
    var fs = firebase.firestore();
    try { fs.enablePersistence({ synchronizeTabs: true }).catch(function () {}); } catch (e) {}
    firebase.auth().getRedirectResult().catch(function (e) { showLogin(textoError(e)); });
    var started = false;
    firebase.auth().onAuthStateChanged(function (u) {
      if (!u) { if (started) { location.reload(); return; } showLogin(); return; }
      var email = String(u.email || '').toLowerCase();
      gate('<h1>Ingresando…</h1><p>' + esc(email) + '</p>');
      Promise.all([
        fs.doc('admins/' + email).get().then(function (d) { return d.exists; }).catch(function () { return false; }),
        fs.doc('usuarios/' + email).get().then(function (d) { return d.exists; }).catch(function () { return false; })
      ]).then(function (r) {
        state.user = u; state.email = email; state.isAdmin = r[0]; state.isMember = r[0] || r[1];
        if (!state.isMember) { showNoAccess(email); return; }
        dbWrapped = wrapDb(fs); started = true; hideGate(); addMenu(); readyResolve();
      });
    });
  });
})();
