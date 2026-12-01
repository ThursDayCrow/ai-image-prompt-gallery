const state = { data: null, details: null, detailsPromise: null, query: '', filters: new Map(), sort: 'recent', shown: 36 };
const THEME_KEY = 'ai-image-archive-theme';
const PUBLIC_ASSET_VERSION = 'hq-2026-11-29';
const $ = (selector, root = document) => root.querySelector(selector);

function preferredTheme() {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'day' || saved === 'night') return saved;
  } catch { }
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'day' : 'night';
}

function applyTheme(theme, persist = true) {
  const mode = theme === 'day' ? 'day' : 'night';
  document.documentElement.dataset.theme = mode;
  const toggle = $('#themeToggle');
  if (toggle) {
    toggle.textContent = mode === 'day' ? '夜晚模式' : '白天模式';
    toggle.setAttribute('aria-pressed', String(mode === 'day'));
    toggle.setAttribute('aria-label', mode === 'day' ? '切换到夜晚模式' : '切换到白天模式');
  }
  if (persist) {
    try { localStorage.setItem(THEME_KEY, mode); } catch { }
  }
}

function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (value !== null && value !== undefined && value !== false) node.setAttribute(key, value === true ? '' : value);
  }
  for (const child of (Array.isArray(children) ? children : [children])) if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  return node;
}

function toast(message) {
  const box = $('#toast'); box.textContent = message; box.classList.add('show');
  clearTimeout(toast.timer); toast.timer = setTimeout(() => box.classList.remove('show'), 1800);
}

async function copyPrompt(work) {
  if (work.promptSource === 'unknown') return toast('该作品的文字提示词未知');
  const full = await hydrateWork(work);
  try { await navigator.clipboard.writeText(full.prompt); }
  catch { const area = el('textarea'); area.value = full.prompt; document.body.append(area); area.select(); document.execCommand('copy'); area.remove(); }
  toast('完整提示词已复制');
}

async function ensureDetails() {
  if (state.details) return state.details;
  if (!state.detailsPromise) state.detailsPromise = fetch('data/gallery-details.json', { cache: 'no-cache' }).then((response) => {
    if (!response.ok) throw new Error('完整提示词加载失败');
    return response.json();
  }).then((details) => (state.details = details));
  return state.detailsPromise;
}

async function hydrateWork(work) {
  const details = await ensureDetails();
  return { ...work, ...(details[work.id] || {}) };
}

const relationLabel = (relation) => relation === 'edit' ? '修改版' : relation === 'new_creation' ? '新创作' : '初始创作';
const promptSourceLabel = (source) => ({ execution: '原生执行提示词', user: '用户完整提示词', context: '对话上下文完整提示词', unknown: '提示词未知' }[source] || '对话提示词');
function publicAssetUrl(path) {
  if (typeof path !== 'string' || path.startsWith('/api/')) return path;
  return `${path}${path.includes('?') ? '&' : '?'}v=${PUBLIC_ASSET_VERSION}`;
}
function artImage(work, eager = false) { return el('img', { src: publicAssetUrl(work.image), alt: work.title, loading: eager ? 'eager' : 'lazy', width: work.width, height: work.height }); }
function activeFilterCount() { return [...state.filters.values()].reduce((sum, set) => sum + set.size, 0); }

function toggleFilter(group, label) {
  const selected = state.filters.get(group) || new Set();
  selected.has(label) ? selected.delete(label) : selected.add(label);
  selected.size ? state.filters.set(group, selected) : state.filters.delete(group);
  state.shown = 36; renderFilters(); renderActiveFilters(); renderGallery();
}

