window.__LX = (function () {
  'use strict';

  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var SVGNS = 'http://www.w3.org/2000/svg';
  var XLINK = 'http://www.w3.org/1999/xlink';

  /* ============================================================
     0. 照片
     ============================================================ */
  var PHOTOS = [].concat(window.PHOTOS_A || [], window.PHOTOS_B || []);
  var HERO = window.PHOTO_HERO || '';

  var heroImg = $('#heroImg');
  var sheetThumb = $('#sheetThumb');
  if (HERO) { heroImg.src = HERO; sheetThumb.src = HERO; }

  $$('img[data-p]').forEach(function (im) {
    var i = +im.getAttribute('data-p');
    if (PHOTOS[i]) im.src = PHOTOS[i];
  });

  function buildGrid(el, list) {
    if (!el) return;
    list.forEach(function (i) {
      var b = document.createElement('button');
      b.className = 'tile';
      b.setAttribute('data-p', i);
      b.setAttribute('aria-label', '照片');
      var im = new Image();
      im.decoding = 'async';
      im.alt = '';
      im.src = PHOTOS[i] || '';
      b.appendChild(im);
      el.appendChild(b);
    });
  }
  buildGrid($('#grid-dec'), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]);
  buildGrid($('#grid-nov'), [12, 13, 14, 15, 16, 17]);

  /* ============================================================
     1. 液态玻璃折射引擎
     ============================================================ */
  var GLASS = (function () {
    var defs = $('#fxdefs');
    var reg = new Map();
    var uid = 0;
    var enabled = !/firefox/i.test(navigator.userAgent);

    // 每个玻璃元素的光学参数：a=边缘位移(px) e=边缘带宽(px) zoom=中心放大率 chroma=色散比例 blur=模糊
    var PARAMS = [
      ['#backBtn',     { a: 5,  e: 8,  blur: 0.65, chroma: 0, zoom: 0.025 }],
      ['#ttitle',      { a: 8,  e: 10, blur: 0.8, chroma: 0.04, zoom: 0.03 }],
      ['#tactions',    { a: 8,  e: 10, blur: 0.8, chroma: 0.04, zoom: 0.03 }],
      ['#tabInd',      { a: 10, e: 14, blur: 0.5, chroma: 0.05, zoom: 0.05 }],
      ['#tabbar',      { a: 8,  e: 9,  blur: 2.4, chroma: 0.035, zoom: 0.03 }],
      ['#lens',        { a: 14, e: 26, blur: 1.2, chroma: 0.03, zoom: 0.2 }],
      ['#menu',        { a: 16, e: 22, blur: 2.2, chroma: 0.026, sat: 1.5 }],
      ['#sheet',       { a: 22, e: 30, blur: 9, chroma: 0.02, sat: 1.45 }],
      ['.searchbar',   { a: 15, e: 20, blur: 1.1, chroma: 0.028 }],
      ['.viewer-close',{ a: 8,  e: 13, blur: 0.8, chroma: 0 }]
    ];

    function resolveParams(el) {
      var hit = null;
      for (var i = 0; i < PARAMS.length; i++) {
        if (el.matches(PARAMS[i][0])) { hit = PARAMS[i][1]; break; }
      }
      if (!hit) hit = { a: 15, e: 20, blur: 0.8, chroma: 0.026 };
      return {
        A: hit.a,
        E: hit.e,
        blur: hit.blur,
        chroma: hit.chroma || 0,
        zoom: hit.zoom || 0,
        sat: hit.sat || 1.65
      };
    }

    function buildMap(w, h, r, p) {
      var k = Math.min(1, 200 / Math.max(w, h));
      var W = Math.max(12, Math.round(w * k));
      var H = Math.max(12, Math.round(h * k));
      var cv = document.createElement('canvas');
      cv.width = W; cv.height = H;
      var ctx = cv.getContext('2d');
      var img = ctx.createImageData(W, H);
      var d = img.data;

      var cx = w / 2, cy = h / 2;
      var rr = Math.max(1, Math.min(r, w / 2, h / 2));
      var E = Math.max(2, Math.min(p.E, Math.min(w, h) * 0.62));
      var A = p.A, zi = p.zoom;
      var step = 1 / k;
      var off = new Float32Array(W * H * 2);
      var maxAbs = 1;

      function sdf(x, y) {
        var qx = Math.abs(x - cx) - (cx - rr);
        var qy = Math.abs(y - cy) - (cy - rr);
        return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rr;
      }

      var n = 0;
      for (var y = 0; y < H; y++) {
        var ey = (y + 0.5) / k;
        for (var x = 0; x < W; x++) {
          var ex = (x + 0.5) / k;
          var sd = sdf(ex, ey);
          var gx = sdf(ex + step, ey) - sdf(ex - step, ey);
          var gy = sdf(ex, ey + step) - sdf(ex, ey - step);
          var len = Math.hypot(gx, gy) || 1;
          var depth = -sd;
          var t = 1 - depth / E;
          t = t < 0 ? 0 : (t > 1 ? 1 : t);
          var f = Math.sin(Math.PI * Math.pow(t, 0.88)); // 0 → 峰 → 0
          var dx = 0, dy = 0;
          if (f > 0) {
            dx += (gx / len) * A * f;
            dy += (gy / len) * A * f;
          }
          if (zi) {
            dx += -(ex - cx) * zi;
            dy += -(ey - cy) * zi;
          }
          off[n++] = dx; off[n++] = dy;
          var m = Math.max(Math.abs(dx), Math.abs(dy));
          if (m > maxAbs) maxAbs = m;
        }
      }

      for (var i = 0; i < W * H; i++) {
        d[i * 4]     = Math.round(128 + 127 * off[i * 2] / maxAbs);
        d[i * 4 + 1] = Math.round(128 + 127 * off[i * 2 + 1] / maxAbs);
        d[i * 4 + 2] = 128;
        d[i * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return { url: cv.toDataURL('image/png'), K: maxAbs };
    }

    function mk(tag, attrs) {
      var e = document.createElementNS(SVGNS, tag);
      for (var k in attrs) e.setAttribute(k, attrs[k]);
      return e;
    }

    function makeFilter(url, K, p) {
      var id = 'gf' + (++uid);
      var f = mk('filter', {
        id: id, x: '0', y: '0', width: '100%', height: '100%',
        'color-interpolation-filters': 'sRGB'
      });

      var im = mk('feImage', { href: url, preserveAspectRatio: 'none', result: 'map' });
      im.setAttributeNS(XLINK, 'xlink:href', url);
      f.appendChild(im);

      var S = 2 * K;
      var last, ch;

      if (p.chroma > 0) {
        ch = [
          ['R', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0', 1 + p.chroma],
          ['G', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0', 1],
          ['B', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0', 1 - p.chroma]
        ];
        ch.forEach(function (c) {
          f.appendChild(mk('feDisplacementMap', {
            in: 'SourceGraphic', in2: 'map', scale: (S * c[2]).toFixed(2),
            xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' + c[0]
          }));
          f.appendChild(mk('feColorMatrix', {
            in: 'd' + c[0], type: 'matrix', values: c[1], result: 'c' + c[0]
          }));
        });
        f.appendChild(mk('feBlend', { in: 'cR', in2: 'cG', mode: 'screen', result: 'rg' }));
        f.appendChild(mk('feBlend', { in: 'rg', in2: 'cB', mode: 'screen', result: 'dy' }));
        last = 'dy';
      } else {
        f.appendChild(mk('feDisplacementMap', {
          in: 'SourceGraphic', in2: 'map', scale: S.toFixed(2),
          xChannelSelector: 'R', yChannelSelector: 'G', result: 'dy'
        }));
        last = 'dy';
      }

      f.appendChild(mk('feGaussianBlur', { in: last, stdDeviation: String(p.blur), result: 'bl' }));
      f.appendChild(mk('feColorMatrix', { in: 'bl', type: 'saturate', values: String(p.sat), result: 'st' }));

      var ct = mk('feComponentTransfer', { in: 'st' });
      ['feFuncR', 'feFuncG', 'feFuncB'].forEach(function (t) {
        ct.appendChild(mk(t, { type: 'linear', slope: '1.045', intercept: '0' }));
      });
      f.appendChild(ct);

      defs.appendChild(f);
      return id;
    }

    function radiusOf(el, w, h) {
      var cs = getComputedStyle(el);
      var br = cs.borderTopLeftRadius || '';
      var v = parseFloat(br);
      if (!isFinite(v)) return Math.min(w, h) / 2;
      if (br.indexOf('%') > -1) return Math.min(w, h) * v / 100;
      return Math.min(v, w / 2, h / 2);
    }

    function build(el, force, apply) {
      if (!enabled) return null;
      var w = el.offsetWidth, h = el.offsetHeight;
      if (w < 8 || h < 8) return reg.get(el) || null;

      var rec = reg.get(el);
      if (rec && !force && Math.abs(rec.w - w) < 6 && Math.abs(rec.h - h) < 6) return rec;

      if (rec && rec.filterId) {
        var old = defs.querySelector('#' + rec.filterId);
        if (old) old.parentNode.removeChild(old);
      }
      var p = resolveParams(el);
      var map, id;
      try {
        map = buildMap(w, h, radiusOf(el, w, h), p);
        id = makeFilter(map.url, map.K, p);
      } catch (err) {
        return rec || null;
      }

      rec = { el: el, w: w, h: h, p: p, filterId: id, css: 'url(#' + id + ')' };
      reg.set(el, rec);
      if (apply === undefined) {
        // 浮层（菜单 / 面板 / 透镜）只在展开时启用滤镜，平时不占 GPU
        apply = !(el.id === 'menu' || el.id === 'sheet' || el.id === 'lens');
      }
      if (apply !== false) activate(el);
      return rec;
    }

    function activate(el) {
      var rec = reg.get(el);
      if (!rec) rec = build(el, false, false);
      if (!rec) return;
      el.style.setProperty('backdrop-filter', rec.css);
      el.style.setProperty('-webkit-backdrop-filter', rec.css);
    }

    function deactivate(el) {
      el.style.removeProperty('backdrop-filter');
      el.style.removeProperty('-webkit-backdrop-filter');
    }

    function refresh() {
      $$('.glass').forEach(function (el) { build(el, false); });
    }

    return { build: build, activate: activate, deactivate: deactivate, refresh: refresh, enabled: enabled };
  })();

  /* 指针高光（--hx/--hy） */
  $$('.glass').forEach(function (el) {
    el.addEventListener('pointermove', function (e) {
      var r = el.getBoundingClientRect();
      el.style.setProperty('--hx', (e.clientX - r.left).toFixed(0) + 'px');
      el.style.setProperty('--hy', (e.clientY - r.top).toFixed(0) + 'px');
    }, { passive: true });
    el.addEventListener('pointerleave', function () {
      el.style.removeProperty('--hx');
      el.style.removeProperty('--hy');
    });
  });
  return { $: $, $$: $$, GLASS: GLASS, PHOTOS: PHOTOS };
})();
