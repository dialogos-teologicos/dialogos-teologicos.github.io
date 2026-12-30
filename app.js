const API_URL = "https://script.google.com/macros/s/AKfycbwcbwtCsgXrkeUnGDmg-jDXGK9CSeqbb8sguPPYMl0mtrLi6LiylIKaUA1ilvuDe3qJVA/exec";
const PIX_CONFIG = {
  chave: "ed80cc6d-3ae0-4d3d-afe8-3bd495980ffb",
  titular: "Vinícius Piratelli",
  cidade: "Tremembé/SP",
  descricao: "Apoio Dialogos Teologicos"
};

let CATALOG = null;
let EP_MAP = new Map();
let CURRENT_EP = null;
let CURRENT_QUEUE = [];
let PLAYER_MODE = 'audio';
let BIBLE_LANG = 'all';
let BIBLE_TEST = 'ALL';
let MODAL_PIX_AMOUNT = 30;
let MODAL_PIX_CODE = '';
let READER_FONT_SIZE = 18;
const SEU_WHATSAPP = "5511996270172";

const STORAGE_HISTORY = 'dt_history_v1';
const STORAGE_TRAILS = 'dt_my_trails_v1';
const STORAGE_COURSE = 'dt_course_done_v1';

function toast(msg) {
  const el = document.getElementById('toast');
  if (!el) return;
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3400);
}

/* ================= AUTENTICAÇÃO (MESMO BACKEND APPS SCRIPT) ================= */
function normalizeSlug(str) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');
}
function updateQuickSlug(val) {
  const s = normalizeSlug(val);
  document.getElementById('qSlugHint').textContent = s ? `Seu login será: ${s}` : 'Seu login será: —';
}
function switchAuthTab(tab) {
  document.getElementById('tabLogin').classList.toggle('active', tab === 'login');
  document.getElementById('tabRegister').classList.toggle('active', tab === 'register');
  document.getElementById('loginForm').classList.toggle('hidden', tab !== 'login');
  document.getElementById('registerForm').classList.toggle('hidden', tab !== 'register');
}
function getSavedAuth() {
  try {
    return JSON.parse(sessionStorage.getItem('dtAuth') || localStorage.getItem('dtAuthPersistent') || 'null');
  } catch { return null; }
}
function saveAuthSession(auth, remember) {
  sessionStorage.setItem('dtAuth', JSON.stringify(auth));
  if (remember) localStorage.setItem('dtAuthPersistent', JSON.stringify(auth));
  else localStorage.removeItem('dtAuthPersistent');
}
function unlockPortal(auth) {
  document.body.classList.remove('auth-locked');
  document.getElementById('portalLoginScreen').classList.add('hidden');
  const lbl = `👤 ${auth.studentName || auth.slug || 'Membro'}`;
  const b1 = document.getElementById('userBadge');
  const b2 = document.getElementById('userBadgeMobile');
  if (b1) b1.textContent = lbl;
  if (b2) b2.textContent = lbl;
}
function toggleMobileMenu() {
  document.getElementById('topbarRight')?.classList.remove('search-open');
  document.getElementById('mainNavLinks')?.classList.toggle('mobile-open');
}
function closeMobileMenu() {
  document.getElementById('mainNavLinks')?.classList.remove('mobile-open');
}
function toggleMobileSearch() {
  document.getElementById('mainNavLinks')?.classList.remove('mobile-open');
  const r = document.getElementById('topbarRight');
  if (!r) return;
  r.classList.toggle('search-open');
  if (r.classList.contains('search-open')) document.getElementById('searchInput')?.focus();
}
function logoutPortal() {
  sessionStorage.removeItem('dtAuth');
  localStorage.removeItem('dtAuthPersistent');
  document.body.classList.add('auth-locked');
  document.getElementById('portalLoginScreen').classList.remove('hidden');
}

async function handlePortalLogin(event) {
  event.preventDefault();
  const slug = normalizeSlug(document.getElementById('loginUser').value.trim());
  const pass = document.getElementById('loginPass').value.trim();
  const remember = document.getElementById('rememberLogin').checked;
  const errEl = document.getElementById('loginError');
  const btn = document.getElementById('loginSubmitBtn');

  errEl.textContent = '';
  if (!slug || !pass) { errEl.textContent = 'Preencha usuário e senha.'; return; }

  btn.disabled = true;
  btn.textContent = '⏳ Verificando...';
  try {
    const res = await fetch(`${API_URL}?slug=${encodeURIComponent(slug)}&pass=${encodeURIComponent(pass)}&t=${Date.now()}`);
    const result = await res.json();
    if (result && result.ok) {
      const auth = {
        slug,
        pass,
        studentName: result.data?.studentName || slug,
        role: result.role || 'member',
        loginAt: Date.now()
      };
      saveAuthSession(auth, remember);
      unlockPortal(auth);
      toast(`Bem-vindo(a), ${auth.studentName}!`);
    } else {
      errEl.textContent = result?.error || 'Usuário ou senha incorretos.';
    }
  } catch {
    errEl.textContent = 'Erro de conexão com o servidor. Tente novamente.';
  } finally {
    btn.disabled = false;
    btn.textContent = 'Entrar no Portal →';
  }
}

async function handleQuickRegister(event) {
  event.preventDefault();
  const name = document.getElementById('qRegName').value.trim();
  const slug = normalizeSlug(document.getElementById('qRegUser').value.trim());
  const contact = document.getElementById('qRegContact').value.trim();
  const pass = document.getElementById('qRegPass').value.trim();
  const errEl = document.getElementById('registerError');
  const btn = document.getElementById('registerSubmitBtn');

  errEl.textContent = '';
  if (name.length < 2) { errEl.textContent = 'Informe seu nome.'; return; }
  if (slug.length < 3) { errEl.textContent = 'Usuário precisa de pelo menos 3 caracteres.'; return; }
  if (pass.length < 4) { errEl.textContent = 'Senha precisa de pelo menos 4 caracteres.'; return; }

  btn.disabled = true;
  btn.textContent = '⏳ Criando conta...';
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'register_member', slug, name, contact, pass })
    });
    const result = await res.json();
    if (result && result.ok) {
      const auth = { slug, pass, studentName: result.studentName || name, role: 'member', loginAt: Date.now() };
      saveAuthSession(auth, true);
      unlockPortal(auth);
      toast(`Conta criada! Bem-vindo(a), ${auth.studentName}!`);
    } else {
      errEl.textContent = result?.error || 'Este usuário já existe. Escolha outro.';
    }
  } catch {
    errEl.textContent = 'Erro ao conectar com o servidor.';
  } finally {
    btn.disabled = false;
    btn.textContent = '🚀 Criar conta gratuita e entrar';
  }
}

