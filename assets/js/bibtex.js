// Minimal BibTeX parser and renderer
(function () {
  var container = document.getElementById('pub-content');
  var tabsEl = document.getElementById('pub-tabs');
  if (!container || !tabsEl) return;

  function parseBib(text) {
    var entries = [];
    var re = /@(\w+)\s*\{([^,]*),([^@]*)/g;
    var m;
    while ((m = re.exec(text)) !== null) {
      var entry = { type: m[1].toLowerCase(), key: m[2].trim(), fields: {} };
      var body = m[3];
      var fre = /(\w+)\s*=\s*[\{"]([^}"]*?)[\}"]/g;
      var fm;
      while ((fm = fre.exec(body)) !== null) {
        entry.fields[fm[1].toLowerCase()] = fm[2].trim().replace(/\\&/g, '&');
      }
      entries.push(entry);
    }
    return entries;
  }

  function getYear(e) { return parseInt(e.fields.year) || 0; }

  function escapeHTML(text) {
    return text.replace(/&/g, '&amp;').replace(/</g, '&lt;')
      .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function formatAuthors(raw) {
    if (!raw) return '';
    return raw.split(' and ').map(function (a) {
      var parts = a.trim().split(',');
      var name = parts.length === 2 ? parts[1].trim() + ' ' + parts[0].trim() : a.trim();
      return name === 'Ang Li' || name === 'A Li' ? '<strong>' + name + '</strong>' : escapeHTML(name);
    }).join(', ');
  }

  function venue(e) {
    return e.fields.journal || e.fields.booktitle || e.fields.school || '';
  }

  function renderLinks(e) {
    var labels = { pdf: 'PDF', html: 'Paper', code: 'Code', arxiv: 'arXiv' };
    return Object.keys(labels).map(function (field) {
      var url = e.fields[field];
      if (!url) return '';
      if (field === 'pdf' && !url.includes(':')) url = '/bib/' + url;
      if (!/^(https?:\/\/|\/bib\/)/.test(url)) return '';
      return '<a href="' + escapeHTML(url) + '" target="_blank" rel="noopener">[' + labels[field] + ']</a>';
    }).join(' ');
  }

  function abbrBadge(e) {
    if (!e.fields.abbr) return '';
    return '<span class="pub-abbr">' + escapeHTML(e.fields.abbr) + '</span>';
  }

  function awardBadge(e) {
    if (!e.fields.award) return '';
    return '<div class="pub-award">' + escapeHTML(e.fields.award) + '</div>';
  }

  function renderEntry(e, withImage) {
    var authors = formatAuthors(e.fields.author);
    var title = escapeHTML(e.fields.title || '');
    var v = escapeHTML(venue(e));
    var year = escapeHTML(e.fields.year || '');
    var links = renderLinks(e);

    if (withImage) {
      var imgSrc = e.fields.preview ? '/img/pubs/' + e.fields.preview : '';
      var imgTag = imgSrc
        ? '<img class="pub-thumb" src="' + escapeHTML(imgSrc) + '" alt="">'
        : '<div class="pub-thumb"></div>';
      return '<div class="pub-entry-selected">' + imgTag +
        '<div class="pub-info">' +
        '<div class="pub-title">' + abbrBadge(e) + title + '</div>' +
        '<div class="pub-authors">' + authors + '</div>' +
        '<div class="pub-venue">' + v + (year ? ', ' + year : '') + '</div>' +
        awardBadge(e) +
        (links ? '<div class="pub-links">' + links + '</div>' : '') +
        '</div></div>';
    }

    return '<div class="pub-entry">' +
      '<div class="pub-title">' + abbrBadge(e) + title + '</div>' +
      '<div class="pub-authors">' + authors + '</div>' +
      '<div class="pub-venue">' + v + (year ? ', ' + year : '') + '</div>' +
      awardBadge(e) +
      (links ? '<div class="pub-links">' + links + '</div>' : '') +
      '</div>';
  }

  fetch('/bib/papers.bib', { cache: 'no-cache' })
    .then(function (r) {
      if (!r.ok) throw Error('Could not load the bibliography');
      return r.text();
    })
    .then(function (text) {
      var entries = parseBib(text);
      if (!entries.length) throw Error('No entries in bibliography');
      var sorted = entries.slice().sort(function (a, b) {
        var byYear = getYear(b) - getYear(a);
        if (byYear) return byYear;
        var preA = /preprint/i.test(venue(a)), preB = /preprint/i.test(venue(b));
        if (preA !== preB) return preA ? 1 : -1;
        if (preA) return (b.fields.arxiv || '').localeCompare(a.fields.arxiv || '');
        return (a.fields.abbr || venue(a)).localeCompare(b.fields.abbr || venue(b));
      });
      tabsEl.querySelector('[data-tab="all"]').textContent = 'All (' + sorted.length + ')';

      // Collect years >= 2020, descending
      var yearsSet = {};
      sorted.forEach(function (e) { var y = getYear(e); if (y >= 2020) yearsSet[y] = (yearsSet[y] || 0) + 1; });
      var years = Object.keys(yearsSet).map(Number).sort(function (a, b) { return b - a; });

      // Append year tabs after "Selected" and "All"
      years.forEach(function (y) {
        var btn = document.createElement('button');
        btn.className = 'pub-tab';
        btn.dataset.tab = String(y);
        btn.textContent = y + ' (' + yearsSet[y] + ')';
        btn.setAttribute('aria-pressed', 'false');
        tabsEl.appendChild(btn);
      });

      function show(tab) {
        if (tab === 'selected') {
          var sel = sorted.filter(function (e) { return e.fields.selected === 'true'; });
          container.innerHTML = sel.length
            ? sel.map(function (e) { return renderEntry(e, true); }).join('')
            : '<p>No selected publications.</p>';
        } else if (tab === 'all') {
          container.innerHTML = sorted.map(function (e) { return renderEntry(e, false); }).join('');
        } else {
          var y = parseInt(tab);
          var filtered = sorted.filter(function (e) { return getYear(e) === y; });
          container.innerHTML = filtered.length
            ? filtered.map(function (e) { return renderEntry(e, false); }).join('')
            : '<p>No publications for ' + y + '.</p>';
        }
      }

      show('selected');

      tabsEl.addEventListener('click', function (ev) {
        var btn = ev.target.closest('.pub-tab');
        if (!btn) return;
        tabsEl.querySelectorAll('.pub-tab').forEach(function (t) {
          t.classList.toggle('active', t === btn);
          t.setAttribute('aria-pressed', String(t === btn));
        });
        show(btn.dataset.tab);
      });
    })
    .catch(function () {
      container.innerHTML = '<p>Failed to load publications.</p>';
    });
})();
