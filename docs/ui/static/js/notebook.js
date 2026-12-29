(() => {
  'use strict'
  const $ = selector => document.querySelector(selector)
  const home = $('#notebook')
  const dialog = $('#finder')
  const input = home ? $('#query') : $('#finder input')
  const output = home ? $('#entries') : $('.matches')
  const indexUrl = new URL(document.body.dataset.index, location.href)
  const notes = []
  const groups = new Map()
  const fold = text => text.normalize('NFKC').toLowerCase()

  // 使用 Antora 已解析的連結，保留子目錄與相對路徑。
  for (const link of document.querySelectorAll('.site-nav .nav-link')) {
    const group = link.closest('.has-children')?.querySelector(':scope > .nav-item__row .nav-text')
    if (!group) continue
    const topic = group.textContent.trim()
    if (!topic) continue
    const title = link.textContent.trim()
    const path = new URL(link.href).pathname
    groups.set(topic, (groups.get(topic) || 0) + 1)
    notes.push({ title, topic, path, href: link.href, key: fold(title + ' ' + topic) })
  }
  if (!notes.length) return

  function element(tag, text, className) {
    const el = document.createElement(tag)
    el.textContent = text
    if (className) el.className = className
    return el
  }

  let timer
  function notify(message) {
    $('#notice').textContent = message
    clearTimeout(timer)
    timer = setTimeout(() => { $('#notice').textContent = '' }, 3000)
  }

  function read(key) {
    try {
      const paths = JSON.parse(localStorage.getItem(key))
      if (Array.isArray(paths)) return paths.filter(path => notes.some(n => n.path === path))
    } catch { /* 瀏覽器可能禁止儲存。 */ }
    return []
  }

  function save(key, paths) {
    try {
      localStorage.setItem(key, JSON.stringify(paths))
    } catch {
      notify('瀏覽器禁止儲存，這次變更只在本頁有效')
    }
  }

  const stars = new Set(read('docs-stars'))
  const recent = read('docs-recent')
  const all = '全部筆記'
  const saved = '我的收藏'
  const historyLabel = '最近閱讀'
  let selected = all

  let refreshArticleBookmark = () => {}

  function bookmark(note, article = false) {
    const button = element('button', '', 'bookmark')
    function update() {
      const active = stars.has(note.path)
      button.textContent = active ? '★' : '☆'
      button.title = active ? '取消收藏' : '加入收藏'
      button.setAttribute('aria-label', button.title + ' ' + note.title)
      button.setAttribute('aria-pressed', String(active))
    }
    update()
    if (article) refreshArticleBookmark = update
    button.onclick = () => {
      if (stars.has(note.path)) stars.delete(note.path)
      else stars.add(note.path)
      save('docs-stars', [...stars])
      update()
      if (home) {
        $('#star-count').textContent = stars.size
        if (selected === saved) {
          render()
          ;($('#entries button') || $('#star-count').parentElement).focus()
        }
      }
    }
    return button
  }

  let failed = false
  let loading
  function loadIndex() {
    if (loading) return
    loading = fetch(indexUrl).then(response => {
      if (!response.ok) throw new Error()
      return response.json()
    }).then(data => {
      for (const note of notes) {
        const entry = data[note.path.slice(new URL('.', indexUrl).pathname.length)]
        if (!entry) continue
        note.summary = entry.summary
        note.usage = entry.usage
        note.body = entry.body
        note.detail = fold([entry.summary, entry.usage, entry.body].join(' '))
      }
      render()
    }).catch(() => {
      failed = true
      input.placeholder = '搜尋標題或分類…'
      notify('無法載入全文索引，目前可搜尋標題與分類')
    })
  }

  function row(note, words) {
    const item = element('div', '', 'entry')
    const link = element('a', '')
    link.href = note.href
    link.append(element('small', note.topic), element('strong', note.title))
    let excerpt = note.summary
    const word = words.find(w => !note.key.includes(w))
    const offset = word && note.body ? fold(note.body).indexOf(word) : -1
    if (offset >= 0) {
      const start = Math.max(0, offset - 26)
      excerpt = (start ? '…' : '') + note.body.slice(start, offset + 65)
    } else if (word && note.usage) excerpt = note.usage
    if (excerpt) link.append(element('span', excerpt))
    if (note.usage) {
      link.title = note.usage
      if (home && selected !== all && !words.length) link.append(element('span', note.usage))
    }
    item.append(link)
    if (home) item.append(bookmark(note))
    return item
  }

  function render() {
    const words = fold(input.value.trim()).split(/\s+/).filter(Boolean)
    let list = notes.filter(n => selected === all || selected === n.topic ||
      (selected === saved && stars.has(n.path)) ||
      (selected === historyLabel && recent.includes(n.path)))
    list = list.filter(n => words.every(w => n.key.includes(w) || n.detail?.includes(w)))
    if (home && $('#sort').value === 'name') {
      list.sort((a, b) => a.title.localeCompare(b.title, 'zh-TW', { numeric: true }))
    } else if (selected === historyLabel) {
      list.sort((a, b) => recent.indexOf(a.path) - recent.indexOf(b.path))
    } else if (words.length) {
      const rank = note => words.filter(w => fold(note.title).includes(w)).length
      list.sort((a, b) => rank(b) - rank(a))
    }
    if (home) {
      $('#selection').textContent = selected
      $('#total').textContent = list.length + ' 篇'
      $('#topic-select').value = groups.has(selected) ? selected : ''
      input.placeholder = failed ? '搜尋標題或分類…' : selected === all ? '搜尋標題、內文或指令…' : '搜尋「' + selected + '」…'
      for (const btn of document.querySelectorAll('#topics button')) {
        btn.setAttribute('aria-pressed', String(btn.value === selected))
      }
    }
    output.replaceChildren(...list.map(note => row(note, words)))
    if (!list.length) {
      const message = !words.length && selected === saved ? '按下筆記旁的星號，就能在這裡找到它。'
        : !words.length && selected === historyLabel ? '開啟筆記後，這裡會保留最近閱讀的 12 篇。'
          : '找不到符合的筆記，試試其他關鍵字。'
      const clear = element('button', home ? '查看全部筆記' : '清除搜尋', 'reset')
      clear.onclick = () => { input.value = ''; selected = all; refresh(); input.focus() }
      output.append(element('p', message), clear)
    }
  }

  // 首頁篩選條件保留在網址，返回清單時可繼續查閱。
  function refresh() {
    if (home) {
      const url = new URL(location.href)
      const params = { topic: selected === all ? '' : selected, q: input.value,
        sort: $('#sort').value === 'name' ? 'name' : '' }
      for (const [key, value] of Object.entries(params)) {
        if (value) url.searchParams.set(key, value)
        else url.searchParams.delete(key)
      }
      if (url.protocol.startsWith('http')) history.replaceState(null, '', url)
    }
    render()
  }

  if (home) {
    const params = new URLSearchParams(location.search)
    input.value = params.get('q') || ''
    if (params.get('sort') === 'name') $('#sort').value = 'name'
    $('#sort').onchange = refresh
    $('#stats').textContent = groups.size + ' 個主題　/　' + notes.length + ' 篇筆記'
    const picker = element('select', '')
    picker.id = 'topic-select'
    picker.setAttribute('aria-label', '依主題篩選')
    picker.add(new Option('選擇主題', ''))
    for (const [name, count] of groups) picker.add(new Option(name + '（' + count + '）', name))
    picker.onchange = () => { selected = picker.value || all; refresh() }
    $('#topics').after(picker)
    const options = [[all, notes.length], [saved, stars.size], [historyLabel, recent.length], ...groups]
    for (const [name, count] of options) {
      if (name === params.get('topic')) selected = name
      const button = element('button', name)
      button.value = name
      const counter = element('span', count)
      if (name === historyLabel) counter.id = 'recent-count'
      if (name === saved) counter.id = 'star-count'
      button.append(counter)
      button.onclick = () => { selected = name; refresh() }
      $('#topics').append(button)
    }
    render()
    $('#fallback').hidden = true
    home.hidden = false
    loadIndex()
  } else {
    const current = notes.find(n => n.path === location.pathname)
    if (current) {
      $('.doc h1').textContent = current.title
      const crumbs = $(".site-header__crumbs")
      const back = element("a", "全部筆記")
      back.href = $(".topbar__brand").href
      const category = element("a", current.topic)
      category.href = back.href + "?topic=" + encodeURIComponent(current.topic)
      crumbs.replaceChildren(back, category)
      save('docs-recent', [current.path, ...recent.filter(p => p !== current.path)].slice(0, 12))
      $('.doc__header').append(bookmark(current, true))
    }
    $('.search-open').hidden = false
    $('#finder button').onclick = () => dialog.close()
    for (const code of document.querySelectorAll('.doc pre > code')) {
      const copy = element('button', '複製', 'copy-code')
      copy.onclick = async () => {
        try {
          await navigator.clipboard.writeText(code.textContent)
          notify('已複製程式碼')
        } catch { notify('無法使用剪貼簿，請手動複製') }
      }
      code.parentElement.before(copy)
    }
  }

  function search() {
    if (!home) {
      dialog.showModal()
      render()
      loadIndex()
    }
    input.focus()
    input.select()
  }
  $('.search-open').onclick = search
  input.oninput = refresh
  input.onkeydown = event => {
    if (event.key === 'Enter' && !event.isComposing) {
      event.preventDefault()
      output.querySelector('a')?.click()
    }
  }
  document.addEventListener('keydown', event => {
    if (event.key !== '/' || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
      event.target.matches('input, select, textarea, [contenteditable]') ||
      document.documentElement.matches('.site-nav-open,.page-toc-mobile-open')) return
    event.preventDefault()
    search()
  })
  window.addEventListener('pageshow', event => {
    if (!event.persisted) return
    if (dialog.open) dialog.close()
    // 快取還原的文章頁也必須同步收藏，避免覆蓋離開期間的變更。
    stars.clear()
    read('docs-stars').forEach(path => stars.add(path))
    refreshArticleBookmark()
    if (home) {
      recent.splice(0, recent.length, ...read('docs-recent'))
      $('#star-count').textContent = stars.size
      $('#recent-count').textContent = recent.length
      render()
    }
  })
})()