/* ================= VISÕES: HOME vs A BÍBLIA vs CURSO TEOLOGIA vs LIVROS KDP ================= */
function hideAllViews() {
  document.getElementById('homeView').classList.add('hidden');
  document.getElementById('bibleView').classList.add('hidden');
  document.getElementById('courseView').classList.add('hidden');
  document.getElementById('kdpView').classList.add('hidden');
  document.getElementById('sermonsVideoView')?.classList.add('hidden');
}
function openBibleView() {
  hideAllViews();
  document.getElementById('bibleView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderBibleGrid();
}
function openCourseView() {
  hideAllViews();
  document.getElementById('courseView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderCourseView();
}
function openKdpView() {
  hideAllViews();
  document.getElementById('kdpView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  renderKdpView();
}
let REC_SERMON_THEME = 'ALL';
let REC_SERMON_PREACHER = 'ALL';
function openRecommendedSermonsView() {
  hideAllViews();
  document.getElementById('sermonsVideoView').classList.remove('hidden');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  initRecommendedSermonsFilters();
  renderRecommendedSermons();
}
function initRecommendedSermonsFilters() {
  const rs = CATALOG?.recommendedSermons;
  if (!rs) return;
  const chipsEl = document.getElementById('recSermonThemeChips');
  chipsEl.innerHTML = [
    `<button class="chip ${REC_SERMON_THEME === 'ALL' ? 'active' : ''}" onclick="setRecSermonTheme('ALL')">✨ Todos os Temas<span>${rs.items.length}</span></button>`,
    ...rs.themes.map(t =>
      `<button class="chip ${REC_SERMON_THEME === t.name ? 'active' : ''}" onclick="setRecSermonTheme('${esc(t.name).replace(/'/g, "\\'")}')">${esc(t.name)}<span>${t.count}</span></button>`
    )
  ].join('');

  const sel = document.getElementById('recSermonPreacherSelect');
  if (sel.options.length <= 1) {
    sel.innerHTML = '<option value="ALL">Todos os Pregadores (' + rs.preachers.length + ')</option>' +
      rs.preachers.map(p => `<option value="${esc(p.name)}">${esc(p.name)} (${p.count})</option>`).join('');
  }
  sel.value = REC_SERMON_PREACHER;
}
function setRecSermonTheme(theme) {
  REC_SERMON_THEME = theme;
  initRecommendedSermonsFilters();
  renderRecommendedSermons();
}
function setRecSermonPreacher(preacher) {
  REC_SERMON_PREACHER = preacher || 'ALL';
  renderRecommendedSermons();
}
function renderRecommendedSermons() {
  const rs = CATALOG?.recommendedSermons;
  const grid = document.getElementById('recSermonsGrid');
  if (!rs || !rs.items?.length) {
    grid.innerHTML = '<p class="muted">Nenhuma pregação recomendada disponível no momento.</p>';
    return;
  }
  const q = (document.getElementById('recSermonSearchInput')?.value || '').trim().toLowerCase();
  const filtered = rs.items.filter(it => {
    if (REC_SERMON_THEME !== 'ALL' && it.theme !== REC_SERMON_THEME) return false;
    if (REC_SERMON_PREACHER !== 'ALL' && it.preacher !== REC_SERMON_PREACHER) return false;
    if (q && !`${it.title} ${it.preacher} ${it.theme} ${it.hook}`.toLowerCase().includes(q)) return false;
    return true;
  });
  document.getElementById('recSermonCountLabel').textContent = `Exibindo ${filtered.length} de ${rs.items.length} pregações`;
  grid.innerHTML = filtered.map(it => `
    <div class="card wide-card" style="flex:auto" onclick="playRecommendedSermon('${esc(it.videoId)}')">
      <div class="card-cover-wrap">
        <img src="${esc(it.thumb)}" loading="lazy" alt="${esc(it.title)}" />
        <span class="card-badge">${esc(it.theme)}</span>
      </div>
      <div class="card-body">
        <div class="card-title">${esc(it.title)}</div>
        <div class="card-sub" style="color:var(--gold);font-weight:700;">🎤 ${esc(it.preacher)}</div>
        ${it.hook ? `<div class="card-sub" style="margin-top:4px;white-space:normal;line-height:1.35;">${esc(it.hook)}</div>` : ''}
      </div>
    </div>
  `).join('') || '<p class="muted">Nenhuma pregação encontrada com esse filtro.</p>';
}
function playRecommendedSermon(videoId) {
  const it = CATALOG?.recommendedSermons?.items?.find(x => x.videoId === videoId);
  if (!it) return;
  CURRENT_EP = {
    id: `rec:${it.videoId}`,
    t: it.title,
    b: `Curadoria • ${it.theme}`,
    a: it.preacher,
    img: it.thumb,
    aud: '',
    yt: it.videoId,
    sp: ''
  };
  CURRENT_QUEUE = [];
  document.getElementById('playerDock').classList.remove('hidden');
  document.getElementById('playerImg').src = it.thumb;
  document.getElementById('playerTitle').textContent = it.title;
  document.getElementById('playerSub').textContent = `🎤 ${it.preacher} • ${it.theme}`;
  setPlayerMode('youtube');
}
function showHomeView() {
  hideAllViews();
  document.getElementById('homeView').classList.remove('hidden');
}

/* ================= CURSO DE TEOLOGIA (A BÚSSOLA DA FÉ) ================= */
function getCourseDone() {
  try { return JSON.parse(localStorage.getItem(STORAGE_COURSE) || '{}'); } catch { return {}; }
}
function toggleCourseDone(num) {
  const done = getCourseDone();
  if (done[num]) delete done[num];
  else done[num] = Date.now();
  localStorage.setItem(STORAGE_COURSE, JSON.stringify(done));
  renderCourseView();
}
function renderCourseView() {
  const course = CATALOG?.theologyCourse;
  const container = document.getElementById('coursePartsContainer');
  if (!course || !course.lessons) {
    container.innerHTML = '<p class="muted">Curso carregando...</p>';
    return;
  }
  const doneMap = getCourseDone();
  const total = course.lessons.length;
  const doneCnt = Object.keys(doneMap).length;
  document.getElementById('courseProgressLabel').textContent = `Seu progresso: ${doneCnt} / ${total} aulas concluídas (${Math.round((doneCnt / Math.max(1, total)) * 100)}%)`;
  document.getElementById('courseProgressFill').style.width = `${Math.round((doneCnt / Math.max(1, total)) * 100)}%`;

  const byPart = new Map();
  for (const l of course.lessons) {
    if (!byPart.has(l.part)) byPart.set(l.part, { part: l.part, title: l.partTitlePt, lessons: [] });
    byPart.get(l.part).lessons.push(l);
  }

  container.innerHTML = [...byPart.values()].sort((a, b) => a.part - b.part).map(grp => `
    <div class="course-part-card">
      <h3 class="course-part-title">Parte ${grp.part} — ${esc(grp.title)}</h3>
      <div class="course-lessons-grid">
        ${grp.lessons.map(l => {
          const isDone = Boolean(doneMap[l.num]);
          return `
            <div class="course-lesson-row ${isDone ? 'done' : ''}">
              <div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;margin-bottom:4px;">
                  <span style="font-size:0.74rem;font-weight:800;color:var(--gold);">AULA ${String(l.num).padStart(2, '0')}</span>
                  ${l.hasAudio ? '<span class="lang-pill has">🎧 Com Podcast IA</span>' : '<span class="lang-pill">🌐 6 Idiomas</span>'}
                </div>
                <div style="font-weight:700;font-size:0.93rem;">${esc(l.titlePt)}</div>
                <div class="muted" style="font-size:0.77rem;margin-top:2px;">${esc(l.titleEn)}</div>
              </div>
              <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:6px;">
                <a class="btn-primary btn-sm" href="${esc(l.file)}">Abrir Aula →</a>
                <button class="btn-ghost btn-sm" onclick="toggleCourseDone(${l.num})">${isDone ? '✅ Concluída' : '○ Marcar feita'}</button>
              </div>
            </div>`;
        }).join('')}
      </div>
    </div>
  `).join('');
}

/* ================= VITRINE KDP (6 LIVROS) + LEITOR DE AMOSTRA ================= */
function renderKdpPromoOnHome() {
  const kdp = CATALOG?.kdpCatalog;
  if (!kdp || !kdp.books?.length) {
    document.getElementById('kdpPromoSection')?.classList.add('hidden');
    return;
  }
  document.getElementById('kdpPromoCovers').innerHTML = kdp.books.map(b =>
    `<img class="kdp-mini-cover" src="${esc(b.cover)}" alt="${esc(b.title)}" title="${esc(b.title)} — Clique para ler amostra" onclick="openSampleReader('${b.id}')" />`
  ).join('');
}

function renderKdpView() {
  const kdp = CATALOG?.kdpCatalog;
  if (!kdp) return;
  document.getElementById('kdpBooksGrid').innerHTML = kdp.books.map(b => {
    const isPublished = Boolean(b.amazonUrlBr) || /publicado|dispon|venda|esta semana/i.test(b.publishWave || '');
    const priceStr = typeof b.priceBrl === 'number' ? `R$ ${b.priceBrl.toFixed(2).replace('.', ',')}` : '';
    const whatsMsg = encodeURIComponent(`Olá, Vinicius! Quero ser avisado(a) assim que o livro "${b.title}" ficar disponível na Amazon / Kindle!`);
    const amazonBtn = b.amazonUrlBr
      ? `<a class="btn-primary btn-sm" href="${esc(b.amazonUrlBr)}" target="_blank" rel="noopener">🛒 Comprar na Amazon / KU ↗</a>`
      : `<a class="btn-gold-outline btn-sm" href="https://wa.me/${SEU_WHATSAPP}?text=${whatsMsg}" target="_blank" rel="noopener">🔔 Avise-me na Amazon</a>`;

    return `
      <div class="kdp-card ${isPublished ? 'launching' : ''}">
        <div class="kdp-card-top">
          <img class="kdp-book-cover" src="${esc(b.cover)}" alt="${esc(b.title)}" onclick="openSampleReader('${b.id}')" />
          <div style="min-width:0;flex:1;">
            <span class="kdp-wave-badge ${isPublished ? 'now' : 'soon'}">${isPublished ? '✅ ' : '📅 '}${esc(b.publishWave)}</span>
            <h3 style="font-size:1.12rem;line-height:1.25;">${esc(b.title)}</h3>
            <div class="muted" style="font-size:0.82rem;margin-top:2px;">${esc(b.subtitle)}</div>
            <div class="kdp-price-row">
              ${priceStr ? `<span>${priceStr}</span>` : ''}
              <span>• Kindle Unlimited</span>
              ${b.estPages ? `<span>• ~${b.estPages} págs</span>` : ''}
            </div>
          </div>
        </div>
        <div class="kdp-tagline">“${esc(b.tagline)}”</div>
        <div class="kdp-synopsis">${esc(b.synopsis)}</div>
        <div class="kdp-actions">
          <button class="btn-primary btn-sm" onclick="openSampleReader('${b.id}')">📖 Ler Amostra Grátis (Prefácio + Cap. 1)</button>
          ${amazonBtn}
          ${b.id === 'book_1' ? `<button class="btn-ghost btn-sm" onclick="openCourseView()">🎓 Ir para o Curso (41 Aulas)</button>` : ''}
        </div>
      </div>`;
  }).join('');

  const au = kdp.author;
  document.getElementById('authorBioCard').innerHTML = `
    ${au.photo ? `<img class="author-photo" src="${esc(au.photo)}" alt="${esc(au.name)}" />` : ''}
    <div style="flex:1;min-width:240px;">
      <span class="hero-tag" style="margin-bottom:6px;">✍️ SOBRE O AUTOR</span>
      <h2 style="margin-bottom:8px;">${esc(au.name)}</h2>
      <p class="muted" style="margin-bottom:14px;">${esc(au.bioFull || au.bioShort)}</p>
      <div style="display:flex;gap:8px;flex-wrap:wrap;">
        <a class="btn-ghost btn-sm" href="${esc(au.youtube)}" target="_blank" rel="noopener">🔴 YouTube (@iaeteologia) ↗</a>
        <a class="btn-ghost btn-sm" href="${esc(au.spotify)}" target="_blank" rel="noopener">🟢 Spotify ↗</a>
        <a class="btn-ghost btn-sm" href="${esc(au.instagram)}" target="_blank" rel="noopener">📸 Instagram (${esc(au.instagramHandle)}) ↗</a>
      </div>
    </div>
  `;
}

function renderMarkdownSample(md) {
  const safe = esc(md || '').replace(/\[\^\d+\]/g, '');
  const lines = safe.split(/\r?\n/);
  let html = '';
  let inList = false;
  const inline = (t) => t
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>');

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      if (inList) { html += '</ul>'; inList = false; }
      continue;
    }
    if (line.startsWith('## ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h2>${inline(line.slice(3))}</h2>`;
    } else if (line.startsWith('# ')) {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<h1>${inline(line.slice(2))}</h1>`;
    } else if (/^(\d+\.|[-•])\s+/.test(line)) {
      if (!inList) { html += '<ul>'; inList = true; }
      html += `<li>${inline(line.replace(/^(\d+\.|[-•])\s+/, ''))}</li>`;
    } else {
      if (inList) { html += '</ul>'; inList = false; }
      html += `<p>${inline(line)}</p>`;
    }
  }
  if (inList) html += '</ul>';
  return html;
}

function openSampleReader(bookId) {
  const b = CATALOG?.kdpCatalog?.books?.find(x => x.id === bookId);
  if (!b) return;
  document.getElementById('readerTitle').textContent = `${b.title} — Amostra Gratuita`;
  document.getElementById('readerSub').textContent = `${b.subtitle} · ${b.publishWave}`;
  const contentEl = document.getElementById('readerContent');
  contentEl.innerHTML = renderMarkdownSample(b.sampleExcerptMarkdown);
  contentEl.style.fontSize = READER_FONT_SIZE + 'px';
  contentEl.scrollTop = 0;

  const whatsMsg = encodeURIComponent(`Olá, Vinicius! Acabei de ler a amostra de "${b.title}" no Portal e quero ser avisado(a) quando sair na Amazon!`);
  const ctaBtn = b.amazonUrlBr
    ? `<a class="btn-primary btn-sm" href="${esc(b.amazonUrlBr)}" target="_blank" rel="noopener">🛒 Continuar lendo na Amazon / Kindle ↗</a>`
    : `<a class="btn-primary btn-sm" href="https://wa.me/${SEU_WHATSAPP}?text=${whatsMsg}" target="_blank" rel="noopener">🔔 Quero aviso quando liberar na Amazon</a>`;

  document.getElementById('readerFooterCta').innerHTML = `
    <span class="muted" style="font-size:0.84rem;">Gostou da amostra? ${b.publishWave}</span>
    <div style="display:flex;gap:8px;flex-wrap:wrap;">
      ${ctaBtn}
      <button class="btn-ghost btn-sm" onclick="closeModal('sampleReaderModal')">Fechar</button>
    </div>
  `;
  document.getElementById('sampleReaderModal').classList.remove('hidden');
}

function adjustReaderFont(delta) {
  READER_FONT_SIZE = Math.max(14, Math.min(26, READER_FONT_SIZE + delta * 2));
  document.getElementById('readerContent').style.fontSize = READER_FONT_SIZE + 'px';
}
function setReaderTheme(theme) {
  const box = document.getElementById('readerBox');
  box.classList.remove('reader-dark', 'reader-sepia', 'reader-light');
  box.classList.add('reader-' + theme);
}

/* ================= HISTÓRICO & TRILHAS ================= */
function getHistory() {
  try { return JSON.parse(localStorage.getItem(STORAGE_HISTORY) || '{}'); } catch { return {}; }
}
function saveHistory(obj) {
  localStorage.setItem(STORAGE_HISTORY, JSON.stringify(obj));
  renderContinueListening();
}
function markHistory(ep, { position = 0, completed = false } = {}) {
  const hist = getHistory();
  const prev = hist[ep.id] || {};
  hist[ep.id] = {
    id: ep.id,
    title: ep.t,
    position: Math.floor(position || prev.position || 0),
    completed: completed || prev.completed || false,
    updatedAt: Date.now()
  };
  saveHistory(hist);
}
function getMyTrails() {
  try { return JSON.parse(localStorage.getItem(STORAGE_TRAILS) || '[]'); } catch { return []; }
}
function saveMyTrails(trails) {
  localStorage.setItem(STORAGE_TRAILS, JSON.stringify(trails));
  document.getElementById('myTrailsBadge').textContent = trails.length;
}
function formatDuration(sec) {
  if (!sec) return '';
  const m = Math.floor(sec / 60);
  const h = Math.floor(m / 60);
  return h > 0 ? `${h}h ${m % 60}m` : `${m} min`;
}
function esc(s) {
  return String(s || '').replace(/[&<>"']/g, m => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m]));
}

/* ================= PIX MODAL ================= */
function stripPix(str, max) {
  return String(str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9 ]/g, '').trim().slice(0, max);
}
function emvField(id, v) { const s = String(v); return id + String(s.length).padStart(2, '0') + s; }
function crc16(p) {
  let c = 0xFFFF;
  for (let i = 0; i < p.length; i++) {
    c ^= p.charCodeAt(i) << 8;
    for (let j = 0; j < 8; j++) { c = (c & 0x8000) ? ((c << 1) ^ 0x1021) : (c << 1); c &= 0xFFFF; }
  }
  return c.toString(16).toUpperCase().padStart(4, '0');
}
function buildPixCode(amount) {
  const mai = emvField('26', emvField('00', 'br.gov.bcb.pix') + emvField('01', PIX_CONFIG.chave) + emvField('02', stripPix(PIX_CONFIG.descricao, 35)));
  let p = emvField('00', '01') + mai + emvField('52', '0000') + emvField('53', '986');
  if (typeof amount === 'number' && amount > 0) p += emvField('54', amount.toFixed(2));
  p += emvField('58', 'BR') + emvField('59', stripPix(PIX_CONFIG.titular, 25)) + emvField('60', stripPix(PIX_CONFIG.cidade, 15))
    + emvField('62', emvField('05', '***')) + '6304';
  return p + crc16(p);
}
function openPixModal() {
  document.getElementById('pixModal').classList.remove('hidden');
  renderModalPix();
}
function setModalPixAmount(amount, btn) {
  MODAL_PIX_AMOUNT = amount;
  document.querySelectorAll('.pix-amt').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderModalPix();
}
function renderModalPix() {
  MODAL_PIX_CODE = buildPixCode(MODAL_PIX_AMOUNT);
  const canvas = document.getElementById('modalPixQrCanvas');
  canvas.innerHTML = '';
  if (typeof QRCode !== 'undefined') {
    new QRCode(canvas, { text: MODAL_PIX_CODE, width: 168, height: 168, colorDark: '#111111', colorLight: '#FFFFFF' });
  }
  document.getElementById('modalPixQrCaption').textContent = MODAL_PIX_AMOUNT
    ? `QR Code Pix · R$ ${MODAL_PIX_AMOUNT.toFixed(2).replace('.', ',')}`
    : 'QR Code Pix · Valor livre no banco';
}
function copyModalPixCode() {
  navigator.clipboard?.writeText(MODAL_PIX_CODE).then(() => toast('Pix Copia e Cola copiado!'));
}

/* ================= BOOT DO CATÁLOGO ================= */
async function boot() {
  const saved = getSavedAuth();
  if (saved) unlockPortal(saved);

  const res = await fetch('catalogo.json?v=' + Date.now());
  CATALOG = await res.json();
  EP_MAP = new Map(CATALOG.episodes.map(e => [e.id, e]));

  document.getElementById('spotifySabadoLink').href = CATALOG.show.spotifySabadoUrl;
  document.getElementById('spotifyDomingoLink').href = CATALOG.show.spotifyDomingoUrl;
  document.getElementById('myTrailsBadge').textContent = getMyTrails().length;

  renderHero();
  renderBibleBanner();
  renderKdpPromoOnHome();
  renderContinueListening();
  renderBooksCarousel();
  renderCuratedTrails();
  renderLiveMediaSection();
  renderEpisodeCarousel('saturdayCarousel', CATALOG.saturdays.slice(0, 35), 'Sábado');
  renderEpisodeCarousel('sundayCarousel', CATALOG.sundays.slice(0, 35), 'Domingo');
  renderChips();
  renderUpcoming();
  checkSharedTrailHash();

  // Deep-link support from theology lesson back-buttons (#curso-teologia, #livros-autor, #biblia, #pregacoes)
  if (location.hash === '#curso-teologia') openCourseView();
  else if (location.hash === '#livros-autor') openKdpView();
  else if (location.hash === '#biblia') openBibleView();
  else if (location.hash === '#pregacoes') openRecommendedSermonsView();

  document.getElementById('searchInput').addEventListener('input', (e) => {
    const q = e.target.value.trim();
    if (q.length >= 2) { showHomeView(); runSearch(q); }
    else resetFilters();
  });

  const audio = document.getElementById('htmlAudio');
  audio.addEventListener('timeupdate', () => {
    if (!CURRENT_EP || audio.currentTime < 5) return;
    if (Math.floor(audio.currentTime) % 10 === 0) {
      markHistory(CURRENT_EP, {
        position: audio.currentTime,
        completed: audio.duration > 0 && audio.currentTime / audio.duration > 0.9
      });
    }
  });
  audio.addEventListener('ended', () => {
    if (CURRENT_EP) markHistory(CURRENT_EP, { position: 0, completed: true });
    playNextInQueue();
  });
}

function renderHero() {
  const featured = CATALOG.books.find(b => b.slug === CATALOG.featuredBookSlug) || CATALOG.books[0];
  if (!featured) return;
  const epCount = featured.episodeIds.length;
  document.getElementById('heroBackdrop').style.backgroundImage = `url('${featured.image || ''}')`;
  document.getElementById('heroTitle').textContent = featured.title;
  document.getElementById('heroDesc').textContent =
    `Conversa em podcast capítulo a capítulo sobre a obra de ${featured.author} (${epCount} ${epCount === 1 ? 'episódio comentando' : 'episódios comentando'} e aplicando cada capítulo no Player Direto, Spotify ou YouTube).`;
  document.getElementById('heroStats').innerHTML = `
    <span>📖 ${CATALOG.stats.totalBibleEpisodes.toLocaleString('pt-BR')} Estudos Bíblicos (PT/EN/ES)</span>
    <span>🎙️ ${CATALOG.stats.totalBooks} Livros em Podcast</span>
    <span>🎧 ${CATALOG.stats.totalEpisodes.toLocaleString('pt-BR')} Episódios</span>
    <span>☀️ ${CATALOG.stats.totalSaturdays} Sábados</span>
    <span>⛪ ${CATALOG.stats.totalSundays} Sermões</span>
  `;
  document.getElementById('heroActions').innerHTML = `
    <button class="btn-primary" onclick="playEpisodeList(${JSON.stringify(featured.episodeIds)}, 0)">▶ Ouvir Episódio 1</button>
    <button class="btn-gold-outline" onclick="openBookModal('${featured.slug}')">📋 Ver todos os ${epCount} capítulos</button>
    <button class="btn-ghost" onclick="openBibleView()">📖 Abrir A BÍBLIA</button>
  `;
}

function renderBibleBanner() {
  const st = CATALOG.stats;
  document.getElementById('bibleBannerSub').textContent =
    `66 livros organizados capítulo a capítulo: 🇧🇷 ${st.bibleBooksPt}/66 em Português (${st.biblePtTotal} eps) • 🇺🇸 ${st.bibleBooksEn}/66 em English (${st.bibleEnTotal} eps) • 🇪🇸 ${st.bibleBooksEs}/66 em Español (${st.bibleEsTotal} eps).`;
}

function renderContinueListening() {
  const hist = Object.values(getHistory()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 15);
  const sec = document.getElementById('continueSection');
  if (!hist.length || !EP_MAP.size) { sec.classList.add('hidden'); return; }
  sec.classList.remove('hidden');
  const ids = hist.map(h => h.id).filter(id => EP_MAP.has(id));
  renderEpisodeCarousel('continueCarousel', ids, 'Ouvido');
}

function setBibleLang(lang, btn) {
  BIBLE_LANG = lang;
  document.querySelectorAll('#bibleLangGroup .seg-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderBibleGrid();
}
function setBibleTest(test, btn) {
  BIBLE_TEST = test;
  document.querySelectorAll('#bibleTestGroup .seg-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderBibleGrid();
}

function renderBibleGrid() {
  if (!CATALOG?.bible?.books) return;
  const st = CATALOG.stats;
  document.getElementById('bibleStatsLabel').textContent =
    `🇧🇷 ${st.bibleBooksPt}/66 livros (${st.biblePtTotal} eps) • 🇺🇸 ${st.bibleBooksEn}/66 (${st.bibleEnTotal} eps) • 🇪🇸 ${st.bibleBooksEs}/66 (${st.bibleEsTotal} eps)`;

  const q = (document.getElementById('bibleSearchInput')?.value || '').trim().toLowerCase();
  const filtered = CATALOG.bible.books.filter(b => {
    if (BIBLE_TEST !== 'ALL' && b.test !== BIBLE_TEST) return false;
    if (BIBLE_LANG !== 'all' && (!b.langs[BIBLE_LANG] || b.langs[BIBLE_LANG].length === 0)) return false;
    if (q && !`${b.pt} ${b.en} ${b.es} ${b.group}`.toLowerCase().includes(q)) return false;
    return true;
  });

  document.getElementById('bibleBooksGrid').innerHTML = filtered.map(b => {
    const title = BIBLE_LANG === 'en' ? b.en : BIBLE_LANG === 'es' ? b.es : b.pt;
    const defaultOpenLang = BIBLE_LANG !== 'all' ? BIBLE_LANG : (b.langs.pt.length ? 'pt' : b.langs.en.length ? 'en' : 'es');
    return `
      <div class="bible-card ${b.test.toLowerCase()}" onclick="openBibleBookModal(${b.order}, '${defaultOpenLang}')">
        <div>
          <div class="bible-card-top">
            <span>#${b.order} • ${b.test}</span>
            <span>${b.totalChapters} caps</span>
          </div>
          <div class="bible-card-title">${esc(title)}</div>
          <div class="bible-card-group">${esc(b.group)}</div>
        </div>
        <div class="lang-pills">
          <span class="lang-pill ${b.langs.pt.length ? 'has' : ''}">🇧🇷 ${b.langs.pt.length}</span>
          <span class="lang-pill ${b.langs.en.length ? 'has' : 'queue'}">🇺🇸 ${b.langs.en.length || (b.queued?.en ? '⏳' : '0')}</span>
          <span class="lang-pill ${b.langs.es.length ? 'has' : 'queue'}">🇪🇸 ${b.langs.es.length || (b.queued?.es ? '⏳' : '0')}</span>
        </div>
      </div>`;
  }).join('') || '<p class="muted">Nenhum livro bíblico encontrado nesse filtro.</p>';
}

function openBibleBookModal(bookOrder, activeLang = 'pt') {
  const b = CATALOG.bible.books.find(x => x.order === bookOrder);
  if (!b) return;
  const hist = getHistory();
  const ids = b.langs[activeLang] || [];
  const bookDisplay = activeLang === 'en' ? b.en : activeLang === 'es' ? b.es : b.pt;
  const queuedCount = b.queued?.[activeLang] || 0;

  const langTabs = [
    ['pt', `🇧🇷 Português (${b.langs.pt.length})`],
    ['en', `🇺🇸 English (${b.langs.en.length})`],
    ['es', `🇪🇸 Español (${b.langs.es.length})`]
  ].map(([code, label]) =>
    `<button class="seg-btn ${code === activeLang ? 'active' : ''}" onclick="openBibleBookModal(${bookOrder}, '${code}')">${label}</button>`
  ).join('');

  document.getElementById('detailModalBody').innerHTML = `
    <div style="display:flex; gap:18px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
      ${b.image ? `<img src="${esc(b.image)}" style="width:110px;height:110px;border-radius:12px;object-fit:cover" />` : ''}
      <div style="flex:1; min-width:220px;">
        <span class="hero-tag" style="margin-bottom:6px">📖 A BÍBLIA • ${b.test === 'AT' ? 'ANTIGO TESTAMENTO' : 'NOVO TESTAMENTO'} • ${esc(b.group.toUpperCase())}</span>
        <h2>${b.order}. ${esc(bookDisplay)}</h2>
        <p class="muted">${b.pt} / ${b.en} / ${b.es} • ${b.totalChapters} capítulos bíblicos</p>
        <div class="seg-group" style="margin-top:10px;">${langTabs}</div>
      </div>
    </div>
    ${ids.length ? `
      <div style="margin-bottom:12px;">
        <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(ids)}, 0)">▶ Ouvir desde o início (${ids.length} episódios)</button>
      </div>
      <div class="ep-list">
        ${ids.map((id, idx) => {
          const ep = EP_MAP.get(id);
          if (!ep) return '';
          const done = hist[id]?.completed;
          return `
            <div class="ep-row">
              <div class="ep-row-info">
                <div class="ep-row-title">${done ? '✅ ' : ''}${esc(ep.t)}</div>
                <div class="ep-row-sub">${esc(ep.bc || '')} ${ep.dur ? '• ' + formatDuration(ep.dur) : ''} • ${ep.dt}</div>
              </div>
              <div class="ep-row-actions">
                <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(ids)}, ${idx})">▶</button>
                <button class="btn-ghost btn-sm" onclick="promptAddEpisodeToTrail(${ep.id})">+ Trilha</button>
              </div>
            </div>`;
        }).join('')}
      </div>
    ` : `
      <div style="padding:20px;background:var(--surface-2);border-radius:12px;border:1px solid var(--border);text-align:center;">
        <p style="font-weight:700;margin-bottom:6px;">⏳ ${activeLang === 'en' ? 'English (Quartas-feiras)' : activeLang === 'es' ? 'Español (Quintas-feiras)' : 'Português'} em produção automática 24/7</p>
        <p class="muted">${queuedCount > 0 ? `${queuedCount} capítulos já estão na fila automática.` : 'Selecione outro idioma acima para ouvir agora.'}</p>
      </div>
    `}
  `;
  document.getElementById('detailModal').classList.remove('hidden');
}

function renderBooksCarousel() {
  document.getElementById('booksCountLabel').textContent = `${CATALOG.books.length} livros comentados em formato podcast (conversa capítulo a capítulo)`;
  const hist = getHistory();
  document.getElementById('booksCarousel').innerHTML = CATALOG.books.slice(0, 60).map(b => {
    const doneCount = b.episodeIds.filter(id => hist[id]?.completed).length;
    return `
      <div class="card" onclick="openBookModal('${b.slug}')">
        <div class="card-cover-wrap">
          <img src="${esc(b.image)}" loading="lazy" alt="${esc(b.title)}" />
          <span class="card-badge">${b.episodeIds.length} EPS</span>
          ${doneCount > 0 ? `<span class="card-done">✓ ${doneCount}/${b.episodeIds.length}</span>` : ''}
        </div>
        <div class="card-body">
          <div class="card-title">${esc(b.title)}</div>
          <div class="card-sub">${esc(b.author)}</div>
        </div>
      </div>`;
  }).join('');
}

function renderEpisodeCarousel(containerId, ids, tag, { wide = false } = {}) {
  const hist = getHistory();
  document.getElementById(containerId).innerHTML = ids.map(id => {
    const ep = EP_MAP.get(id);
    if (!ep) return '';
    const done = hist[ep.id]?.completed;
    return `
      <div class="card ${wide ? 'wide-card' : ''}" onclick="playEpisodeById(${ep.id})">
        <div class="card-cover-wrap">
          <img src="${esc(ep.img)}" loading="lazy" alt="${esc(ep.t)}" />
          <span class="card-badge">${esc(tag)} • ${formatDuration(ep.dur) || ep.dt}</span>
          ${done ? '<span class="card-done">✓ Ouvido</span>' : ''}
        </div>
        <div class="card-body">
          <div class="card-title">${esc(ep.t)}</div>
          <div class="card-sub">${esc(ep.a)} • ${ep.dt}</div>
        </div>
      </div>`;
  }).join('');
}

let TRAIL_CAT = 'ALL';
function normCat(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}
function setTrailCat(cat, btn) {
  TRAIL_CAT = cat;
  document.querySelectorAll('#trailCatGroup .seg-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderCuratedTrails();
}

function renderCuratedTrails() {
  const all = CATALOG.curatedTrails || [];
  const lbl = document.getElementById('trailsCountLabel');
  if (lbl) lbl.textContent = `${all.length} jornadas temáticas combinando podcasts de livros, Bíblia, Sábados e Domingos`;
  const target = normCat(TRAIL_CAT);
  const list = TRAIL_CAT === 'ALL' ? all : all.filter(t => normCat(t.category) === target);
  document.getElementById('curatedTrailsGrid').innerHTML = list.map(t => `
    <div class="trail-card" style="border-left-color:${t.accent}" onclick="openTrailModal('${t.id}')">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;">
        <span style="font-size:1.3rem;">${t.icon || '🧭'}</span>
        ${t.category ? `<span class="lang-pill">${esc(t.category)}</span>` : ''}
      </div>
      <h3>${esc(t.title)}</h3>
      <p>${esc(t.subtitle)}</p>
      <div class="trail-meta">🎧 ${t.episodeIds.length} episódios selecionados • Ver trilha →</div>
    </div>
  `).join('') || '<p class="muted">Nenhuma trilha nesta categoria.</p>';
}

function renderChips() {
  document.getElementById('authorsChips').innerHTML = CATALOG.authors.map(a =>
    `<button class="chip" onclick="filterByAuthor('${esc(a.name).replace(/'/g, "\\'")}')">${esc(a.name)}<span>${esc(a.label || a.count)}</span></button>`
  ).join('');
  document.getElementById('themesChips').innerHTML = CATALOG.themes.map(t =>
    `<button class="chip" onclick="filterByTheme('${esc(t.name).replace(/'/g, "\\'")}')">${esc(t.name)}<span>${t.count}</span></button>`
  ).join('');
}

