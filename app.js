let CATALOG = null;
let EP_MAP = new Map();
let CURRENT_EP = null;
let CURRENT_QUEUE = [];
let PLAYER_MODE = 'audio';
let BIBLE_LANG = 'all';
let BIBLE_TEST = 'ALL';

const STORAGE_HISTORY = 'dt_history_v1';
const STORAGE_TRAILS = 'dt_my_trails_v1';

function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(window._toastTimer);
  window._toastTimer = setTimeout(() => el.classList.add('hidden'), 3400);
}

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

async function boot() {
  const res = await fetch('catalogo.json?v=' + Date.now());
  CATALOG = await res.json();
  EP_MAP = new Map(CATALOG.episodes.map(e => [e.id, e]));

  document.getElementById('spotifySabadoLink').href = CATALOG.show.spotifySabadoUrl;
  document.getElementById('spotifyDomingoLink').href = CATALOG.show.spotifyDomingoUrl;
  document.getElementById('myTrailsBadge').textContent = getMyTrails().length;

  renderHero();
  renderContinueListening();
  renderBibleGrid();
  renderBooksCarousel();
  renderCuratedTrails();
  renderEpisodeCarousel('saturdayCarousel', CATALOG.saturdays.slice(0, 35), 'Sábado');
  renderEpisodeCarousel('sundayCarousel', CATALOG.sundays.slice(0, 35), 'Domingo');
  renderChips();
  renderUpcoming();
  checkSharedTrailHash();

  document.getElementById('searchInput').addEventListener('input', (e) => {
    const q = e.target.value.trim();
    if (q.length >= 2) runSearch(q);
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
  document.getElementById('heroBackdrop').style.backgroundImage = `url('${featured.image || ''}')`;
  document.getElementById('heroTitle').textContent = featured.title;
  document.getElementById('heroDesc').textContent =
    `Série completa de ${featured.author} com ${featured.episodeIds.length} episódios disponíveis para ouvir agora no Player Direto, Spotify ou YouTube.`;
  document.getElementById('heroStats').innerHTML = `
    <span>📖 ${CATALOG.stats.totalBibleEpisodes ? CATALOG.stats.totalBibleEpisodes.toLocaleString('pt-BR') + ' Estudos Bíblicos (PT/EN/ES)' : '66 Livros da Bíblia'}</span>
    <span>📚 ${CATALOG.stats.totalBooks} Livros</span>
    <span>🎧 ${CATALOG.stats.totalEpisodes.toLocaleString('pt-BR')} Episódios</span>
    <span>☀️ ${CATALOG.stats.totalSaturdays} Sábados</span>
    <span>⛪ ${CATALOG.stats.totalSundays} Sermões</span>
  `;
  document.getElementById('heroActions').innerHTML = `
    <button class="btn-primary" onclick="playEpisodeList(${JSON.stringify(featured.episodeIds)}, 0)">▶ Ouvir Episódio 1</button>
    <button class="btn-gold-outline" onclick="openBookModal('${featured.slug}')">📋 Ver todos os ${featured.episodeIds.length} capítulos</button>
    <a class="btn-ghost" href="${CATALOG.show.spotifyShowUrl}" target="_blank" rel="noopener">Spotify ↗</a>
    <a class="btn-ghost" href="${CATALOG.show.youtubeChannelUrl}" target="_blank" rel="noopener">YouTube ↗</a>
  `;
}

function renderContinueListening() {
  const hist = Object.values(getHistory()).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 15);
  const sec = document.getElementById('continueSection');
  if (!hist.length || !EP_MAP.size) {
    sec.classList.add('hidden');
    return;
  }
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

  const filtered = CATALOG.bible.books.filter(b => {
    if (BIBLE_TEST !== 'ALL' && b.test !== BIBLE_TEST) return false;
    if (BIBLE_LANG !== 'all' && (!b.langs[BIBLE_LANG] || b.langs[BIBLE_LANG].length === 0)) return false;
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
  }).join('') || '<p class="muted">Nenhum livro bíblico disponível nesse filtro.</p>';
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

  const body = `
    <div style="display:flex; gap:18px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
      ${b.image ? `<img src="${esc(b.image)}" style="width:110px;height:110px;border-radius:12px;object-fit:cover" />` : ''}
      <div style="flex:1; min-width:220px;">
        <span class="hero-tag" style="margin-bottom:6px">📖 BÍBLIA • ${b.test === 'AT' ? 'ANTIGO TESTAMENTO' : 'NOVO TESTAMENTO'} • ${esc(b.group.toUpperCase())}</span>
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
        <p style="font-weight:700;margin-bottom:6px;">⏳ ${activeLang === 'en' ? 'English' : activeLang === 'es' ? 'Español' : 'Português'} em produção automática 24/7</p>
        <p class="muted">${queuedCount > 0 ? `${queuedCount} capítulos já estão na fila do NotebookLM (fontes Holman + NAA prontas).` : 'Selecione outro idioma acima para ouvir agora.'}</p>
      </div>
    `}
  `;
  document.getElementById('detailModalBody').innerHTML = body;
  document.getElementById('detailModal').classList.remove('hidden');
}

function renderBooksCarousel() {
  document.getElementById('booksCountLabel').textContent = `${CATALOG.books.length} séries completas disponíveis`;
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

function renderEpisodeCarousel(containerId, ids, tag) {
  const hist = getHistory();
  document.getElementById(containerId).innerHTML = ids.map(id => {
    const ep = EP_MAP.get(id);
    if (!ep) return '';
    const done = hist[ep.id]?.completed;
    return `
      <div class="card" onclick="playEpisodeById(${ep.id})">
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

function renderCuratedTrails() {
  document.getElementById('curatedTrailsGrid').innerHTML = CATALOG.curatedTrails.map(t => `
    <div class="trail-card" style="border-left-color:${t.accent}" onclick="openTrailModal('${t.id}')">
      <h3>${esc(t.title)}</h3>
      <p>${esc(t.subtitle)}</p>
      <div class="trail-meta">🎧 ${t.episodeIds.length} episódios selecionados • Ver trilha →</div>
    </div>
  `).join('');
}

function renderChips() {
  document.getElementById('authorsChips').innerHTML = CATALOG.authors.map(a =>
    `<button class="chip" onclick="filterByAuthor('${esc(a.name).replace(/'/g, "\\'")}')">${esc(a.name)}<span>${a.count}</span></button>`
  ).join('');

  document.getElementById('themesChips').innerHTML = CATALOG.themes.map(t =>
    `<button class="chip" onclick="filterByTheme('${esc(t.name).replace(/'/g, "\\'")}')">${esc(t.name)}<span>${t.count}</span></button>`
  ).join('');
}

function renderUpcoming() {
  if (!CATALOG.upcoming || !CATALOG.upcoming.length) return;
  document.getElementById('upcomingSection').classList.remove('hidden');
  document.getElementById('upcomingCarousel').innerHTML = CATALOG.upcoming.map(u => `
    <div class="card">
      <div class="card-cover-wrap">
        <img src="${esc(u.cover || (CATALOG.books[0]?.image || ''))}" loading="lazy" alt="${esc(u.title)}" />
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
  const body = `
    <div style="display:flex; gap:18px; flex-wrap:wrap; align-items:center; margin-bottom:14px;">
      <img src="${esc(book.image)}" style="width:120px;height:120px;border-radius:12px;object-fit:cover" />
      <div style="flex:1; min-width:220px;">
        <span class="hero-tag" style="margin-bottom:6px">LIVRO COMPLETO</span>
        <h2>${esc(book.title)}</h2>
        <p class="muted">${esc(book.author)} • ${book.episodeIds.length} episódios</p>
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
  document.getElementById('detailModalBody').innerHTML = body;
  document.getElementById('detailModal').classList.remove('hidden');
}

function openTrailModal(trailId, customTrailObj = null) {
  const trail = customTrailObj || CATALOG.curatedTrails.find(t => t.id === trailId);
  if (!trail) return;
  const hist = getHistory();
  const shareUrl = buildShareableTrailUrl(trail.title, trail.episodeIds);
  const body = `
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
  document.getElementById('detailModalBody').innerHTML = body;
  document.getElementById('detailModal').classList.remove('hidden');
}

function closeModal(id) {
  document.getElementById(id).classList.add('hidden');
}

/* Search & Filters */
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
  showFilteredEpisodes(`Autor: ${author}`, CATALOG.episodes.filter(e => e.a === author));
}
function filterByTheme(theme) {
  showFilteredEpisodes(`Tema: ${theme}`, CATALOG.episodes.filter(e => e.th.includes(theme)));
}
function resetFilters() {
  document.getElementById('searchInput').value = '';
  document.getElementById('searchSection').classList.add('hidden');
}

/* Dual Player: Audio / Spotify / YouTube */
function playEpisodeById(id) {
  playEpisodeList([id], 0);
}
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
  renderActivePlayerPane();
}
function playNextInQueue() {
  if (!CURRENT_EP || !CURRENT_QUEUE.length) return;
  const idx = CURRENT_QUEUE.indexOf(CURRENT_EP.id);
  if (idx >= 0 && idx + 1 < CURRENT_QUEUE.length) {
    playEpisodeList(CURRENT_QUEUE, idx + 1);
  }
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
          <span>Este episódio ainda não teve o ID do YouTube vinculado automaticamente.</span>
          <a class="btn-primary btn-sm" href="https://www.youtube.com/channel/${CATALOG.show.youtubeChannelId}/search?query=${q}" target="_blank" rel="noopener">🔴 Assistir no Canal YouTube ↗</a>
        </div>`;
    }
  }
}
function setSpeed(rate) {
  document.getElementById('htmlAudio').playbackRate = rate;
  toast(`Velocidade: ${rate}x`);
}
function closePlayer() {
  document.getElementById('htmlAudio').pause();
  document.getElementById('playerDock').classList.add('hidden');
}