function filteredWorks() {
  const query = state.query.trim().toLocaleLowerCase('zh-CN');
  let list = state.data.works.filter((work) => {
    if (query) {
      const prompt = state.details?.[work.id]?.prompt || '';
      const haystack = `${work.title} ${work.seriesTitle} ${work.tags.join(' ')} ${prompt}`.toLocaleLowerCase('zh-CN');
      if (!haystack.includes(query)) return false;
    }
    for (const [group, selected] of state.filters) {
      const values = new Set(work.tagGroups[group] || []);
      if (![...selected].some((value) => values.has(value))) return false;
    }
    return true;
  });
  if (state.sort === 'title') list.sort((a, b) => a.title.localeCompare(b.title, 'zh-CN'));
  else if (state.sort === 'series') list.sort((a, b) => b.versionCount - a.versionCount || String(b.generatedAt).localeCompare(String(a.generatedAt)));
  else list.sort((a, b) => String(b.generatedAt).localeCompare(String(a.generatedAt)));
  return list;
}

function workCard(work, index) {
  const shape = work.width / work.height > 1.35 ? 'landscape' : work.height / work.width > 1.35 ? 'portrait' : 'square';
  const article = el('article', { class: `work-card ${shape} rhythm-${index % 9}` });
  const open = () => openDetail(work);
  article.append(
    el('button', { class: 'work-visual', type: 'button', onClick: open, 'aria-label': `查看 ${work.title}` }, [artImage(work), el('span', { class: 'work-index', text: String(index + 1).padStart(3, '0') }), el('span', { class: `relation ${work.relation}`, text: relationLabel(work.relation) })]),
    el('div', { class: 'work-copy' }, [
      el('p', { class: 'meta', text: `${work.medium} · ${work.ratio} · ${work.platform}` }),
      el('h3', { text: work.title }),
      el('div', { class: 'tag-line' }, work.tags.filter((tag) => tag !== '未知').slice(0, 4).map((tag) => el('span', { text: tag }))),
      el('div', { class: 'work-actions' }, [el('button', { type: 'button', text: '查看详情', onClick: open }), el('button', { type: 'button', text: work.promptSource === 'unknown' ? '提示词未知' : '复制提示词', disabled: work.promptSource === 'unknown', onClick: () => copyPrompt(work) })])
    ])
  );
  return article;
}

function renderGallery() {
  const list = filteredWorks(); const visible = list.slice(0, state.shown);
  $('#gallery').replaceChildren(...visible.map(workCard));
  $('#resultSummary').textContent = `${list.length.toLocaleString('zh-CN')} 张匹配成图 · ${state.data.scope.series.toLocaleString('zh-CN')} 个系列`;
  $('#loadMore').hidden = visible.length >= list.length;
  $('#loadMore').textContent = `继续浏览 · ${visible.length.toLocaleString('zh-CN')} / ${list.length.toLocaleString('zh-CN')}`;
}

function renderFilters() {
  $('#filterPanel').replaceChildren(...Object.entries(state.data.filterGroups).map(([group, config]) => {
    const selected = state.filters.get(group) || new Set();
    return el('section', { class: 'filter-group' }, [el('h3', { text: config.label }), el('div', {}, config.values.map(({ label, count }) => el('button', { type: 'button', class: selected.has(label) ? 'active' : '', onClick: () => toggleFilter(group, label) }, [label, el('small', { text: count })])))]);
  }));
  $('#filterCount').textContent = activeFilterCount();
}

function renderActiveFilters() {
  const chips = [];
  for (const [group, selected] of state.filters) for (const label of selected) chips.push(el('button', { type: 'button', onClick: () => toggleFilter(group, label) }, `${label} ×`));
  if (chips.length) chips.push(el('button', { class: 'clear', type: 'button', text: '清除全部', onClick: () => { state.filters.clear(); state.shown = 36; renderFilters(); renderActiveFilters(); renderGallery(); } }));
  $('#activeFilters').replaceChildren(...chips);
}