let LIVE_MEDIA_FILTER = 'all';
function setLiveMediaFilter(filter, btn) {
  LIVE_MEDIA_FILTER = filter;
  document.querySelectorAll('#liveMediaGroup .seg-btn').forEach(b => b.classList.remove('active'));
  if (btn) btn.classList.add('active');
  renderLiveMediaSection();
}
function renderLiveMediaSection() {
  const lm = CATALOG?.liveMedia;
  const sec = document.getElementById('encontros');
  if (!lm || (!lm.encontros.length && !lm.palavras.length)) {
    sec?.classList.add('hidden');
    return;
  }
  sec.classList.remove('hidden');
  const ids = LIVE_MEDIA_FILTER === 'encontros'
    ? lm.encontros
    : LIVE_MEDIA_FILTER === 'palavras'
      ? lm.palavras
      : [...lm.encontros, ...lm.palavras];
  renderEpisodeCarousel('liveMediaCarousel', ids, LIVE_MEDIA_FILTER === 'palavras' ? 'Palavra' : 'Encontro', { wide: true });
}

function renderUpcoming() {
  if (!CATALOG.upcoming || !CATALOG.upcoming.length) return;
  document.getElementById('upcomingSection').classList.remove('hidden');
  document.getElementById('upcomingCarousel').innerHTML = CATALOG.upcoming.map(u => `
    <div class="card">
      <div class="card-cover-wrap">
        ${u.cover ? `<img src="${esc(u.cover)}" loading="lazy" alt="${esc(u.title)}" />` : `<div style="width:100%;height:100%;display:grid;place-items:center;padding:16px;text-align:center;font-weight:800;background:linear-gradient(135deg,#1b2438,#2d1d2e);color:var(--gold);">${esc(u.title)}</div>`}
        <span class="card-badge">${u.date}</span>
      </div>
      <div class="card-body">
        <div class="card-title">${esc(u.title)}</div>
        <div class="card-sub">${esc(u.author || 'Diálogos Teológicos')}</div>
      </div>
    </div>
  `).join('');
}

