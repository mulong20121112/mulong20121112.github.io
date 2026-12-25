(function () {
  'use strict';
  var __L = window.__LX;
  var $ = __L.$, $$ = __L.$$, GLASS = __L.GLASS, PHOTOS = __L.PHOTOS;

  /* ============================================================
     2. 标签栏 / 页面
     ============================================================ */
  var tabs = $$('.tab');
  var pages = $$('.page');
  var tabInd = $('#tabInd');
  var activeTab = 0;
  var TITLES = ['图库', '精选', '搜索', '相簿'];

  function placeInd(i) {
    var t = tabs[i];
    if (!t) return;
    tabInd.style.width = Math.max(10, t.offsetWidth - 8) + 'px';
    tabInd.style.left = (t.offsetLeft + 4) + 'px';
  }

  function setTab(i, opts) {
    i = Math.max(0, Math.min(tabs.length - 1, i));
    activeTab = i;
    tabs.forEach(function (t, j) { t.classList.toggle('active', j === i); });
    pages.forEach(function (p, j) { p.classList.toggle('active', j === i); });
    placeInd(i);
    document.title = TITLES[i] || '图库';
    if (!opts || !opts.keepScroll) window.scrollTo(0, 0);
    document.body.classList.toggle('scrolled', false);
  }

  /* ============================================================
     3. 长按透镜
     ============================================================ */
  var lens = $('#lens');
  var lensTrack = $('#lensTrack');
  var lensKey = '';

  function buildLens(cfg) {
    if (lensKey === cfg.key) return;
    lensKey = cfg.key;
    lens.style.width = cfg.lensW + 'px';
    lensTrack.style.width = (cfg.items.length * cfg.itemW) + 'px';
    lensTrack.innerHTML = cfg.items.map(function (it) {
      return '<div class="lens-item" style="width:' + cfg.itemW + 'px">' + it.icon + '<span>' + it.label + '</span></div>';
    }).join('');
    lens._n = cfg.items.length;
    lens._iw = cfg.itemW;
    lens._lw = cfg.lensW;
    lens._nodes = $$('.lens-item', lensTrack);
    GLASS.build(lens, true, false);
  }

  function lensSetActive(i) {
    if (!lens._nodes) return;
    lens._nodes.forEach(function (n, j) { n.classList.toggle('active', j === i); });
    var x = lens._lw / 2 - (i * lens._iw + lens._iw / 2);
    lensTrack.style.transform = 'translateX(' + x + 'px)';
  }

  function lensPlace(cx, cy) {
    lens.style.left = Math.round(cx - lens._lw / 2) + 'px';
    lens.style.top = Math.round(cy - 48) + 'px';
  }

  function lensHide() {
    lens.classList.remove('on');
    document.body.classList.remove('lensing', 'lens-tabs', 'lens-actions');
    setTimeout(function () {
      if (!lens.classList.contains('on')) GLASS.deactivate(lens);
    }, 320);
  }

  var pressControllers = [];

  function makePress(root, cfg) {
    var press = null, timer = 0, engaged = false, activeIdx = 0;

    function clampX(x) {
      var b = cfg.bounds();
      return Math.max(b.l, Math.min(b.r, x));
    }
    function nearest(x) {
      var cs = cfg.centers();
      var best = 0, bd = 1e9;
      for (var i = 0; i < cs.length; i++) {
        var d = Math.abs(cs[i] - x);
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }
    function engage() {
      if (engaged || !press) return;
      engaged = true;
      buildLens(cfg);
      activeIdx = nearest(press.sx);
      lensSetActive(activeIdx);
      lensPlace(clampX(press.sx), cfg.centerY());
      lens.classList.remove('on');
      void lens.offsetWidth; /* 让 .on 的缩放过渡从头开始 */
      lens.classList.add('on');
      GLASS.activate(lens);
      document.body.classList.add('lensing');
      document.body.classList.add('lens-' + cfg.key);
    }
    function move(x) {
      lensPlace(clampX(x), cfg.centerY());
      var i = nearest(x);
      if (i !== activeIdx) { activeIdx = i; lensSetActive(i); }
    }

    root.addEventListener('pointerdown', function (e) {
      if (engaged) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      var i = cfg.hit(e.target);
      if (i < 0) return;
      press = { id: e.pointerId, sx: e.clientX, sy: e.clientY, idx: i, t: Date.now() };
      clearTimeout(timer);
      timer = setTimeout(engage, 330);
    });

    window.addEventListener('pointermove', function (e) {
      if (!press || e.pointerId !== press.id) return;
      if (!engaged) {
        if (Math.hypot(e.clientX - press.sx, e.clientY - press.sy) > 10) {
          clearTimeout(timer);
          press = null;
        }
        return;
      }
      move(e.clientX);
    }, { passive: true });

    window.addEventListener('pointerup', function (e) {
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(timer);
      var p = press; press = null;
      if (engaged) {
        engaged = false;
        var chosen = activeIdx;
        lensHide();
        cfg.onPick(chosen, true);
      } else if (Date.now() - p.t < 330 && Math.hypot(e.clientX - p.sx, e.clientY - p.sy) < 12) {
        cfg.onPick(p.idx, false);
      }
    }, { passive: true });

    window.addEventListener('pointercancel', function (e) {
      if (!press || e.pointerId !== press.id) return;
      clearTimeout(timer);
      press = null;
      if (engaged) { engaged = false; lensHide(); }
    });

    pressControllers.push({
      isEngaged: function () { return engaged; }
    });
  }

  /* ---- 标签栏长按 ---- */
  var tabbar = $('#tabbar');
  var TAB_ICONS = tabs.map(function (t) { return $('svg', t).outerHTML; });
  var TAB_LABELS = tabs.map(function (t) { return $('span', t).textContent.trim(); });
  var TAB_ITEM_W = 60;

  makePress(tabbar, {
    key: 'tabs',
    itemW: TAB_ITEM_W,
    lensW: TAB_ITEM_W * 4,
    items: tabs.map(function (t, i) { return { icon: TAB_ICONS[i], label: TAB_LABELS[i] }; }),
    hit: function (target) {
      var t = target.closest ? target.closest('.tab') : null;
      return t ? tabs.indexOf(t) : -1;
    },
    centers: function () {
      return tabs.map(function (t) { var r = t.getBoundingClientRect(); return r.left + r.width / 2; });
    },
    bounds: function () {
      var r = tabbar.getBoundingClientRect();
      var half = (TAB_ITEM_W * 4) / 2;
      return { l: r.left + half, r: Math.max(r.left + half, r.right - half) };
    },
    centerY: function () {
      var r = tabbar.getBoundingClientRect();
      return r.top + r.height / 2 - 6;
    },
    onPick: function (i) { setTab(i); }
  });

  /* ---- 顶部右侧胶囊长按 ---- */
  var tactions = $('#tactions');
  var shareBtn = $('#shareBtn');
  var moreBtn = $('#moreBtn');
  var ACT_ITEM_W = 88;

  makePress(tactions, {
    key: 'actions',
    itemW: ACT_ITEM_W,
    lensW: ACT_ITEM_W * 2,
    items: [
      { icon: $('svg', shareBtn).outerHTML, label: '共享' },
      { icon: $('svg', moreBtn).outerHTML, label: '更多' }
    ],
    hit: function (target) {
      var b = target.closest ? target.closest('button') : null;
      if (!b) return -1;
      if (b === shareBtn) return 0;
      if (b === moreBtn) return 1;
      return -1;
    },
    centers: function () {
      return [shareBtn, moreBtn].map(function (b) { var r = b.getBoundingClientRect(); return r.left + r.width / 2; });
    },
    bounds: function () {
      var half = (ACT_ITEM_W * 2) / 2;
      return { l: half + 8, r: window.innerWidth - half - 8 };
    },
    centerY: function () {
      var r = tactions.getBoundingClientRect();
      return r.top + r.height / 2;
    },
    onPick: function (i) {
      if (i === 0) openSheet(); else toggleMenu();
    }
  });

  /* ============================================================
     4. 菜单 / 共享面板
     ============================================================ */
  var menu = $('#menu');
  var sheet = $('#sheet');
  var scrim = $('#scrim');

  function toggleMenu() {
    if (menu.classList.contains('open')) { closeMenu(); return; }
    GLASS.build(menu, false, false);
    GLASS.activate(menu);
    menu.classList.add('open');
  }
  function closeMenu() {
    if (!menu.classList.contains('open')) return;
    menu.classList.remove('open');
    setTimeout(function () {
      if (!menu.classList.contains('open')) GLASS.deactivate(menu);
    }, 300);
  }

  $$('#menu button').forEach(function (b) {
    b.addEventListener('click', function () {
      closeMenu();
      if (b.getAttribute('data-act') === 'share') setTimeout(openSheet, 140);
    });
  });

  document.addEventListener('pointerdown', function (e) {
    if (!menu.classList.contains('open')) return;
    if (menu.contains(e.target)) return;
    if (e.target.closest && e.target.closest('#moreBtn')) return;
    closeMenu();
  });

  function openSheet() {
    if (sheet.classList.contains('open')) return;
    closeMenu();
    GLASS.build(sheet, false, false);
    GLASS.activate(sheet);
    scrim.classList.add('open');
    sheet.classList.add('open');
  }
  function closeSheet() {
    scrim.classList.remove('open');
    sheet.classList.remove('open');
    setTimeout(function () {
      if (!sheet.classList.contains('open')) GLASS.deactivate(sheet);
    }, 650);
  }
  scrim.addEventListener('click', closeSheet);
  $('#sheetClose').addEventListener('click', closeSheet);

  $$('.targets button, .sheet-card button').forEach(function (b) {
    b.addEventListener('click', function () { setTimeout(closeSheet, 170); });
  });

  /* ============================================================
     5. 照片查看
     ============================================================ */
  var viewer = $('#viewer');
  var viewerImg = $('#viewerImg');

  function openViewer(i) {
    if (!PHOTOS[i]) return;
    viewerImg.src = PHOTOS[i];
    viewer.classList.add('open');
  }
  function closeViewer() {
    viewer.classList.remove('open');
  }
  document.addEventListener('click', function (e) {
    var t = e.target.closest ? e.target.closest('.tile') : null;
    if (t && !document.body.classList.contains('lensing')) openViewer(+t.getAttribute('data-p'));
  });
  $('#viewerClose').addEventListener('click', closeViewer);
  viewer.addEventListener('click', function (e) { if (e.target === viewer) closeViewer(); });

  /* ============================================================
     6. 其它
     ============================================================ */
  $('#backBtn').addEventListener('click', function () {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  });

  /* 滚动状态 */
  window.addEventListener('scroll', function () {
    document.body.classList.toggle('scrolled', window.scrollY > 8);
  }, { passive: true });

  /* 时钟 */
  function tick() {
    var d = new Date();
    var h = d.getHours(), m = d.getMinutes();
    $('#sbTime').textContent = (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m);
  }
  tick();
  setInterval(tick, 20000);

  /* 尺寸变化时重建贴图 */
  var rt = 0;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () {
      GLASS.refresh();
      placeInd(activeTab);
    }, 220);
  });

  /* ============================================================
     7. 初始化
     ============================================================ */
  function init() {
    setTab(0, { keepScroll: true });
    GLASS.refresh();
  }

  if (document.readyState === 'complete') init();
  else window.addEventListener('load', init);
  setTimeout(function () {
    placeInd(activeTab);
    GLASS.refresh();
  }, 260);
})();
