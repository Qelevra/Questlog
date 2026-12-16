(function () {
  'use strict';

  var STORAGE_KEY = 'questlog_mobile_data_v1';

  var CATEGORY_META = {
    Main: { order: 0, label: 'Hauptquest', group: 'Hauptquests', colorClass: 'cat-main', bgClass: 'bg-cat-main' },
    Side: { order: 1, label: 'Nebenquest', group: 'Nebenquests', colorClass: 'cat-side', bgClass: 'bg-cat-side' },
    Daily: { order: 2, label: 'Tägliche Quest', group: 'Tägliche Quests', colorClass: 'cat-daily', bgClass: 'bg-cat-daily' },
    Weekly: { order: 3, label: 'Wöchentliche Quest', group: 'Wöchentliche Quests', colorClass: 'cat-weekly', bgClass: 'bg-cat-weekly' }
  };

  var state = {
    data: null,
    activeView: 'home', // 'home' | 'list' | 'detail'
    previousView: 'home',
    selectedQuestId: null,
    statusFilter: 'active', // 'active' | 'archive'
    categoryFilter: 'all',
    searchQuery: '',
    showAllWeeklyDays: false,
    undoSnapshot: null,
    undoQuestId: null,
    toastTimer: null
  };

  function uid() {
    if (window.crypto && window.crypto.randomUUID) {
      return window.crypto.randomUUID().replace(/-/g, '');
    }
    return 'q' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  function formatTimestamp(date) {
    var d = date || new Date();
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) + ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function getTodayDateString() {
    var d = new Date();
    var pad = function (n) { return n < 10 ? '0' + n : String(n); };
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function parseDatePart(ts) {
    if (!ts || typeof ts !== 'string') return null;
    var match = ts.trim().match(/^(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : null;
  }

  function normalizeCategory(raw) {
    if (raw === 0 || raw === 'Main') return 'Main';
    if (raw === 1 || raw === 'Side' || raw === 'Lore') return 'Side';
    if (raw === 2 || raw === 'Daily') return 'Daily';
    if (raw === 3 || raw === 'Weekly') return 'Weekly';
    return 'Side';
  }

  function normalizeQuest(raw) {
    var cat = raw.Category;
    if (cat === 3 && Array.isArray(raw.WeeklyDays)) {
      cat = 'Weekly';
    } else {
      cat = normalizeCategory(cat);
    }

    var objectives = Array.isArray(raw.Objectives) ? raw.Objectives.map(function (o) {
      return {
        Id: o && o.Id ? String(o.Id) : uid(),
        Text: o && o.Text ? String(o.Text) : '',
        IsCompleted: Boolean(o && o.IsCompleted)
      };
    }) : [];

    var weeklyDays = Array.isArray(raw.WeeklyDays) ? raw.WeeklyDays.map(Number).filter(function (n) {
      return !isNaN(n) && n >= 0 && n <= 6;
    }) : [new Date().getDay()];

    return {
      Id: raw.Id ? String(raw.Id) : uid(),
      Title: raw.Title ? String(raw.Title) : 'Neue Quest',
      Category: cat,
      IsCompleted: Boolean(raw.IsCompleted),
      IsPinned: Boolean(raw.IsPinned),
      QuestGiver: raw.QuestGiver ? String(raw.QuestGiver) : 'Eigener Auftrag',
      Notes: raw.Notes ? String(raw.Notes) : '',
      CreatedAt: raw.CreatedAt ? String(raw.CreatedAt) : formatTimestamp(new Date()),
      CompletedAt: raw.CompletedAt ? String(raw.CompletedAt) : '',
      Objectives: objectives,
      WeeklyDays: weeklyDays
    };
  }

  function createStarterData() {
    var todayDow = new Date().getDay();
    return {
      Hero: { HeroName: 'Chronist', CompletedQuestsCount: 0 },
      Quests: [
        {
          Id: uid(),
          Title: 'Das mobile Questlog einrichten',
          Category: 'Main',
          IsCompleted: false,
          IsPinned: true,
          QuestGiver: 'Gildenmeister',
          Notes: 'Willkommen in deinem mobilen Questlog!\n\n- Unten wechselst du zwischen Home (Tagesübersicht) und der Questliste.\n- Alle Daten bleiben lokal auf deinem iPhone gespeichert.\n- Über das Buch-&-Feder-Menü oben rechts kannst du Backups als JSON exportieren oder importieren.',
          CreatedAt: formatTimestamp(new Date()),
          CompletedAt: '',
          Objectives: [
            { Id: uid(), Text: 'In Safari über Teilen → Zum Home-Bildschirm speichern', IsCompleted: false },
            { Id: uid(), Text: 'Erste eigene Quest erstellen (! Neue Quest)', IsCompleted: false }
          ],
          WeeklyDays: [todayDow]
        },
        {
          Id: uid(),
          Title: 'Tägliche Fokus-Runde',
          Category: 'Daily',
          IsCompleted: false,
          IsPinned: false,
          QuestGiver: 'Routine',
          Notes: '25 Minuten ungestört an der wichtigsten Aufgabe arbeiten. Nach dem Abschließen erscheint diese Quest morgen automatisch wieder.',
          CreatedAt: formatTimestamp(new Date()),
          CompletedAt: '',
          Objectives: [
            { Id: uid(), Text: 'Ablenkungen stumm schalten & loslegen', IsCompleted: false }
          ],
          WeeklyDays: [todayDow]
        },
        {
          Id: uid(),
          Title: 'Wochenrückblick & Planung',
          Category: 'Weekly',
          IsCompleted: false,
          IsPinned: false,
          QuestGiver: 'Planung',
          Notes: 'Wöchentliche Quest – du kannst unten genau die Wochentage festlegen, an denen sie erscheinen soll.',
          CreatedAt: formatTimestamp(new Date()),
          CompletedAt: '',
          Objectives: [
            { Id: uid(), Text: 'Wichtige Aufgaben für die nächsten Tage prüfen', IsCompleted: false }
          ],
          WeeklyDays: [todayDow]
        }
      ]
    };
  }

  function loadData() {
    try {
      var raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.Quests)) {
          return {
            Hero: parsed.Hero || { HeroName: 'Chronist', CompletedQuestsCount: 0 },
            Quests: parsed.Quests.map(normalizeQuest)
          };
        }
      }
    } catch (e) {
      // Fall back to starter data
    }
    var starter = createStarterData();
    saveData(starter);
    return starter;
  }

  function saveData(dataObj) {
    var target = dataObj || state.data;
    if (!target) return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
    } catch (e) {
      showToast('Speicher voll – bitte JSON-Backup exportieren.');
    }
  }

  function isQuestScheduledToday(q) {
    if (q.Category !== 'Weekly') return true;
    if (!q.WeeklyDays || q.WeeklyDays.length === 0) return false;
    return q.WeeklyDays.indexOf(new Date().getDay()) !== -1;
  }

  function resetExpiredRecurringQuests() {
    if (!state.data || !state.data.Quests) return 0;
    var todayStr = getTodayDateString();
    var resetCount = 0;

    state.data.Quests.forEach(function (q) {
      if (!q.IsCompleted) return;
      var shouldCheck = q.Category === 'Daily' || (q.Category === 'Weekly' && isQuestScheduledToday(q));
      if (!shouldCheck) return;

      var completedDate = parseDatePart(q.CompletedAt);
      if (completedDate && completedDate < todayStr) {
        q.IsCompleted = false;
        q.CompletedAt = '';
        q.Objectives.forEach(function (o) { o.IsCompleted = false; });
        resetCount++;
      }
    });

    if (resetCount > 0) {
      saveData();
      showToast(resetCount + ' wiederkehrende Quest(s) für heute wieder aktiv!');
    }
    return resetCount;
  }

  function getGiverDisplay(q) {
    var g = (q.QuestGiver || '').trim();
    return g || 'Allgemein';
  }

  function getObjectiveSummary(q) {
    if (!q.Objectives || q.Objectives.length === 0) return 'Keine Teilziele';
    var done = q.Objectives.filter(function (o) { return o.IsCompleted; }).length;
    return done + '/' + q.Objectives.length + ' Ziele';
  }

  function getQuestById(id) {
    if (!state.data || !id) return null;
    for (var i = 0; i < state.data.Quests.length; i++) {
      if (state.data.Quests[i].Id === id) return state.data.Quests[i];
    }
    return null;
  }

  function phraseFantasy(rawText, quest) {
    var input = (rawText || '').trim();
    if (!input) return '';

    var lines = input.replace(/\r\n/g, '\n').split('\n').map(function (l) { return l.trim(); }).filter(function (l) {
      if (!l) return false;
      if (l.indexOf('Hört, Streiter!') === 0 ||
          l.indexOf('Ein bedeutsamer Ruf') === 0 ||
          l.indexOf('Wie jeden Morgen ruft') === 0 ||
          l.indexOf('Die wiederkehrende Wochenpflicht') === 0 ||
          l.indexOf('Vollbringt diese Tat') === 0) {
        return false;
      }
      return true;
    }).map(function (l) {
      return l.replace(/^•\s*Schreitet zur Tat:\s*/i, '').replace(/^[-•*]\s*/, '').trim();
    }).filter(Boolean);

    if (lines.length === 0) return input;

    var giver = getGiverDisplay(quest);
    var title = (quest.Title || 'Dieser Auftrag').trim();
    var header = '';
    if (quest.Category === 'Main') {
      header = 'Ein bedeutsamer Ruf erschallt von ' + giver + ' – die Quest „' + title + '“ verlangt Euren vollen Mut:';
    } else if (quest.Category === 'Daily') {
      header = 'Wie jeden Morgen ruft ' + giver + ' zur gewohnten Pflicht („' + title + '“):';
    } else if (quest.Category === 'Weekly') {
      header = 'Die wiederkehrende Wochenpflicht von ' + giver + ' („' + title + '“) steht heute wieder an:';
    } else {
      header = 'Hört, Streiter! ' + giver + ' bittet Euch bei „' + title + '“ um Beistand:';
    }

    var vocab = [
      ['Computer', 'Runenstein'],
      ['PC', 'Runenwerk'],
      ['E-Mail', 'Brieftaube'],
      ['Mail', 'Schriftrolle'],
      ['Meeting', 'Ratsversammlung'],
      ['Termin', 'Audienz'],
      ['Projekt', 'Feldzug'],
      ['Bug', 'Fluch'],
      ['Fehler', 'Makel'],
      ['lernen', 'studieren'],
      ['kaufen', 'besorgen'],
      ['aufräumen', 'die Halle herrichten']
    ];

    var body = lines.map(function (line) {
      var out = line;
      vocab.forEach(function (pair) {
        var re = new RegExp('\\b' + pair[0] + '\\b', 'gi');
        out = out.replace(re, pair[1]);
      });
      if (!/[.!?:]$/.test(out)) out += '.';
      return '• Schreitet zur Tat: ' + out;
    }).join('\n');

    return header + '\n\n' + body + '\n\nVollbringt diese Tat, auf dass Ordnung und Ruhm im Reiche gewahrt bleiben.';
  }

  // DOM helpers
  var el = function (id) { return document.getElementById(id); };

  function showToast(msg) {
    var banner = el('toastBanner');
    banner.textContent = msg;
    banner.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () {
      banner.classList.add('hidden');
    }, 3000);
  }

  function switchView(viewName, questId) {
    if (viewName === 'detail') {
      if (state.activeView !== 'detail') {
        state.previousView = state.activeView;
      }
      state.selectedQuestId = questId;
    }
    state.activeView = viewName;

    el('homeView').classList.toggle('hidden', viewName !== 'home');
    el('listView').classList.toggle('hidden', viewName !== 'list');
    el('detailView').classList.toggle('hidden', viewName !== 'detail');

    el('navHomeBtn').classList.toggle('active', viewName === 'home');
    el('navListBtn').classList.toggle('active', viewName === 'list' || (viewName === 'detail' && state.previousView === 'list'));

    renderAll();
    document.querySelector('.main-stage').scrollTop = 0;
  }

  function renderDailyNavBadge() {
    var openDaily = state.data.Quests.filter(function (q) {
      return !q.IsCompleted && q.Category === 'Daily';
    }).length;
    var pill = el('navDailyPill');
    if (openDaily > 0) {
      pill.textContent = String(openDaily);
      pill.classList.remove('hidden');
    } else {
      pill.classList.add('hidden');
    }
  }

  function renderHome() {
    var dateStr = new Date().toLocaleDateString('de-DE', {
      weekday: 'long', day: '2-digit', month: 'long', year: 'numeric'
    });
    el('homeDateText').textContent = dateStr;

    var openToday = state.data.Quests.filter(function (q) {
      if (q.IsCompleted) return false;
      if (q.Category === 'Weekly' && !isQuestScheduledToday(q)) return false;
      return true;
    });

    openToday.sort(function (a, b) {
      if (a.IsPinned !== b.IsPinned) return b.IsPinned - a.IsPinned;
      var catCmp = CATEGORY_META[a.Category].order - CATEGORY_META[b.Category].order;
      if (catCmp !== 0) return catCmp;
      var gCmp = getGiverDisplay(a).localeCompare(getGiverDisplay(b), 'de');
      if (gCmp !== 0) return gCmp;
      return a.Title.localeCompare(b.Title, 'de');
    });

    el('homeOpenCount').textContent = openToday.length + ' offen';
    el('homeEmptyMsg').classList.toggle('hidden', openToday.length > 0);

    var container = el('homeQuestList');
    container.innerHTML = '';

    openToday.forEach(function (q) {
      var meta = CATEGORY_META[q.Category] || CATEGORY_META.Side;
      var row = document.createElement('div');
      row.className = 'home-quest-row';

      var badge = document.createElement('span');
      badge.className = 'cat-circle ' + meta.colorClass;
      badge.textContent = '!';

      var info = document.createElement('div');
      info.className = 'home-quest-info';
      info.addEventListener('click', function () { switchView('detail', q.Id); });

      var title = document.createElement('div');
      title.className = 'home-quest-title';
      title.textContent = (q.IsPinned ? '★ ' : '') + q.Title;

      var sub = document.createElement('div');
      sub.className = 'home-quest-sub';
      sub.textContent = getGiverDisplay(q) + '  •  ' + getObjectiveSummary(q);

      info.appendChild(title);
      info.appendChild(sub);

      var actions = document.createElement('div');
      actions.className = 'home-row-actions';

      var openBtn = document.createElement('button');
      openBtn.type = 'button';
      openBtn.className = 'rpg-action-btn small-btn';
      openBtn.title = 'Quest öffnen';
      openBtn.innerHTML = '<svg viewBox="0 0 20 18" class="book-open-svg" aria-hidden="true"><path d="M 10,4 C 7,2 3,2 1,3 L 1,15 C 3,14 7,14 10,16 C 13,14 17,14 19,15 L 19,3 C 17,2 13,2 10,4 Z M 10,4 L 10,16" stroke="#F2DFB6" stroke-width="1.7" stroke-linejoin="round" fill="none"/></svg>';
      openBtn.addEventListener('click', function () { switchView('detail', q.Id); });

      var completeBtn = document.createElement('button');
      completeBtn.type = 'button';
      completeBtn.className = 'rpg-action-btn small-btn';
      var qBadge = document.createElement('span');
      qBadge.className = 'q-badge ' + meta.colorClass;
      qBadge.textContent = '?';
      var cLabel = document.createElement('span');
      cLabel.textContent = 'Abschließen';
      completeBtn.appendChild(qBadge);
      completeBtn.appendChild(cLabel);
      completeBtn.addEventListener('click', function () {
        toggleQuestComplete(q);
      });

      actions.appendChild(openBtn);
      actions.appendChild(completeBtn);

      row.appendChild(badge);
      row.appendChild(info);
      row.appendChild(actions);
      container.appendChild(row);
    });
  }

  function renderList() {
    var showArchive = state.statusFilter === 'archive';
    var showWeeklyToggle = state.categoryFilter === 'Weekly' && !showArchive;
    el('showAllWeeklyWrap').classList.toggle('hidden', !showWeeklyToggle);

    var qText = state.searchQuery.trim().toLowerCase();
    var filtered = state.data.Quests.filter(function (q) {
      if (q.IsCompleted !== showArchive) return false;
      if (state.categoryFilter !== 'all' && q.Category !== state.categoryFilter) return false;
      if (!showArchive && q.Category === 'Weekly' && !(showWeeklyToggle && state.showAllWeeklyDays)) {
        if (!isQuestScheduledToday(q)) return false;
      }
      if (qText) {
        var hay = (q.Title + '\n' + q.Notes + '\n' + q.QuestGiver).toLowerCase();
        if (hay.indexOf(qText) === -1) return false;
      }
      return true;
    });

    filtered.sort(function (a, b) {
      var catCmp = CATEGORY_META[a.Category].order - CATEGORY_META[b.Category].order;
      if (catCmp !== 0) return catCmp;
      var gCmp = getGiverDisplay(a).localeCompare(getGiverDisplay(b), 'de');
      if (gCmp !== 0) return gCmp;
      if (a.IsPinned !== b.IsPinned) return b.IsPinned - a.IsPinned;
      return (b.CreatedAt || '').localeCompare(a.CreatedAt || '');
    });

    el('questCountBadge').textContent = 'Quests: ' + filtered.length;

    var container = el('groupedQuestList');
    container.innerHTML = '';

    if (filtered.length === 0) {
      var empty = document.createElement('p');
      empty.className = 'empty-msg';
      empty.style.color = '#B3A186';
      empty.textContent = 'Keine passenden Quests gefunden.';
      container.appendChild(empty);
      return;
    }

    var lastCat = null;
    var lastGiver = null;

    filtered.forEach(function (q) {
      var meta = CATEGORY_META[q.Category] || CATEGORY_META.Side;
      var giver = getGiverDisplay(q);

      if (meta.group !== lastCat) {
        lastCat = meta.group;
        lastGiver = null;
        var catHeader = document.createElement('div');
        catHeader.className = 'cat-group-header';
        catHeader.textContent = meta.group;
        container.appendChild(catHeader);
      }

      if (giver !== lastGiver) {
        lastGiver = giver;
        var giverHeader = document.createElement('div');
        giverHeader.className = 'giver-group-header';
        giverHeader.innerHTML = '<span class="minus-circle">−</span>';
        var gText = document.createElement('span');
        gText.textContent = giver;
        giverHeader.appendChild(gText);
        container.appendChild(giverHeader);
      }

      var card = document.createElement('div');
      card.className = 'quest-card' + (q.IsCompleted ? ' completed' : '');
      card.addEventListener('click', function () { switchView('detail', q.Id); });

      var stripe = document.createElement('div');
      stripe.className = 'quest-card-stripe ' + meta.bgClass;

      var body = document.createElement('div');
      body.className = 'quest-card-body';

      var title = document.createElement('div');
      title.className = 'quest-card-title';
      title.textContent = (q.IsPinned ? '★ ' : '') + q.Title;

      var sub = document.createElement('div');
      sub.className = 'quest-card-sub';
      sub.textContent = getObjectiveSummary(q);

      body.appendChild(title);
      body.appendChild(sub);

      var badge = document.createElement('span');
      badge.className = 'cat-circle quest-card-badge ' + meta.colorClass;
      badge.textContent = '!';

      card.appendChild(stripe);
      card.appendChild(body);
      card.appendChild(badge);
      container.appendChild(card);
    });
  }

  function renderDetail() {
    var q = getQuestById(state.selectedQuestId);
    if (!q) {
      switchView('home');
      return;
    }

    var meta = CATEGORY_META[q.Category] || CATEGORY_META.Side;
    el('detailTitleInput').value = q.Title;
    el('detailCategorySelect').value = q.Category;
    el('detailGiverInput').value = q.QuestGiver;
    el('detailNotesInput').value = q.Notes;
    el('pinQuestBtn').textContent = q.IsPinned ? '★ Verfolgt' : '☆ Verfolgen';
    el('detailObjectiveSummary').textContent = getObjectiveSummary(q);

    // Weekly days panel
    var weeklyPanel = el('weeklySchedulePanel');
    if (q.Category === 'Weekly') {
      weeklyPanel.classList.remove('hidden');
      var dayBtns = el('weekdayButtons').querySelectorAll('.weekday-btn');
      dayBtns.forEach(function (btn) {
        var dayNum = Number(btn.getAttribute('data-day'));
        btn.classList.toggle('active', q.WeeklyDays.indexOf(dayNum) !== -1);
      });
    } else {
      weeklyPanel.classList.add('hidden');
    }

    // Objectives
    var objContainer = el('objectivesList');
    objContainer.innerHTML = '';
    q.Objectives.forEach(function (obj) {
      var row = document.createElement('div');
      row.className = 'objective-row' + (obj.IsCompleted ? ' done' : '');

      var cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = obj.IsCompleted;
      cb.addEventListener('change', function () {
        obj.IsCompleted = cb.checked;
        saveData();
        renderDetail();
      });

      var txt = document.createElement('input');
      txt.type = 'text';
      txt.className = 'objective-text-input';
      txt.value = obj.Text;
      txt.addEventListener('input', function () {
        obj.Text = txt.value;
        saveData();
      });

      var rm = document.createElement('button');
      rm.type = 'button';
      rm.className = 'remove-obj-btn';
      rm.textContent = '✕';
      rm.addEventListener('click', function () {
        q.Objectives = q.Objectives.filter(function (o) { return o.Id !== obj.Id; });
        saveData();
        renderDetail();
      });

      row.appendChild(cb);
      row.appendChild(txt);
      row.appendChild(rm);
      objContainer.appendChild(row);
    });

    // Undo button visibility
    el('undoPhraseBtn').classList.toggle('hidden', !(state.undoQuestId && state.undoQuestId === q.Id));

    // Footer timestamps & complete button
    if (q.IsCompleted && q.CompletedAt) {
      el('detailTimestampText').textContent = 'Erstellt: ' + q.CreatedAt + ' • Abgeschlossen: ' + q.CompletedAt;
    } else {
      el('detailTimestampText').textContent = 'Angenommen: ' + q.CreatedAt;
    }

    var badge = el('completeQuestBadge');
    badge.className = 'q-badge ' + meta.colorClass;
    if (q.IsCompleted) {
      badge.classList.add('hidden');
      el('completeQuestBtnLabel').textContent = 'Wieder aufnehmen';
    } else {
      badge.classList.remove('hidden');
      el('completeQuestBtnLabel').textContent = 'Quest abschließen';
    }
  }

  function renderAll() {
    renderDailyNavBadge();
    if (state.activeView === 'home') renderHome();
    else if (state.activeView === 'list') renderList();
    else if (state.activeView === 'detail') renderDetail();
  }

  function toggleQuestComplete(q) {
    if (!q) return;
    if (!q.IsCompleted) {
      q.IsCompleted = true;
      q.CompletedAt = formatTimestamp(new Date());
      if (q.Category === 'Daily') showToast('Tägliche Quest abgeschlossen! Sie erscheint morgen wieder.');
      else if (q.Category === 'Weekly') showToast('Wöchentliche Quest abgeschlossen! Erscheint am nächsten gewählten Tag wieder.');
      else showToast('Quest abgeschlossen!');
    } else {
      q.IsCompleted = false;
      q.CompletedAt = '';
      showToast('Quest wieder aufgenommen.');
    }
    saveData();
    if (state.activeView === 'detail' && q.IsCompleted) {
      switchView(state.previousView || 'home');
    } else {
      renderAll();
    }
  }

  function createNewQuest() {
    var cat = 'Side';
    if (state.activeView === 'list' && state.categoryFilter !== 'all') {
      cat = state.categoryFilter;
    }
    var newQuest = {
      Id: uid(),
      Title: cat === 'Daily' ? 'Neue tägliche Quest' : (cat === 'Weekly' ? 'Neue wöchentliche Quest' : 'Neue Quest'),
      Category: cat,
      IsCompleted: false,
      IsPinned: false,
      QuestGiver: 'Eigener Auftrag',
      Notes: '',
      CreatedAt: formatTimestamp(new Date()),
      CompletedAt: '',
      Objectives: [],
      WeeklyDays: [new Date().getDay()]
    };
    state.data.Quests.unshift(newQuest);
    saveData();
    switchView('detail', newQuest.Id);
    el('detailTitleInput').focus();
    el('detailTitleInput').select();
  }

  function exportJsonBackup() {
    var payload = {
      Hero: state.data.Hero || { HeroName: 'Chronist', CompletedQuestsCount: 0 },
      Quests: state.data.Quests
    };
    var json = JSON.stringify(payload, null, 2);
    var blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = 'questlog-' + getTodayDateString() + '.json';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () { URL.revokeObjectURL(url); }, 1000);
    showToast('JSON-Backup exportiert.');
  }

  function copyJsonToClipboard() {
    var payload = {
      Hero: state.data.Hero || { HeroName: 'Chronist', CompletedQuestsCount: 0 },
      Quests: state.data.Quests
    };
    var json = JSON.stringify(payload, null, 2);
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(json).then(function () {
        showToast('JSON in Zwischenablage kopiert!');
      }).catch(function () {
        showToast('Kopieren nicht erlaubt – bitte Download nutzen.');
      });
    } else {
      showToast('Bitte JSON-Backup herunterladen nutzen.');
    }
  }

  function handleImportFile(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function (ev) {
      try {
        var parsed = JSON.parse(String(ev.target.result));
        var quests = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.Quests) ? parsed.Quests : null);
        if (!quests) {
          showToast('Ungültiges JSON-Format.');
          return;
        }
        state.data = {
          Hero: (parsed && parsed.Hero) ? parsed.Hero : (state.data.Hero || { HeroName: 'Chronist', CompletedQuestsCount: 0 }),
          Quests: quests.map(normalizeQuest)
        };
        resetExpiredRecurringQuests();
        saveData();
        el('optionsModal').classList.add('hidden');
        switchView('home');
        showToast(state.data.Quests.length + ' Quest(s) importiert!');
      } catch (err) {
        showToast('JSON-Datei konnte nicht gelesen werden.');
      }
    };
    reader.readAsText(file, 'UTF-8');
  }

  function bindEvents() {
    el('headerBrandBtn').addEventListener('click', function () { switchView('home'); });
    el('navHomeBtn').addEventListener('click', function () { switchView('home'); });
    el('navListBtn').addEventListener('click', function () { switchView('list'); });
    el('newQuestBtn').addEventListener('click', createNewQuest);
    el('backBtn').addEventListener('click', function () { switchView(state.previousView || 'home'); });

    el('searchInput').addEventListener('input', function (e) {
      state.searchQuery = e.target.value;
      renderList();
    });

    el('statusActiveBtn').addEventListener('click', function () {
      state.statusFilter = 'active';
      el('statusActiveBtn').classList.add('active');
      el('statusArchiveBtn').classList.remove('active');
      renderList();
    });

    el('statusArchiveBtn').addEventListener('click', function () {
      state.statusFilter = 'archive';
      el('statusArchiveBtn').classList.add('active');
      el('statusActiveBtn').classList.remove('active');
      renderList();
    });

    document.querySelectorAll('.cat-pill').forEach(function (btn) {
      btn.addEventListener('click', function () {
        document.querySelectorAll('.cat-pill').forEach(function (b) { b.classList.remove('active'); });
        btn.classList.add('active');
        state.categoryFilter = btn.getAttribute('data-cat');
        renderList();
      });
    });

    el('showAllWeeklyCheck').addEventListener('change', function (e) {
      state.showAllWeeklyDays = e.target.checked;
      renderList();
    });

    // Detail inputs
    el('detailTitleInput').addEventListener('input', function (e) {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      q.Title = e.target.value;
      saveData();
    });

    el('detailCategorySelect').addEventListener('change', function (e) {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      q.Category = e.target.value;
      if (q.Category === 'Weekly' && (!q.WeeklyDays || q.WeeklyDays.length === 0)) {
        q.WeeklyDays = [new Date().getDay()];
      }
      saveData();
      renderDetail();
      renderDailyNavBadge();
    });

    el('detailGiverInput').addEventListener('input', function (e) {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      q.QuestGiver = e.target.value;
      saveData();
    });

    el('weekdayButtons').querySelectorAll('.weekday-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var q = getQuestById(state.selectedQuestId);
        if (!q) return;
        var day = Number(btn.getAttribute('data-day'));
        var idx = q.WeeklyDays.indexOf(day);
        if (idx === -1) q.WeeklyDays.push(day);
        else q.WeeklyDays.splice(idx, 1);
        saveData();
        renderDetail();
      });
    });

    el('pinQuestBtn').addEventListener('click', function () {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      q.IsPinned = !q.IsPinned;
      saveData();
      renderDetail();
    });

    function addObjective() {
      var q = getQuestById(state.selectedQuestId);
      var inp = el('newObjectiveInput');
      var txt = (inp.value || '').trim();
      if (!q || !txt) return;
      q.Objectives.push({ Id: uid(), Text: txt, IsCompleted: false });
      inp.value = '';
      saveData();
      renderDetail();
    }

    el('addObjectiveBtn').addEventListener('click', addObjective);
    el('newObjectiveInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') {
        e.preventDefault();
        addObjective();
      }
    });

    el('detailNotesInput').addEventListener('input', function (e) {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      q.Notes = e.target.value;
      saveData();
    });

    el('phraseBtn').addEventListener('click', function () {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      if (!q.Notes || !q.Notes.trim()) {
        showToast('Bitte gib zuerst eine kurze Beschreibung ein.');
        el('detailNotesInput').focus();
        return;
      }
      state.undoSnapshot = q.Notes;
      state.undoQuestId = q.Id;
      q.Notes = phraseFantasy(q.Notes, q);
      saveData();
      renderDetail();
      showToast('Beschreibung im Fantasy-Stil formuliert.');
    });

    el('undoPhraseBtn').addEventListener('click', function () {
      var q = getQuestById(state.selectedQuestId);
      if (!q || state.undoQuestId !== q.Id) return;
      q.Notes = state.undoSnapshot || '';
      state.undoSnapshot = null;
      state.undoQuestId = null;
      saveData();
      renderDetail();
      showToast('Ursprüngliche Beschreibung wiederhergestellt.');
    });

    el('completeQuestBtn').addEventListener('click', function () {
      toggleQuestComplete(getQuestById(state.selectedQuestId));
    });

    el('deleteQuestBtn').addEventListener('click', function () {
      var q = getQuestById(state.selectedQuestId);
      if (!q) return;
      if (window.confirm('Möchtest du die Quest „' + q.Title + '“ wirklich aufgeben?')) {
        state.data.Quests = state.data.Quests.filter(function (item) { return item.Id !== q.Id; });
        saveData();
        switchView(state.previousView || 'home');
        showToast('Quest aus dem Log entfernt.');
      }
    });

    // Options Modal
    el('optionsBtn').addEventListener('click', function () {
      el('optionsModal').classList.remove('hidden');
    });
    el('closeOptionsBtn').addEventListener('click', function () {
      el('optionsModal').classList.add('hidden');
    });
    el('optionsModal').addEventListener('click', function (e) {
      if (e.target === el('optionsModal')) el('optionsModal').classList.add('hidden');
    });
    el('exportJsonBtn').addEventListener('click', exportJsonBackup);
    el('copyJsonBtn').addEventListener('click', copyJsonToClipboard);
    el('importJsonBtn').addEventListener('click', function () {
      el('importFileInput').value = '';
      el('importFileInput').click();
    });
    el('importFileInput').addEventListener('change', function (e) {
      if (e.target.files && e.target.files[0]) handleImportFile(e.target.files[0]);
    });
    el('resetDemoBtn').addEventListener('click', function () {
      if (window.confirm('Alle aktuellen Quests durch die Beispiel-Quests ersetzen?')) {
        state.data = createStarterData();
        saveData();
        el('optionsModal').classList.add('hidden');
        switchView('home');
        showToast('Beispiel-Quests wiederhergestellt.');
      }
    });

    // Check daily/weekly rollover when returning to the iPhone app
    document.addEventListener('visibilitychange', function () {
      if (!document.hidden) {
        if (resetExpiredRecurringQuests() > 0) renderAll();
      }
    });
    setInterval(function () {
      if (resetExpiredRecurringQuests() > 0) renderAll();
    }, 60000);
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && (window.location.protocol === 'https:' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  }

  state.data = loadData();
  resetExpiredRecurringQuests();
  bindEvents();
  renderAll();
  registerServiceWorker();
})();