function openBookModal(slug) {
  const book = CATALOG.books.find(b => b.slug === slug);
  if (!book) return;
  const hist = getHistory();
  document.getElementById('detailModalBody').innerHTML = `
    <div style="display:flex; gap:18px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
      <img src="${esc(book.image)}" style="width:120px;height:120px;border-radius:12px;object-fit:cover" />
      <div style="flex:1; min-width:220px;">
        <span class="hero-tag" style="margin-bottom:6px">PODCAST DE LIVRO • CONVERSA CAPÍTULO A CAPÍTULO</span>
        <h2>${esc(book.title)}</h2>
        <p class="muted">${esc(book.author)} • ${book.episodeIds.length} episódios em formato bate-papo comentando cada capítulo</p>
        <div style="margin-top:10px; display:flex; gap:8px; flex-wrap:wrap;">
          <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(book.episodeIds)}, 0)">▶ Ouvir do Episódio 1</button>
        </div>
      </div>
    </div>
    <div class="ep-list">
      ${book.episodeIds.map((id, idx) => {
        const ep = EP_MAP.get(id);
        if (!ep) return '';
        const done = hist[id]?.completed;
        return `
          <div class="ep-row">
            <div class="ep-row-info">
              <div class="ep-row-title">${done ? '✅ ' : ''}${esc(ep.t)}</div>
              <div class="ep-row-sub">${ep.dt} ${ep.dur ? '• ' + formatDuration(ep.dur) : ''}</div>
            </div>
            <div class="ep-row-actions">
              <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(book.episodeIds)}, ${idx})">▶</button>
              <button class="btn-ghost btn-sm" onclick="promptAddEpisodeToTrail(${ep.id})">+ Trilha</button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;
  document.getElementById('detailModal').classList.remove('hidden');
}