/* Minhas Trilhas + Link Compartilhável */
function buildShareableTrailUrl(title, ids) {
  const payload = btoa(unescape(encodeURIComponent(JSON.stringify({ t: title, ids }))));
  return `${location.origin}${location.pathname}#trilha=${payload}`;
}
function checkSharedTrailHash() {
  if (!location.hash.startsWith('#trilha=')) return;
  try {
    const raw = location.hash.slice('#trilha='.length);
    const data = JSON.parse(decodeURIComponent(escape(atob(raw))));
    if (data?.t && Array.isArray(data.ids) && data.ids.length) {
      openTrailModal(null, { id: 'shared', title: `${data.t} (Compartilhada)`, subtitle: 'Trilha compartilhada via link.', episodeIds: data.ids });
    }
  } catch { /* ignore invalid hash */ }
}
function copyText(txt) {
  navigator.clipboard?.writeText(txt).then(() => toast('Link da trilha copiado!')).catch(() => prompt('Copie o link:', txt));
}
function openMyTrailsModal() {
  renderMyTrailsList();
  document.getElementById('myTrailsModal').classList.remove('hidden');
}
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
function addCurrentToTrail() {
  if (CURRENT_EP) promptAddEpisodeToTrail(CURRENT_EP.id);
}
function promptAddEpisodeToTrail(epId) {
  let trails = getMyTrails();
  if (!trails.length) {
    trails = [{ id: 't_' + Date.now(), title: 'Minha Trilha Favorita', episodeIds: [] }];
  }
  const idx = trails.length === 1
    ? 0
    : Number(prompt('Escolha o número da trilha:\n' + trails.map((t, i) => `${i + 1}. ${t.title} (${t.episodeIds.length} eps)`).join('\n'), '1')) - 1;
  const target = trails[idx] || trails[0];
  if (!target.episodeIds.includes(epId)) target.episodeIds.push(epId);
  saveMyTrails(trails);
  toast(`Episódio adicionado à trilha "${target.title}"!`);
}
function deleteMyTrail(id) {
  saveMyTrails(getMyTrails().filter(t => t.id !== id));
  renderMyTrailsList();
}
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

/* History Modal + Export/Import */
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
function clearHistory() {
  if (!confirm('Limpar todo o histórico local?')) return;
  saveHistory({});
  openHistoryModal();
}

boot().catch(err => {
  document.getElementById('heroDesc').textContent = 'Erro ao carregar catálogo: ' + err.message;
});
