/**
 * Caliber Documentation — Client-side enhancement (Zero external dependencies)
 * Progressive enhancement: navigation, accordions, and forms work without JS.
 */
(function () {
  'use strict';

  var rootPrefix = document.documentElement.getAttribute('data-root') || './';

  /* 1. Mobile Navigation Drawer */
  var navToggle = document.querySelector('[data-nav-toggle]');
  var sidebar = document.querySelector('[data-sidebar]');
  var backdrop = document.querySelector('[data-sidebar-backdrop]');

  function setDrawerOpen(isOpen) {
    if (!sidebar || !navToggle) return;
    sidebar.setAttribute('data-open', isOpen ? 'true' : 'false');
    navToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    if (backdrop) backdrop.hidden = !isOpen;
    if (isOpen) {
      var firstLink = sidebar.querySelector('a');
      if (firstLink) firstLink.focus();
    }
  }

  if (navToggle && sidebar) {
    navToggle.addEventListener('click', function () {
      var currentlyOpen = sidebar.getAttribute('data-open') === 'true';
      setDrawerOpen(!currentlyOpen);
    });

    if (backdrop) {
      backdrop.addEventListener('click', function () {
        setDrawerOpen(false);
        navToggle.focus();
      });
    }

    document.addEventListener('keydown', function (event) {
      if (event.key === 'Escape' && sidebar.getAttribute('data-open') === 'true') {
        setDrawerOpen(false);
        navToggle.focus();
      }
    });
  }

  /* 2. Active Right-Hand TOC Highlighting */
  var tocLinks = Array.prototype.slice.call(document.querySelectorAll('.toc-link'));
  var headings = tocLinks
    .map(function (link) {
      var hash = link.getAttribute('href') || '';
      if (hash.charAt(0) !== '#') return null;
      return document.getElementById(hash.slice(1));
    })
    .filter(Boolean);

  if (tocLinks.length > 0 && headings.length > 0) {
    var activeId = headings[0].id;

    function updateTocActive(id) {
      tocLinks.forEach(function (link) {
        var matches = link.getAttribute('href') === '#' + id;
        link.classList.toggle('is-active', matches);
      });
    }

    updateTocActive(activeId);

    if ('IntersectionObserver' in window) {
      var observer = new IntersectionObserver(
        function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              activeId = entry.target.id;
              updateTocActive(activeId);
            }
          });
        },
        { rootMargin: '-84px 0px -68% 0px', threshold: 0 }
      );

      headings.forEach(function (heading) {
        observer.observe(heading);
      });
    }

    window.addEventListener(
      'scroll',
      function () {
        if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 24) {
          updateTocActive(headings[headings.length - 1].id);
        } else if (window.scrollY < 40) {
          updateTocActive(headings[0].id);
        }
      },
      { passive: true }
    );
  }

  /* 3. One-Click Copy Buttons on Code Blocks */
  function fallbackCopy(text) {
    var textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    try {
      document.execCommand('copy');
    } catch (err) {
      // Ignore if clipboard fallback is blocked
    }
    document.body.removeChild(textarea);
  }

  document.querySelectorAll('[data-copy-btn]').forEach(function (btn) {
    var timerId = null;

    btn.addEventListener('click', function () {
      var block = btn.closest('.code-block');
      var codeEl = block ? block.querySelector('pre code') : null;
      if (!codeEl) return;

      var text = codeEl.textContent || '';
      var labelEl = btn.querySelector('[data-copy-label]');

      function markCopied() {
        if (timerId) clearTimeout(timerId);
        btn.setAttribute('data-copied', 'true');
        if (labelEl) {
          labelEl.textContent = 'Copied';
        } else {
          btn.textContent = 'Copied';
        }
        timerId = setTimeout(function () {
          btn.removeAttribute('data-copied');
          if (labelEl) {
            labelEl.textContent = 'Copy';
          } else {
            btn.textContent = 'Copy';
          }
        }, 1600);
      }

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(markCopied, function () {
          fallbackCopy(text);
          markCopied();
        });
      } else {
        fallbackCopy(text);
        markCopied();
      }
    });
  });

  /* 4. Instant Client-Side Search Modal */
  var searchDialog = document.getElementById('docs-search-dialog');
  var searchTriggers = document.querySelectorAll('[data-search-open]');
  var searchInput = document.getElementById('docs-search-input');
  var searchResultsEl = document.getElementById('docs-search-results');
  var searchCloseBtn = document.querySelector('[data-search-close]');
  var cachedIndex = null;
  var selectedResultIndex = -1;

  function loadIndex() {
    if (cachedIndex) return Promise.resolve(cachedIndex);
    return fetch(rootPrefix + 'assets/search-index.json')
      .then(function (res) {
        if (!res.ok) throw new Error('Search index unavailable');
        return res.json();
      })
      .then(function (data) {
        cachedIndex = Array.isArray(data) ? data : [];
        return cachedIndex;
      })
      .catch(function () {
        cachedIndex = [];
        return cachedIndex;
      });
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderSearchResults(items, query) {
    if (!searchResultsEl) return;
    selectedResultIndex = -1;

    var trimmed = (query || '').trim().toLowerCase();
    var matches;

    if (!trimmed) {
      matches = items.slice(0, 8);
    } else {
      var terms = trimmed.split(/\s+/);
      matches = items
        .map(function (item) {
          var haystack = (
            item.title +
            ' ' +
            item.section +
            ' ' +
            (item.keywords || '') +
            ' ' +
            item.excerpt
          ).toLowerCase();

          var allMatch = terms.every(function (term) {
            return haystack.indexOf(term) !== -1;
          });
          if (!allMatch) return null;

          var score = 0;
          if (item.title.toLowerCase().indexOf(trimmed) !== -1) score += 10;
          if ((item.keywords || '').toLowerCase().indexOf(trimmed) !== -1) score += 6;
          if (item.section.toLowerCase().indexOf(trimmed) !== -1) score += 4;
          return { item: item, score: score };
        })
        .filter(Boolean)
        .sort(function (a, b) {
          return b.score - a.score;
        })
        .slice(0, 14)
        .map(function (entry) {
          return entry.item;
        });
    }

    if (matches.length === 0) {
      searchResultsEl.innerHTML =
        '<div class="search-empty">No matching guides found for <strong>' +
        escapeHtml(query) +
        '</strong>. Try searching for <code>specs.documents</code>, <code>Bulk SKU</code>, or <code>aspect ratio</code>.</div>';
      return;
    }

    searchResultsEl.innerHTML = matches
      .map(function (item, index) {
        var href = rootPrefix + item.url.replace(/^\//, '');
        return (
          '<a class="search-result" role="option" aria-selected="false" data-result-index="' +
          index +
          '" href="' +
          escapeHtml(href) +
          '">' +
          '<span class="search-result__meta">' +
          escapeHtml(item.section) +
          '</span>' +
          '<span class="search-result__title">' +
          escapeHtml(item.title) +
          '</span>' +
          '<span class="search-result__excerpt">' +
          escapeHtml(item.excerpt) +
          '</span>' +
          '</a>'
        );
      })
      .join('');
  }

  function openSearch() {
    if (!searchDialog) return;
    if (typeof searchDialog.showModal === 'function') {
      if (!searchDialog.open) searchDialog.showModal();
    } else {
      searchDialog.setAttribute('open', '');
    }
    loadIndex().then(function (items) {
      renderSearchResults(items, searchInput ? searchInput.value : '');
    });
    if (searchInput) {
      searchInput.focus();
      searchInput.select();
    }
  }

  function closeSearch() {
    if (!searchDialog) return;
    if (typeof searchDialog.close === 'function' && searchDialog.open) {
      searchDialog.close();
    } else {
      searchDialog.removeAttribute('open');
    }
  }

  searchTriggers.forEach(function (trigger) {
    trigger.addEventListener('click', openSearch);
  });

  if (searchCloseBtn) {
    searchCloseBtn.addEventListener('click', closeSearch);
  }

  if (searchDialog) {
    searchDialog.addEventListener('click', function (event) {
      if (event.target === searchDialog) closeSearch();
    });
  }

  if (searchInput) {
    searchInput.addEventListener('input', function () {
      loadIndex().then(function (items) {
        renderSearchResults(items, searchInput.value);
      });
    });

    searchInput.addEventListener('keydown', function (event) {
      if (!searchResultsEl) return;
      var options = Array.prototype.slice.call(searchResultsEl.querySelectorAll('.search-result'));
      if (options.length === 0) return;

      if (event.key === 'ArrowDown') {
        event.preventDefault();
        selectedResultIndex = (selectedResultIndex + 1) % options.length;
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        selectedResultIndex = selectedResultIndex <= 0 ? options.length - 1 : selectedResultIndex - 1;
      } else if (event.key === 'Enter' && selectedResultIndex >= 0 && options[selectedResultIndex]) {
        event.preventDefault();
        window.location.href = options[selectedResultIndex].getAttribute('href');
        return;
      } else {
        return;
      }

      options.forEach(function (opt, idx) {
        var active = idx === selectedResultIndex;
        opt.setAttribute('aria-selected', active ? 'true' : 'false');
        if (active) opt.scrollIntoView({ block: 'nearest' });
      });
    });
  }

  document.addEventListener('keydown', function (event) {
    var target = event.target;
    var isInput =
      target &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      openSearch();
    } else if (!isInput && event.key === '/') {
      event.preventDefault();
      openSearch();
    } else if (event.key === 'Escape' && searchDialog && (searchDialog.open || searchDialog.hasAttribute('open'))) {
      event.preventDefault();
      closeSearch();
    }
  });
})();