function openTrailModal(trailId, customTrailObj = null) {
  const trail = customTrailObj || CATALOG.curatedTrails.find(t => t.id === trailId);
  if (!trail) return;
  const hist = getHistory();
  const shareUrl = buildShareableTrailUrl(trail.title, trail.episodeIds);
  document.getElementById('detailModalBody').innerHTML = `
    <span class="hero-tag">🧭 TRILHA DE ESTUDO</span>
    <h2 style="margin-top:6px;">${esc(trail.title)}</h2>
    <p class="muted" style="margin:6px 0 14px;">${esc(trail.subtitle || 'Jornada personalizada cruzando episódios do acervo.')}</p>
    <div style="display:flex; gap:10px; flex-wrap:wrap; margin-bottom:14px;">
      <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(trail.episodeIds)}, 0)">▶ Iniciar Trilha</button>
      <button class="btn-gold-outline btn-sm" onclick="copyText('${esc(shareUrl)}')">🔗 Copiar Link Compartilhável</button>
    </div>
    <div class="ep-list">
      ${trail.episodeIds.map((id, idx) => {
        const ep = EP_MAP.get(id);
        if (!ep) return '';
        const done = hist[id]?.completed;
        return `
          <div class="ep-row">
            <div class="ep-row-info">
              <div class="ep-row-title">${idx + 1}. ${done ? '✅ ' : ''}${esc(ep.t)}</div>
              <div class="ep-row-sub">${esc(ep.b)} • ${esc(ep.a)} • ${formatDuration(ep.dur)}</div>
            </div>
            <div class="ep-row-actions">
              <button class="btn-primary btn-sm" onclick="playEpisodeList(${JSON.stringify(trail.episodeIds)}, ${idx})">▶</button>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;
  document.getElementById('detailModal').classList.remove('hidden');
}