async function openDetail(work, updateHash = true) {
  $('#detailContent').replaceChildren(el('div', { class: 'detail-loading' }, [el('h2', { text: '正在加载完整提示词…' }), el('p', { text: '图片与作品索引已就绪。' })]));
  $('#detail').classList.add('open'); $('#detail').setAttribute('aria-hidden', 'false'); document.body.classList.add('modal-open');
  if (updateHash) history.replaceState(null, '', `#work=${encodeURIComponent(work.id)}`);
  work = await hydrateWork(work);
  const versions = state.data.works.filter((item) => item.seriesId === work.seriesId).sort((a, b) => a.versionIndex - b.versionIndex);
  const promptPanel = el('section', { class: 'prompt-panel' }, [
    el('header', {}, [el('div', {}, [el('small', { text: promptSourceLabel(work.promptSource) }), el('b', { text: work.promptSource === 'unknown' ? '无文字记录' : `${work.prompt.length.toLocaleString('zh-CN')} 字符` })]), el('button', { type: 'button', text: work.promptSource === 'unknown' ? '不可复制' : '复制完整提示词', disabled: work.promptSource === 'unknown', onClick: () => copyPrompt(work) })]),
    el('pre', { text: work.prompt || '未知（原生记录中无可提取的文字提示词）' })
  ]);
  const versionRail = el('section', { class: 'version-rail' }, [
    el('header', {}, [el('h3', { text: `版本关系 · ${versions.length}` }), el('p', { text: '再来 = 新创作；明确修改 = 修改版' })]),
    el('div', {}, versions.map((version) => el('button', { type: 'button', class: version.id === work.id ? 'active' : '', onClick: () => openDetail(version) }, [artImage(version), el('span', { text: `V${version.versionIndex}` }), el('em', { text: relationLabel(version.relation) })])))
  ]);
  $('#detailContent').replaceChildren(
    el('div', { class: 'detail-art' }, [artImage(work, true), el('div', { class: 'detail-counter', text: `${work.versionIndex} / ${work.versionCount}` })]),
    el('div', { class: 'detail-copy' }, [
      el('p', { class: 'eyebrow', text: `${work.medium} · ${work.ratio} · ${relationLabel(work.relation)}` }),
      el('h2', { id: 'detailTitle', text: work.title }), el('p', { class: 'series-name', text: `系列：${work.seriesTitle}` }),
      el('div', { class: 'detail-tags' }, work.tags.filter((tag) => tag !== '未知').slice(0, 14).map((tag) => el('span', { text: tag }))),
      promptPanel,
      work.userInstruction ? el('details', { class: 'instruction' }, [el('summary', { text: '查看本次用户指令' }), el('p', { text: work.userInstruction })]) : null,
      versionRail
    ])
  );
}

function closeDetail() {
  $('#detail').classList.remove('open'); $('#detail').setAttribute('aria-hidden', 'true'); document.body.classList.remove('modal-open');
  if (location.hash.startsWith('#work=')) history.replaceState(null, '', `${location.pathname}${location.search}`);
}

function renderHero() {
  const picks = []; const seen = new Set();
  for (const work of state.data.works) if (!seen.has(work.seriesId)) { picks.push(work); seen.add(work.seriesId); if (picks.length === 7) break; }
  $('#heroStage').replaceChildren(...picks.map((work, index) => el('button', { class: `hero-art art-${index + 1}`, type: 'button', onClick: () => openDetail(work), 'aria-label': `打开 ${work.title}` }, [artImage(work, index < 3), el('span', { text: work.title })])));
  $('#workCount').textContent = state.data.scope.works.toLocaleString('zh-CN'); $('#seriesCount').textContent = state.data.scope.series.toLocaleString('zh-CN'); $('#conversationCount').textContent = state.data.scope.scannedConversations.toLocaleString('zh-CN'); $('#evidenceNote').textContent = state.data.evidenceNote;
}

function renderSeries() {
  $('#seriesRail').replaceChildren(...state.data.series.slice(0, 18).map((series, index) => el('button', { type: 'button', onClick: () => {
    state.query = series.title; $('#searchInput').value = series.title; state.shown = 36; renderGallery(); document.querySelector('#library').scrollIntoView({ behavior: 'smooth' });
  } }, [el('span', { class: 'series-number', text: String(index + 1).padStart(2, '0') }), el('img', { src: publicAssetUrl(series.cover), alt: '', loading: 'lazy' }), el('div', {}, [el('h3', { text: series.title }), el('p', { text: `${series.count} 张关联成图` }), el('span', { text: series.tags.slice(0, 3).join(' · ') })])])));
}

