const state = {
  data: null,
  userPrompts: null,
  userPromptsPromise: null,
  details: null,
  detailsPromise: null,
  query: '',
  filters: new Map(),
  sort: 'recent',
  shown: 36,
  modalTrigger: null
};
const THEME_KEY = 'ai-image-archive-theme';
const DATA_VERSION = 'gallery-2026-12-26';
const PUBLIC_ASSET_VERSION = DATA_VERSION;
const $ = (selector, root = document) => root.querySelector(selector);
const cleanText = (value) => typeof value === 'string' ? value.trim() : '';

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
  for (const child of (Array.isArray(children) ? children : [children])) {
    if (child !== null && child !== undefined) node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

function toast(message) {
  const box = $('#toast');
  box.textContent = message;
  box.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => box.classList.remove('show'), 2200);
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = el('textarea', { class: 'copy-fallback' });
    area.value = text;
    document.body.append(area);
    area.select();
    document.execCommand('copy');
    area.remove();
  }
  toast(successMessage);
}

async function copyPrompt(work) {
  try {
    const full = await hydrateWork(work);
    const prompt = cleanText(full.userInstruction);
    if (!prompt) {
      toast('该作品未提取到原始用户提示词；详情中保留了实际执行文本');
      return;
    }
    await copyText(prompt, '用户原始提示词已复制');
  } catch {
    toast('完整提示词暂时无法加载');
  }
}

async function copyEffectivePrompt(work) {
  try {
    const full = await hydrateFullWork(work);
    const prompt = cleanText(full.prompt);
    if (!prompt) {
      toast('该作品没有可复制的执行文本');
      return;
    }
    await copyText(prompt, '实际执行文本已复制');
  } catch {
    toast('执行文本暂时无法加载');
  }
}

async function ensureDetails() {
  if (state.details) return state.details;
  if (!state.detailsPromise) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    state.detailsPromise = fetch('data/gallery-details.json?v=' + DATA_VERSION, {
      cache: 'force-cache',
      signal: controller.signal
    }).then((response) => {
      if (!response.ok) throw new Error('完整提示词加载失败');
      return response.json();
    }).then((details) => {
      state.details = details;
      return details;
    }).finally(() => {
      clearTimeout(timeout);
    });
    state.detailsPromise.catch(() => {
      state.detailsPromise = null;
    });
  }
  return state.detailsPromise;
}

async function hydrateWork(work) {
  const prompts = await ensureUserPrompts();
  return { ...work, userInstruction: prompts[work.id] || '' };
}

async function ensureUserPrompts() {
  if (state.userPrompts) return state.userPrompts;
  if (!state.userPromptsPromise) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 60000);
    state.userPromptsPromise = fetch('data/gallery-user-prompts.manifest.json?v=' + DATA_VERSION, {
      cache: 'force-cache',
      signal: controller.signal
    }).then((response) => {
      if (!response.ok) throw new Error('用户提示词加载失败');
      return response.json();
    }).then((manifest) => Promise.all(manifest.parts.map((part) => fetch('data/' + part + '?v=' + DATA_VERSION, {
      cache: 'force-cache',
      signal: controller.signal
    }).then((response) => {
      if (!response.ok) throw new Error('用户提示词分片加载失败');
      return response.text();
    }))).then((parts) => JSON.parse(parts.join('')))).then((prompts) => {
      state.userPrompts = prompts;
      return prompts;
    }).finally(() => {
      clearTimeout(timeout);
    });
    state.userPromptsPromise.catch(() => {
      state.userPromptsPromise = null;
    });
  }
  return state.userPromptsPromise;
}

async function hydrateFullWork(work) {
  const details = await ensureDetails();
  return { ...work, ...(details[work.id] || {}) };
}

const relationLabel = (relation) => relation === 'edit' ? '修改版' : relation === 'new_creation' ? '新创作' : '初始创作';
const promptSourceLabel = (source) => ({
  execution: '实际执行文本',
  user: '用户原始提示词',
  context: '补充上下文文本',
  unknown: '执行文本未知'
}[source] || '对话文本');