function closeModal(id) { document.getElementById(id).classList.add('hidden'); }

function showFilteredEpisodes(heading, eps) {
  const sec = document.getElementById('searchSection');
  sec.classList.remove('hidden');
  document.getElementById('searchHeading').textContent = `${heading} (${eps.length})`;
  document.getElementById('searchGrid').innerHTML = eps.slice(0, 60).map(ep => `
    <div class="card" onclick="playEpisodeById(${ep.id})">
      <div class="card-cover-wrap">
        <img src="${esc(ep.img)}" loading="lazy" alt="${esc(ep.t)}" />
        <span class="card-badge">${ep.s.toUpperCase()}</span>
      </div>
      <div class="card-body">
        <div class="card-title">${esc(ep.t)}</div>
        <div class="card-sub">${esc(ep.a)} • ${ep.dt}</div>
      </div>
    </div>
  `).join('') || '<p class="muted">Nenhum episódio encontrado.</p>';
  sec.scrollIntoView({ behavior: 'smooth' });
}

function runSearch(q) {
  const norm = q.toLowerCase();
  const hits = CATALOG.episodes.filter(e =>
    e.t.toLowerCase().includes(norm) || e.b.toLowerCase().includes(norm) || e.a.toLowerCase().includes(norm) || e.th.some(t => t.toLowerCase().includes(norm))
  );
  showFilteredEpisodes(`Busca por "${q}"`, hits);
}
function filterByAuthor(author) {
  const sec = document.getElementById('searchSection');
  sec.classList.remove('hidden');

  const authorBooks = (CATALOG.books || []).filter(b => b.author === author);
  const authorSermons = (CATALOG.sundays || []).map(id => EP_MAP.get(id)).filter(e => e && e.a === author);
  const liveIds = [...(CATALOG.liveMedia?.encontros || []), ...(CATALOG.liveMedia?.palavras || [])];
  const authorVideos = liveIds.map(id => EP_MAP.get(id)).filter(e => e && e.a === author);

  const summaryParts = [];
  if (authorBooks.length) summaryParts.push(`${authorBooks.length} ${authorBooks.length === 1 ? 'podcast de livro' : 'podcasts de livros'}`);
  if (authorSermons.length) summaryParts.push(`${authorSermons.length} ${authorSermons.length === 1 ? 'sermão' : 'sermões'}`);
  if (authorVideos.length) summaryParts.push(`${authorVideos.length} ${authorVideos.length === 1 ? 'vídeo' : 'vídeos'}`);

  document.getElementById('searchHeading').textContent = `✍️ ${author} (${summaryParts.join(' · ') || '0 itens'})`;

  const hist = getHistory();
  const cards = [];

  // 1. Podcast / Book Series cards first (clique abre todos os episódios do livro!)
  for (const b of authorBooks) {
    const doneCount = b.episodeIds.filter(id => hist[id]?.completed).length;
    cards.push(`
      <div class="card" style="flex:auto" onclick="openBookModal('${b.slug}')">
        <div class="card-cover-wrap">
          <img src="${esc(b.image)}" loading="lazy" alt="${esc(b.title)}" />
          <span class="card-badge">🎙️ ${b.episodeIds.length} EPS</span>
          ${doneCount > 0 ? `<span class="card-done">✓ ${doneCount}/${b.episodeIds.length}</span>` : ''}
        </div>
        <div class="card-body">
          <div class="card-title">${esc(b.title)}</div>
          <div class="card-sub">${esc(b.author)} • Clique para ver episódios</div>
        </div>
      </div>
    `);
  }

  // 2. Standalone Sermões de Domingo of this preacher (if any)
  for (const ep of authorSermons) {
    cards.push(`
      <div class="card" style="flex:auto" onclick="playEpisodeById(${ep.id})">
        <div class="card-cover-wrap">
          <img src="${esc(ep.img)}" loading="lazy" alt="${esc(ep.t)}" />
          <span class="card-badge">⛪ Sermão • ${formatDuration(ep.dur) || ep.dt}</span>
        </div>
        <div class="card-body">
          <div class="card-title">${esc(ep.t)}</div>
          <div class="card-sub">${esc(ep.a)} • ${ep.dt}</div>
        </div>
      </div>
    `);
  }

  // 3. Standalone Videos / Encontros / Palavras of this author (e.g. Vinicius Piratelli)
  for (const ep of authorVideos) {
    cards.push(`
      <div class="card wide-card" style="flex:auto" onclick="playEpisodeById(${ep.id})">
        <div class="card-cover-wrap">
          <img src="${esc(ep.img)}" loading="lazy" alt="${esc(ep.t)}" />
          <span class="card-badge">🎥 Vídeo • ${formatDuration(ep.dur) || ep.dt}</span>
        </div>
        <div class="card-body">
          <div class="card-title">${esc(ep.t)}</div>
          <div class="card-sub">${esc(ep.a)} • ${ep.dt}</div>
        </div>
      </div>
    `);
  }

  document.getElementById('searchGrid').innerHTML = cards.join('') || '<p class="muted">Nenhum podcast encontrado para este autor.</p>';
  sec.scrollIntoView({ behavior: 'smooth' });
}
function filterByTheme(theme) { showFilteredEpisodes(`Tema: ${theme}`, CATALOG.episodes.filter(e => e.th.includes(theme))); }
function resetFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('searchSection').classList.add('hidden');
}