function renderInspiration(items = []) {
  const root = $('#inspirationResults');
  root.hidden = false;
  root.replaceChildren(...items.map((item) => {
    const image = typeof item.image === 'string' && item.image.startsWith('/api/inspiration/')
      ? el('img', { src: item.image, alt: item.title || '灵感图', loading: 'lazy' }) : null;
    return el('article', { class: 'inspiration-card' }, [
      image ? el('div', { class: 'inspiration-visual' }, image) : null,
      el('div', { class: 'inspiration-copy' }, [
        el('p', { class: 'meta', text: item.scope || '受保护资料' }),
        el('h3', { text: item.title || '未命名灵感' }),
        item.note ? el('p', { text: item.note }) : null,
        item.analysis ? el('details', {}, [el('summary', { text: '查看解析' }), el('p', { text: item.analysis })]) : null
      ])
    ]);
  }));
}

async function unlockInspiration(event) {
  event.preventDefault();
  const input = $('#inspirationKey'); const status = $('#inspirationStatus');
  const key = input.value;
  if (!key) { status.textContent = '请输入访问密钥'; return; }
  status.textContent = '正在由服务端验证…';
  try {
    const session = await fetch('/api/inspiration/session', { method: 'POST', headers: { 'content-type': 'application/json' }, credentials: 'include', body: JSON.stringify({ key }) });
    if (!session.ok) throw new Error(session.status === 404 ? '外部鉴权接口尚未连接' : '密钥无效或已失效');
    const response = await fetch('/api/inspiration/index', { credentials: 'include', cache: 'no-store' });
    if (!response.ok) throw new Error('灵感集读取失败');
    const payload = await response.json();
    input.value = '';
    status.textContent = `已授权 · ${payload.items?.length || 0} 条受保护资料`;
    renderInspiration(payload.items || []);
  } catch (error) { status.textContent = error.message; }
}

function debounce(fn, delay = 160) { let timer; return (...args) => { clearTimeout(timer); timer = setTimeout(() => fn(...args), delay); }; }
async function init() {
  applyTheme(preferredTheme(), false);
  const response = await fetch('data/gallery-index.json', { cache: 'no-cache' }); if (!response.ok) throw new Error('作品索引加载失败'); state.data = await response.json();
  renderHero(); renderFilters(); renderActiveFilters(); renderGallery(); renderSeries();
  $('#searchInput').addEventListener('input', debounce(async (event) => { state.query = event.target.value; state.shown = 36; if (state.query.trim()) await ensureDetails(); renderGallery(); }));
  $('#sortSelect').addEventListener('change', (event) => { state.sort = event.target.value; renderGallery(); });
  $('#filterToggle').addEventListener('click', () => { $('#filterPanel').hidden = !$('#filterPanel').hidden; });
  $('#loadMore').addEventListener('click', () => { state.shown += 36; renderGallery(); });
  $('#randomWork').addEventListener('click', () => { const list = filteredWorks(); if (list.length) openDetail(list[Math.floor(Math.random() * list.length)]); });
  $('#themeToggle').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'day' ? 'night' : 'day'));
  const inspirationForm = $('#inspirationForm'); if (inspirationForm) inspirationForm.addEventListener('submit', unlockInspiration);
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeDetail));
  document.addEventListener('keydown', (event) => { if (event.key === 'Escape') closeDetail(); });
  if (location.hash.startsWith('#work=')) { const id = decodeURIComponent(location.hash.slice(6)); const work = state.data.works.find((item) => item.id === id); if (work) openDetail(work, false); }
}
init().catch((error) => document.body.replaceChildren(el('main', { class: 'fatal-error' }, [el('h1', { text: '页面加载失败' }), el('p', { text: error.message })])));