function publicAssetUrl(path) {
  if (typeof path !== 'string' || path.startsWith('/api/')) return path;
  return path + (path.includes('?') ? '&' : '?') + 'v=' + PUBLIC_ASSET_VERSION;
}

function artImage(work, eager = false) {
  return el('img', {
    src: publicAssetUrl(work.image),
    alt: work.title,
    loading: eager ? 'eager' : 'lazy',
    width: work.width,
    height: work.height
  });
}

function activeFilterCount() {
  return [...state.filters.values()].reduce((sum, set) => sum + set.size, 0);
}

function syncUrlState(hash = '') {
  const params = new URLSearchParams();
  if (state.query.trim()) params.set('q', state.query.trim());
  if (state.sort !== 'recent') params.set('sort', state.sort);
  for (const [group, selected] of state.filters) {
    for (const label of selected) params.append('tag', group + '|' + label);
  }
  const query = params.toString();
  history.replaceState(null, '', location.pathname + (query ? '?' + query : '') + hash);
}

function restoreUrlState() {
  const params = new URLSearchParams(location.search);
  state.query = params.get('q') || '';
  const sort = params.get('sort');
  if (sort === 'title' || sort === 'series' || sort === 'recent') state.sort = sort;
  for (const raw of params.getAll('tag')) {
    const divider = raw.indexOf('|');
    if (divider < 1) continue;
    const group = raw.slice(0, divider);
    const label = raw.slice(divider + 1);
    const config = state.data.filterGroups[group];
    if (!config || !config.values.some((item) => item.label === label)) continue;
    const selected = state.filters.get(group) || new Set();
    selected.add(label);
    state.filters.set(group, selected);
  }
}

function toggleFilter(group, label) {
  const selected = state.filters.get(group) || new Set();
  selected.has(label) ? selected.delete(label) : selected.add(label);
  selected.size ? state.filters.set(group, selected) : state.filters.delete(group);
  state.shown = 36;
  renderFilters();
  renderActiveFilters();
  renderGallery();
  syncUrlState();
}