/* ================= PLAYER TRIPLO ================= */
function playEpisodeById(id) { playEpisodeList([id], 0); }
function playEpisodeList(ids, startIndex = 0) {
  CURRENT_QUEUE = ids.slice();
  const ep = EP_MAP.get(ids[startIndex]);
  if (!ep) return;
  CURRENT_EP = ep;
  document.getElementById('playerDock').classList.remove('hidden');
  document.getElementById('playerImg').src = ep.img || '';
  document.getElementById('playerTitle').textContent = ep.t;
  document.getElementById('playerSub').textContent = `${ep.b} • ${ep.a}`;
  markHistory(ep, { position: getHistory()[ep.id]?.position || 0 });

  // Auto-select YouTube video mode for YouTube-only videos or Encontros/Palavras with video!
  const isVideoFirst = Boolean(ep.yt) && (!ep.aud || /encontro\s*-|prega[cç][aã]o|palavra/i.test(ep.t));
  PLAYER_MODE = isVideoFirst ? 'youtube' : (ep.aud ? 'audio' : (ep.yt ? 'youtube' : 'spotify'));
  document.getElementById('modeAudioBtn').classList.toggle('active', PLAYER_MODE === 'audio');
  document.getElementById('modeSpotifyBtn').classList.toggle('active', PLAYER_MODE === 'spotify');
  document.getElementById('modeYoutubeBtn').classList.toggle('active', PLAYER_MODE === 'youtube');
  renderActivePlayerPane();
}
function playNextInQueue() {
  if (!CURRENT_EP || !CURRENT_QUEUE.length) return;
  const idx = CURRENT_QUEUE.indexOf(CURRENT_EP.id);
  if (idx >= 0 && idx + 1 < CURRENT_QUEUE.length) playEpisodeList(CURRENT_QUEUE, idx + 1);
}
function setPlayerMode(mode) {
  PLAYER_MODE = mode;
  document.getElementById('modeAudioBtn').classList.toggle('active', mode === 'audio');
  document.getElementById('modeSpotifyBtn').classList.toggle('active', mode === 'spotify');
  document.getElementById('modeYoutubeBtn').classList.toggle('active', mode === 'youtube');
  renderActivePlayerPane();
}
function renderActivePlayerPane() {
  if (!CURRENT_EP) return;
  const audioPane = document.getElementById('audioContainer');
  const embedPane = document.getElementById('embedContainer');
  const audio = document.getElementById('htmlAudio');
  if (PLAYER_MODE === 'audio') {
    embedPane.classList.add('hidden');
    embedPane.innerHTML = '';
    audioPane.classList.remove('hidden');
    if (CURRENT_EP.aud) {
      if (audio.src !== CURRENT_EP.aud) {
        audio.src = CURRENT_EP.aud;
        const savedPos = getHistory()[CURRENT_EP.id]?.position || 0;
        if (savedPos > 10) audio.currentTime = savedPos;
      }
      audio.play().catch(() => {});
    }
  } else if (PLAYER_MODE === 'spotify') {
    audio.pause();
    audioPane.classList.add('hidden');
    embedPane.classList.remove('hidden');
    const embedSrc = CURRENT_EP.spId
      ? `https://open.spotify.com/embed/episode/${CURRENT_EP.spId}?theme=0`
      : `https://open.spotify.com/embed/show/${CATALOG.show.spotifyShowId}?theme=0`;
    embedPane.innerHTML = `
      <iframe style="border-radius:12px" src="${embedSrc}" width="100%" height="152" frameBorder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>
      <div style="margin-top:6px;text-align:right">
        <a class="btn-ghost btn-sm" href="${esc(CURRENT_EP.sp || CATALOG.show.spotifyShowUrl)}" target="_blank" rel="noopener">Abrir episódio no app Spotify ↗</a>
      </div>`;
  } else if (PLAYER_MODE === 'youtube') {
    audio.pause();
    audioPane.classList.add('hidden');
    embedPane.classList.remove('hidden');
    if (CURRENT_EP.yt) {
      embedPane.innerHTML = `<iframe width="100%" height="215" style="border-radius:12px" src="https://www.youtube.com/embed/${CURRENT_EP.yt}?autoplay=1" frameborder="0" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`;
    } else {
      const q = encodeURIComponent(`${CURRENT_EP.t} Diálogos Teológicos`);
      embedPane.innerHTML = `
        <div style="padding:14px;background:#161b2a;border-radius:10px;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap">
          <span>Abrir este episódio direto no canal do YouTube:</span>
          <a class="btn-primary btn-sm" href="https://www.youtube.com/channel/${CATALOG.show.youtubeChannelId}/search?query=${q}" target="_blank" rel="noopener">🔴 Assistir no YouTube ↗</a>
        </div>`;
    }
  }
}
function setSpeed(rate) { document.getElementById('htmlAudio').playbackRate = rate; toast(`Velocidade: ${rate}x`); }
function closePlayer() { document.getElementById('htmlAudio').pause(); document.getElementById('playerDock').classList.add('hidden'); }

