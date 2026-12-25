(function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SVGNS = 'http://www.w3.org/2000/svg';

  var defs = $('#lg-defs');
  var content = $('#content');
  var wall = $('#wall');
  var heroTitle = $('#heroTitle');
  var orb = $('#orb');
  var toastEl = $('#toast');
  var scrim = $('#scrim');
  var sheet = $('#sheet');
  var menu = $('#menu');
  var pill = $('#tabPill');
  var tabs = $$('.tab');

  var state = { refract: true, chroma: true, frosted: true };
  var registry = [];
  var uid = 0;

  /* 位移贴图：按圆角矩形距离场实时生成 */
  function buildMapURL(type, w, h, radius, maxSide) {
    var ratio = w / h;
    var W, H;
    if (ratio >= 1) { W = maxSide; H = Math.max(8, Math.round(maxSide / ratio)); }
    else { H = maxSide; W = Math.max(8, Math.round(maxSide * ratio)); }

    var cv = document.createElement('canvas');
    cv.width = W; cv.height = H;
    var ctx = cv.getContext('2d');
    var img = ctx.createImageData(W, H);
    var data = img.data;

    var cx = W / 2, cy = H / 2, hw = W / 2, hh = H / 2;
    var scaleX = W / Math.max(1, w);
    var rad = Math.max(1, Math.min(radius * scaleX, Math.min(hw, hh)));
    var band = Math.max(4, Math.min(hw, hh) * 0.62);
    var rmax = Math.min(hw, hh);

    function sdf(x, y) {
      var qx = Math.abs(x - cx) - (hw - rad);
      var qy = Math.abs(y - cy) - (hh - rad);
      var ax = Math.max(qx, 0), ay = Math.max(qy, 0);
      return Math.sqrt(ax * ax + ay * ay) + Math.min(Math.max(qx, qy), 0) - rad;
    }

    var i = 0;
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        var dx = 0, dy = 0;

        if (type === 'lens') {
          var vx = x - cx, vy = y - cy;
          var rl = Math.sqrt(vx * vx + vy * vy) / rmax;
          var t = Math.min(1, rl);
          var mag = Math.pow(t, 1.75);
          dx = -vx / rmax * mag;
          dy = -vy / rmax * mag;
        } else {
          var sd = sdf(x, y);
          var gx = sdf(x + 0.8, y) - sdf(x - 0.8, y);
          var gy = sdf(x, y + 0.8) - sdf(x, y - 0.8);
          var len = Math.sqrt(gx * gx + gy * gy) || 1;
          var edge = Math.max(0, Math.min(1, (sd + band) / band));
          if (edge > 0) {
            dx = -(gx / len) * edge;
            dy = -(gy / len) * edge;
          }
        }

        data[i] = Math.round(128 + dx * 127);
        data[i + 1] = Math.round(128 + dy * 127);
        data[i + 2] = 128;
        data[i + 3] = 255;
        i += 4;
      }
    }
    ctx.putImageData(img, 0, 0);
    return cv.toDataURL('image/png');
  }

  function makeFilter(url, strength) {
    var id = 'lgfx' + (++uid);
    var f = document.createElementNS(SVGNS, 'filter');
    f.setAttribute('id', id);
    f.setAttribute('x', '0');
    f.setAttribute('y', '0');
    f.setAttribute('width', '100%');
    f.setAttribute('height', '100%');
    f.setAttribute('color-interpolation-filters', 'sRGB');

    var feImg = document.createElementNS(SVGNS, 'feImage');
    feImg.setAttribute('href', url);
    feImg.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', url);
    feImg.setAttribute('preserveAspectRatio', 'none');
    feImg.setAttribute('result', 'map');

    var disp = document.createElementNS(SVGNS, 'feDisplacementMap');
    disp.setAttribute('in', 'SourceGraphic');
    disp.setAttribute('in2', 'map');
    disp.setAttribute('scale', String(Math.max(1, Math.round(strength * 2))));
    disp.setAttribute('xChannelSelector', 'R');
    disp.setAttribute('yChannelSelector', 'G');

    f.appendChild(feImg);
    f.appendChild(disp);
    defs.appendChild(f);
    return id;
  }

  function radiusOf(el, w, h) {
    var cs = getComputedStyle(el);
    var br = cs.borderTopLeftRadius || '';
    if (br.indexOf('%') > -1) return Math.min(w, h) * (parseFloat(br) / 100);
    var px = parseFloat(br);
    if (!isFinite(px)) px = Math.min(w, h) / 2;
    return Math.min(px, Math.min(w, h) / 2);
  }

  function applyGlass(item) {
    var parts = [];
    if (state.refract && item.filterId) parts.push('url(#' + item.filterId + ')');
    var blur = state.frosted ? item.blur : Math.max(3, Math.round(item.blur * 0.28));
    parts.push('blur(' + blur + 'px)');
    parts.push('saturate(200%)');
    parts.push('brightness(1.07)');
    var v = parts.join(' ');
    item.el.style.setProperty('backdrop-filter', v);
    item.el.style.setProperty('-webkit-backdrop-filter', v);
  }

  function buildAll(force) {
    $$('[data-glass]').forEach(function (el) {
      var w = el.offsetWidth, h = el.offsetHeight;
      if (w < 10 || h < 10) return;
      var rec = null;
      for (var k = 0; k < registry.length; k++) {
        if (registry[k].el === el) { rec = registry[k]; break; }
      }
      if (rec && !force && Math.abs(rec.w - w) < 8 && Math.abs(rec.h - h) < 8) return;

      if (rec && rec.filterId) {
        var old = document.getElementById(rec.filterId);
        if (old) old.parentNode.removeChild(old);
      }
      if (!rec) {
        rec = {
          el: el,
          type: el.getAttribute('data-glass') || 'edge',
          strength: parseFloat(el.getAttribute('data-strength')) || 8,
          blur: parseFloat(el.getAttribute('data-blur')) || 18
        };
        registry.push(rec);
      }
      rec.w = w;
      rec.h = h;

      try {
        var radius = rec.type === 'lens' ? Math.min(w, h) / 2 : radiusOf(el, w, h);
        var url = buildMapURL(rec.type, w, h, radius, 200);
        rec.filterId = makeFilter(url, rec.strength);
      } catch (err) {
        rec.filterId = null;
      }
      applyGlass(rec);
    });
  }

  /* 指针高光 */
  $$('[data-glass]').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--mx', (e.clientX - r.left) + 'px');
      el.style.setProperty('--my', (e.clientY - r.top) + 'px');
    }, { passive: true });
    el.addEventListener('pointerleave', function () {
      el.style.removeProperty('--mx');
      el.style.removeProperty('--my');
    });
  });

  /* 滚动 */
  var ticking = false;
  content.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      var y = content.scrollTop;
      var t = Math.min(1, y / 120);
      heroTitle.style.transform = 'translateY(' + (y * 0.14) + 'px) scale(' + (1 - t * 0.24) + ')';
      heroTitle.style.opacity = String(Math.max(0, 1 - t * 1.05));
      wall.style.transform = 'translate3d(0,' + (-y * 0.05) + 'px,0)';
      document.body.classList.toggle('scrolled', y > 56);
      ticking = false;
    });
  }, { passive: true });

  /* 标签栏 */
  var activeTab = 0;
  function placePill(i) {
    var t = tabs[i];
    if (!t) return;
    pill.style.left = t.offsetLeft + 'px';
    pill.style.width = t.offsetWidth + 'px';
  }
  function setTab(i, silent) {
    activeTab = i;
    tabs.forEach(function (t, j) { t.classList.toggle('active', j === i); });
    placePill(i);
    if (!silent) {
      var names = ['图库', '精选', '搜索', '我的'];
      showToast('已切换到「' + names[i] + '」');
    }
  }
  tabs.forEach(function (t, i) {
    t.addEventListener('click', function () { setTab(i); });
  });

  /* 弹层 */
  function openSheet() {
    scrim.classList.add('open');
    sheet.classList.add('open');
    closeMenu();
  }
  function closeSheet() {
    scrim.classList.remove('open');
    sheet.classList.remove('open');
  }
  function closeMenu() { menu.classList.remove('open'); }

  $('#shareBtn').addEventListener('click', function (e) { e.stopPropagation(); openSheet(); });
  $('#sheetClose').addEventListener('click', closeSheet);
  scrim.addEventListener('click', function () { closeSheet(); });

  $('#moreBtn').addEventListener('click', function (e) {
    e.stopPropagation();
    menu.classList.toggle('open');
  });
  document.addEventListener('click', function (e) {
    if (!menu.contains(e.target)) closeMenu();
  });
  $$('.menu button').forEach(function (b) {
    b.addEventListener('click', function () {
      showToast(b.getAttribute('data-toast') || '完成');
      closeMenu();
    });
  });
  $$('.sheet-item').forEach(function (b) {
    b.addEventListener('click', function () {
      showToast(b.getAttribute('data-toast') || '完成');
      setTimeout(closeSheet, 260);
    });
  });
  $('#backBtn').addEventListener('click', function () { showToast('返回上一页'); });

  /* 提示条 */
  var toastTimer = null;
  function showToast(text) {
    toastEl.textContent = text;
    toastEl.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 1700);
  }

  /* 玻璃球拖拽 */
  var drag = null;
  orb.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    var r = orb.getBoundingClientRect();
    drag = { id: e.pointerId, sx: e.clientX, sy: e.clientY, rect: r, dx: 0, dy: 0, moved: 0 };
    orb.classList.add('dragging');
    try { orb.setPointerCapture(e.pointerId); } catch (err) {}
  });
  orb.addEventListener('pointermove', function (e) {
    if (!drag || e.pointerId !== drag.id) return;
    var m = 8;
    var dx = e.clientX - drag.sx;
    var dy = e.clientY - drag.sy;
    var minX = m - drag.rect.left;
    var maxX = window.innerWidth - m - drag.rect.right;
    var minY = m - drag.rect.top;
    var maxY = window.innerHeight - m - drag.rect.bottom;
    dx = Math.max(minX, Math.min(maxX, dx));
    dy = Math.max(minY, Math.min(maxY, dy));
    drag.dx = dx; drag.dy = dy;
    drag.moved = Math.max(drag.moved, Math.abs(dx) + Math.abs(dy));
    orb.style.transform = 'translate3d(' + dx + 'px,' + dy + 'px,0) scale(1.06)';
  });
  function endDrag() {
    if (!drag) return;
    var moved = drag.moved;
    orb.classList.remove('dragging');
    orb.style.transform = '';
    drag = null;
    if (moved < 6) {
      orb.classList.add('pulse');
      setTimeout(function () { orb.classList.remove('pulse'); }, 620);
      showToast('柔和透镜 · 试试点住拖动');
    } else {
      showToast('透镜已回弹复位');
    }
  }
  orb.addEventListener('pointerup', endDrag);
  orb.addEventListener('pointercancel', endDrag);
  orb.addEventListener('keydown', function (e) {
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); showToast('柔和透镜 · 试试点住拖动'); }
  });

  /* 开关 */
  function bindChip(el, key) {
    el.addEventListener('click', function () {
      state[key] = !state[key];
      el.setAttribute('aria-pressed', state[key] ? 'true' : 'false');
      if (key === 'chroma') document.body.classList.toggle('no-chroma', !state.chroma);
      registry.forEach(applyGlass);
      showToast((key === 'refract' ? '折射' : key === 'chroma' ? '光散' : '磨砂') + (state[key] ? '已开启' : '已关闭'));
    });
  }
  bindChip($('#chipRefract'), 'refract');
  bindChip($('#chipChroma'), 'chroma');
  bindChip($('#chipBlur'), 'frosted');

  /* 状态栏时间 */
  (function clock() {
    var d = new Date();
    var h = d.getHours(), m = d.getMinutes();
    $('#sbTime').textContent = (h < 10 ? '0' + h : h) + ':' + (m < 10 ? '0' + m : m);
  })();

  /* 初始化 */
  function init() {
    buildAll(true);
    setTab(activeTab, true);
  }

  if (document.readyState === 'complete') {
    init();
  } else {
    window.addEventListener('load', init);
  }
  setTimeout(init, 350);

  var rt = null;
  window.addEventListener('resize', function () {
    clearTimeout(rt);
    rt = setTimeout(function () { buildAll(false); placePill(activeTab); }, 220);
  });
})();