function filteredWorks() {
  const query = state.query.trim().toLocaleLowerCase('zh-CN');
  let list = state.data.works.filter((work) => {
    if (query) {
      const details = state.details?.[work.id] || {};
      const prompt = cleanText(details.prompt);
      const userInstruction = cleanText(state.userPrompts?.[work.id] || details.userInstruction);
      const haystack = (work.title + ' ' + work.seriesTitle + ' ' + work.tags.join(' ') + ' ' + prompt + ' ' + userInstruction).toLocaleLowerCase('zh-CN');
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
  const article = el('article', { class: 'work-card ' + shape + ' rhythm-' + (index % 9) });
  const open = () => openDetail(work);
  article.append(
    el('button', { class: 'work-visual', type: 'button', onClick: open, 'aria-label': '查看 ' + work.title }, [
      artImage(work),
      el('span', { class: 'work-index', text: String(index + 1).padStart(3, '0') }),
      el('span', { class: 'relation ' + work.relation, text: relationLabel(work.relation) })
    ]),
    el('div', { class: 'work-copy' }, [
      el('p', { class: 'meta', text: work.medium + ' · ' + work.ratio + ' · ' + work.platform }),
      el('h3', { text: work.title }),
      el('div', { class: 'tag-line' }, work.tags.filter((tag) => tag !== '未知').slice(0, 4).map((tag) => el('span', { text: tag }))),
      el('div', { class: 'work-actions' }, [
        el('button', { type: 'button', text: '查看详情', onClick: open }),
        el('button', { type: 'button', text: '复制用户提示词', onClick: () => copyPrompt(work) })
      ])
    ])
  );
  return article;
}

function renderGallery() {
  const list = filteredWorks();
  const visible = list.slice(0, state.shown);
  $('#gallery').replaceChildren(...visible.map(workCard));
  $('#resultSummary').textContent = list.length.toLocaleString('zh-CN') + ' 张匹配成图 · ' + state.data.scope.series.toLocaleString('zh-CN') + ' 个系列';
  $('#loadMore').hidden = visible.length >= list.length;
  $('#loadMore').textContent = '继续浏览 · ' + visible.length.toLocaleString('zh-CN') + ' / ' + list.length.toLocaleString('zh-CN');
}

function renderFilters() {
  $('#filterPanel').replaceChildren(...Object.entries(state.data.filterGroups).map(([group, config]) => {
    const selected = state.filters.get(group) || new Set();
    const groupLabel = group === 'media' ? '媒介 / 表现' : config.label;
    return el('section', { class: 'filter-group' }, [
      el('h3', { text: groupLabel }),
      el('div', {}, config.values.map(({ label, count }) => el('button', {
        type: 'button',
        class: selected.has(label) ? 'active' : '',
        onClick: () => toggleFilter(group, label)
      }, [label, el('small', { text: count })])))
    ]);
  }));
  $('#filterCount').textContent = activeFilterCount();
}

function renderActiveFilters() {
  const chips = [];
  for (const [group, selected] of state.filters) {
    for (const label of selected) chips.push(el('button', { type: 'button', onClick: () => toggleFilter(group, label) }, label + ' ×'));
  }
  if (chips.length) {
    chips.push(el('button', {
      class: 'clear',
      type: 'button',
      text: '清除全部',
      onClick: () => {
        state.filters.clear();
        state.shown = 36;
        renderFilters();
        renderActiveFilters();
        renderGallery();
        syncUrlState();
      }
    }));
  }
  $('#activeFilters').replaceChildren(...chips);
}

async function loadEffectivePrompt(work, summary, button, status, pre) {
  button.disabled = true;
  button.textContent = '正在读取实际执行文本…';
  status.textContent = '';
  try {
    const full = await hydrateFullWork(work);
    const prompt = cleanText(full.prompt);
    if (!prompt) {
      status.textContent = '该记录没有可提取的实际执行文本。';
      button.disabled = false;
      button.textContent = '重新加载';
      return;
    }
    summary.textContent = promptSourceLabel(full.promptSource) + ' · ' + prompt.length.toLocaleString('zh-CN') + ' 字符';
    pre.textContent = prompt;
    pre.hidden = false;
    button.replaceWith(el('button', { type: 'button', text: '复制实际执行文本', onClick: () => copyEffectivePrompt(work) }));
  } catch {
    status.textContent = '执行文本加载失败，请稍后重试。';
    button.disabled = false;
    button.textContent = '重新加载';
  }
}

function promptPanel(work) {
  const userPrompt = cleanText(work.userInstruction);
  const primary = el('section', { class: 'prompt-panel' }, [
    el('header', {}, [
      el('div', {}, [
        el('small', { text: '用户原始提示词' }),
        el('b', { text: userPrompt ? userPrompt.length.toLocaleString('zh-CN') + ' 字符' : '未提取' })
      ]),
      el('button', {
        type: 'button',
        text: userPrompt ? '复制用户提示词' : '无法复制',
        disabled: !userPrompt,
        onClick: () => copyPrompt(work)
      })
    ]),
    el('pre', { text: userPrompt || '未提取到本次对话中的原始用户提示词。下方保留可识别到的实际执行文本，不将其冒充为用户提示词。' })
  ]);
  const note = el('p', {
    class: 'prompt-note',
    text: userPrompt ? '这是本次对话中的原始用户指令；执行文本与上下文单独收纳在下方。' : '该条记录缺少可提取的原始用户指令，公开站不补写。'
  });
  const summary = el('summary', { text: '查看实际执行文本（按需加载）' });
  const status = el('p', { class: 'effective-status' });
  const button = el('button', { type: 'button', text: '加载实际执行文本' });
  const pre = el('pre', { hidden: true });
  button.addEventListener('click', () => loadEffectivePrompt(work, summary, button, status, pre));
  const effective = el('details', { class: 'effective-prompt' }, [
    summary,
    el('div', { class: 'effective-actions' }, [button, status]),
    pre
  ]);
  return [primary, note, effective];
}

async function openDetail(work, updateHash = true) {
  const detail = $('#detail');
  if (!detail.classList.contains('open')) state.modalTrigger = document.activeElement;
  $('#detailContent').replaceChildren(el('div', { class: 'detail-loading' }, [
    el('h2', { text: '正在加载提示词…' }),
    el('p', { text: '图片与作品索引已就绪，正在读取原始用户指令。' })
  ]));
  detail.classList.add('open');
  detail.setAttribute('aria-hidden', 'false');
  document.body.classList.add('modal-open');
  if (updateHash) syncUrlState('#work=' + encodeURIComponent(work.id));
  try {
    work = await hydrateWork(work);
  } catch {
    $('#detailContent').replaceChildren(el('div', { class: 'detail-loading' }, [
      el('h2', { text: '提示词加载失败' }),
      el('p', { text: '作品图片仍可查看，请稍后重试。' }),
      el('button', { type: 'button', text: '重新加载', onClick: () => openDetail(work, false) })
    ]));
    $('#detail .close')?.focus();
    return;
  }
  const versions = state.data.works.filter((item) => item.seriesId === work.seriesId).sort((a, b) => a.versionIndex - b.versionIndex);
  const versionRail = el('section', { class: 'version-rail' }, [
    el('header', {}, [
      el('h3', { text: '版本关系 · ' + versions.length }),
      el('p', { text: '再来 = 新创作；明确修改才是修改版' })
    ]),
    el('div', {}, versions.map((version) => el('button', {
      type: 'button',
      class: version.id === work.id ? 'active' : '',
      onClick: () => openDetail(version)
    }, [
      artImage(version),
      el('span', { text: 'V' + version.versionIndex }),
      el('em', { text: relationLabel(version.relation) })
    ])))
  ]);
  $('#detailContent').replaceChildren(
    el('div', { class: 'detail-art' }, [
      artImage(work, true),
      el('div', { class: 'detail-counter', text: work.versionIndex + ' / ' + work.versionCount })
    ]),
    el('div', { class: 'detail-copy' }, [
      el('p', { class: 'eyebrow', text: work.medium + ' · ' + work.ratio + ' · ' + relationLabel(work.relation) }),
      el('h2', { id: 'detailTitle', text: work.title }),
      el('p', { class: 'series-name', text: '系列：' + work.seriesTitle }),
      el('div', { class: 'detail-tags' }, work.tags.filter((tag) => tag !== '未知').slice(0, 14).map((tag) => el('span', { text: tag }))),
      ...promptPanel(work),
      versionRail
    ])
  );
  $('#detail .close')?.focus();
}

function closeDetail() {
  const detail = $('#detail');
  if (!detail.classList.contains('open')) return;
  detail.classList.remove('open');
  detail.setAttribute('aria-hidden', 'true');
  document.body.classList.remove('modal-open');
  if (location.hash.startsWith('#work=')) syncUrlState('');
  const trigger = state.modalTrigger;
  state.modalTrigger = null;
  if (trigger && typeof trigger.focus === 'function') trigger.focus();
}

function renderHero() {
  const picks = [];
  const seen = new Set();
  for (const work of state.data.works) {
    if (!seen.has(work.seriesId)) {
      picks.push(work);
      seen.add(work.seriesId);
      if (picks.length === 7) break;
    }
  }
  $('#heroStage').replaceChildren(...picks.map((work, index) => el('button', {
    class: 'hero-art art-' + (index + 1),
    type: 'button',
    onClick: () => openDetail(work),
    'aria-label': '打开 ' + work.title
  }, [artImage(work, index < 3), el('span', { text: work.title })])));
  $('#workCount').textContent = state.data.scope.works.toLocaleString('zh-CN');
  $('#seriesCount').textContent = state.data.scope.series.toLocaleString('zh-CN');
  $('#conversationCount').textContent = state.data.scope.scannedConversations.toLocaleString('zh-CN');
  $('#evidenceNote').textContent = state.data.evidenceNote;
}

function renderSeries() {
  $('#seriesRail').replaceChildren(...state.data.series.slice(0, 18).map((series, index) => el('button', {
    type: 'button',
    onClick: () => {
      state.query = series.title;
      $('#searchInput').value = series.title;
      state.shown = 36;
      renderGallery();
      syncUrlState();
      document.querySelector('#library').scrollIntoView({ behavior: 'smooth' });
    }
  }, [
    el('span', { class: 'series-number', text: String(index + 1).padStart(2, '0') }),
    el('img', { src: publicAssetUrl(series.cover), alt: '', loading: 'lazy' }),
    el('div', {}, [
      el('h3', { text: series.title }),
      el('p', { text: series.count + ' 张关联成图' }),
      el('span', { text: series.tags.slice(0, 3).join(' · ') })
    ])
  ])));
}

function closeMobileMenu() {
  const menu = $('#mobileMenu');
  const toggle = $('#menuToggle');
  if (!menu || !toggle) return;
  menu.hidden = true;
  toggle.setAttribute('aria-expanded', 'false');
}

function prefetchUserPrompts() {
  const load = () => ensureUserPrompts().then(() => {
    if (state.query.trim()) renderGallery();
  }).catch(() => { });
  if (typeof window.requestIdleCallback === 'function') window.requestIdleCallback(load, { timeout: 2500 });
  else setTimeout(load, 1200);
}

function debounce(fn, delay = 160) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

async function init() {
  applyTheme(preferredTheme(), false);
  const response = await fetch('data/gallery-index.json?v=' + DATA_VERSION, { cache: 'force-cache' });
  if (!response.ok) throw new Error('作品索引加载失败');
  state.data = await response.json();
  restoreUrlState();
  $('#searchInput').value = state.query;
  $('#sortSelect').value = state.sort;
  renderHero();
  renderFilters();
  renderActiveFilters();
  renderGallery();
  renderSeries();
  const menu = $('#mobileMenu');
  const menuToggle = $('#menuToggle');
  if (menu && menuToggle) {
    menuToggle.addEventListener('click', () => {
      menu.hidden = !menu.hidden;
      menuToggle.setAttribute('aria-expanded', String(!menu.hidden));
    });
    menu.querySelectorAll('a').forEach((link) => link.addEventListener('click', closeMobileMenu));
  }
  $('#searchInput').addEventListener('input', debounce(async (event) => {
    state.query = event.target.value;
    state.shown = 36;
    syncUrlState();
    try {
      if (state.query.trim()) await ensureUserPrompts();
    } catch {
      toast('用户提示词暂时加载失败，已保留标题与标签搜索');
    }
    renderGallery();
  }));
  $('#sortSelect').addEventListener('change', (event) => {
    state.sort = event.target.value;
    renderGallery();
    syncUrlState();
  });
  $('#filterToggle').addEventListener('click', () => {
    $('#filterPanel').hidden = !$('#filterPanel').hidden;
  });
  $('#loadMore').addEventListener('click', () => {
    state.shown += 36;
    renderGallery();
  });
  $('#randomWork').addEventListener('click', () => {
    const list = filteredWorks();
    if (list.length) openDetail(list[Math.floor(Math.random() * list.length)]);
  });
  $('#themeToggle').addEventListener('click', () => applyTheme(document.documentElement.dataset.theme === 'day' ? 'night' : 'day'));
  document.querySelectorAll('[data-close]').forEach((button) => button.addEventListener('click', closeDetail));
  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      closeMobileMenu();
      closeDetail();
    }
  });
  prefetchUserPrompts();
  if (location.hash.startsWith('#work=')) {
    const id = decodeURIComponent(location.hash.slice(6));
    const work = state.data.works.find((item) => item.id === id);
    if (work) openDetail(work, false);
  }
}

init().catch((error) => document.body.replaceChildren(el('main', { class: 'fatal-error' }, [
  el('h1', { text: '页面加载失败' }),
  el('p', { text: error.message })
])));