/* ================= MINHAS TRILHAS & HISTÓRICO ================= */
function buildShareableTrailUrl(title, ids) {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ t: title, ids }))));
  return `${location.origin}${location.pathname}#trilha=${payload}`;
}
function checkSharedTrailHash() {
  if (!location.hash.startsWith('#trilha=')) return;
  try {
    const data = JSON.parse(decodeURIComponent(escape(atob(location.hash.slice('#trilha='.length)))));
    if (data?.t && Array.isArray(data.ids) && data.ids.length) {
      openTrailModal(null, { id: 'shared', title: `${data.t} (Compartilhada)`, subtitle: 'Trilha compartilhada via link.', episodeIds: data.ids });
    }
  } catch { /* ignore */ }
}
function copyText(txt) {
  navigator.clipboard?.writeText(txt).then(() => toast('Link copiado!')).catch(() => prompt('Copie o link:', txt));
}
function openMyTrailsModal() { renderMyTrailsList(); document.getElementById('myTrailsModal').classList.remove('hidden'); }
function createNewTrail() {
  const inp = document.getElementById('newTrailName');
  const name = inp.value.trim();
  if (!name) return toast('Digite um nome para a trilha.');
  const trails = getMyTrails();
  trails.unshift({ id: 't_' + Date.now(), title: name, episodeIds: [] });
  saveMyTrails(trails);
  inp.value = '';
  renderMyTrailsList();
  toast(`Trilha "${name}" criada!`);
}
function addCurrentToTrail() { if (CURRENT_EP) promptAddEpisodeToTrail(CURRENT_EP.id); }
function promptAddEpisodeToTrail(epId) {
  let trails = getMyTrails();
  if (!trails.length) trails = [{ id: 't_' + Date.now(), title: 'Minha Trilha Favorita', episodeIds: [] }];
  const idx = trails.length === 1
    ? 0
    : Number(prompt('Escolha o número da trilha:\n' + trails.map((t, i) => `${i + 1}. ${t.title} (${t.episodeIds.length} eps)`).join('\n'), '1')) - 1;
  const target = trails[idx] || trails[0];
  if (!target.episodeIds.includes(epId)) target.episodeIds.push(epId);
  saveMyTrails(trails);
  toast(`Episódio adicionado à trilha "${target.title}"!`);
}
function deleteMyTrail(id) { saveMyTrails(getMyTrails().filter(t => t.id !== id)); renderMyTrailsList(); }
function renderMyTrailsList() {
  const trails = getMyTrails();
  const el = document.getElementById('myTrailsList');
  if (!trails.length) {
    el.innerHTML = '<p class="muted">Você ainda não criou nenhuma trilha. Crie uma acima e clique em "+ Trilha" em qualquer episódio!</p>';
    return;
  }
  el.innerHTML = trails.map(t => {
    const shareUrl = buildShareableTrailUrl(t.title, t.episodeIds);
    return `
      <div class="ep-row" style="margin-bottom:10px;">
        <div class="ep-row-info">
          <div class="ep-row-title">${esc(t.title)}</div>
          <div class="ep-row-sub">${t.episodeIds.length} episódios selecionados</div>
        </div>
        <div class="ep-row-actions">
          ${t.episodeIds.length ? `<button class="btn-primary btn-sm" onclick="closeModal('myTrailsModal');openTrailModal(null, ${esc(JSON.stringify(t))})">Abrir</button>` : ''}
          ${t.episodeIds.length ? `<button class="btn-gold-outline btn-sm" onclick="copyText('${esc(shareUrl)}')">🔗 Compartilhar</button>` : ''}
          <button class="btn-ghost btn-sm" onclick="deleteMyTrail('${t.id}')">🗑️</button>
        </div>
      </div>`;
  }).join('');
}

function openHistoryModal() {
  const hist = Object.values(getHistory()).sort((a, b) => b.updatedAt - a.updatedAt);
  document.getElementById('historyList').innerHTML = hist.map(h => {
    const ep = EP_MAP.get(h.id);
    return `
      <div class="ep-row" style="margin-bottom:8px;">
        <div class="ep-row-info">
          <div class="ep-row-title">${h.completed ? '✅ ' : '▶ '}${esc(ep?.t || h.title)}</div>
          <div class="ep-row-sub">${h.completed ? 'Concluído' : 'Pausado em ' + formatDuration(h.position)} • ${new Date(h.updatedAt).toLocaleDateString('pt-BR')}</div>
        </div>
        ${ep ? `<button class="btn-primary btn-sm" onclick="closeModal('historyModal');playEpisodeById(${ep.id})">Ouvir</button>` : ''}
      </div>`;
  }).join('') || '<p class="muted">Nenhum episódio ouvido ainda.</p>';
  document.getElementById('historyModal').classList.remove('hidden');
}
function exportHistory() {
  const blob = new Blob([JSON.stringify({ history: getHistory(), trails: getMyTrails() }, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'dialogos-teologicos-progresso.json';
  a.click();
  toast('Progresso exportado!');
}
function importHistory(ev) {
  const file = ev.target.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const data = JSON.parse(reader.result);
      if (data.history) saveHistory({ ...getHistory(), ...data.history });
      if (Array.isArray(data.trails)) saveMyTrails(data.trails);
      openHistoryModal();
      toast('Histórico e trilhas importados!');
    } catch { toast('Arquivo JSON inválido.'); }
  };
  reader.readAsText(file);
}
function clearHistory() { if (confirm('Limpar todo o histórico local?')) { saveHistory({}); openHistoryModal(); } }

boot().catch(err => {
  const d = document.getElementById('heroDesc');
  if (d) d.textContent = 'Erro ao carregar catálogo: ' + err.message;
});
