// SVG import.
//
// The browser does all the hard work (path commands, arcs, transforms, <use>,
// units): the SVG is mounted off-screen and every shape is sampled with
// getPointAtLength(). The resulting polylines are written to the emscripten
// file system and turned into layers by the C++ side (importSvgStrokes), which
// treats every polyline exactly like a stroke drawn with the mouse. Because of
// that, the symmetric drawing mode and the normal region/inflation pipeline
// work for imported shapes without any special code.

(function() {
  var SVGNS = 'http://www.w3.org/2000/svg';
  var NUM = '[-+]?(?:\\d*\\.\\d+|\\d+\\.?)(?:[eE][-+]?\\d+)?';
  var FORBIDDEN = 'script, foreignObject, image, iframe, object, embed, video, audio, link';
  var NON_RENDERED = 'defs, clipPath, mask, pattern, marker, symbol, metadata, title, desc';

  var parsed = null; // { subpaths: [{ pts: [[x, y], ...], closed: bool }], bbox: {...} }

  // ---------------------------------------------------------------- parsing

  function sanitize(svg) {
    svg.querySelectorAll(FORBIDDEN).forEach(function(el) { el.remove(); });
    var all = [svg].concat(Array.prototype.slice.call(svg.querySelectorAll('*')));
    all.forEach(function(el) {
      Array.prototype.slice.call(el.attributes).forEach(function(a) {
        if (/^on/i.test(a.name)) el.removeAttribute(a.name);
      });
    });
    svg.querySelectorAll('style').forEach(function(s) {
      s.textContent = s.textContent.replace(/@import[^;]*;?/g, '');
    });
  }

  // Splits path data at every moveto and turns relative movetos into absolute
  // ones, so that every piece can be measured on its own.
  function splitPath(d, svg, el) {
    var parts = d.match(/[Mm][^Mm]*/g) || [];
    var out = [];
    var cur = { x: 0, y: 0 };
    var moveRe = new RegExp('^m\\s*(' + NUM + ')[\\s,]*(' + NUM + ')');
    parts.forEach(function(part, idx) {
      var s = part;
      if (idx > 0 && s.charAt(0) === 'm') {
        var m = moveRe.exec(s);
        if (m) s = 'M' + (cur.x + parseFloat(m[1])) + ' ' + (cur.y + parseFloat(m[2])) + s.slice(m[0].length);
      }
      var p = document.createElementNS(SVGNS, 'path');
      p.setAttribute('d', s);
      svg.appendChild(p);
      var len = p.getTotalLength();
      var closed = /[zZ]\s*$/.test(s);
      var start = p.getPointAtLength(0);
      var end = closed ? start : p.getPointAtLength(len);
      cur = { x: end.x, y: end.y }; // current point for the next relative moveto
      out.push({ node: p, length: len, closed: closed });
    });
    return out;
  }

  function sample(node, length, count, matrix) {
    var pts = [];
    for (var i = 0; i <= count; i++) {
      var p = node.getPointAtLength(length * i / count);
      var q = new DOMPoint(p.x, p.y).matrixTransform(matrix);
      pts.push([q.x, q.y]);
    }
    return pts;
  }

  function matrixScale(m) {
    return Math.sqrt(Math.abs(m.a * m.d - m.b * m.c)) || 1;
  }

  function parseSvgText(text) {
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    if (doc.querySelector('parsererror')) throw new Error('invalid SVG markup');
    var root = doc.documentElement;
    if (!root || root.localName.toLowerCase() !== 'svg') throw new Error('the file is not an SVG document');

    var host = document.createElement('div');
    host.style.cssText = 'position:absolute;left:-100000px;top:0;width:2000px;height:2000px;visibility:hidden;pointer-events:none;';
    var svg = document.importNode(root, true);
    sanitize(svg);
    host.appendChild(svg);
    document.body.appendChild(host);
    try {
      return extract(svg);
    } finally {
      document.body.removeChild(host);
    }
  }

  function extract(svg) {
    var rootCTM = svg.getScreenCTM();
    if (!rootCTM) throw new Error('the SVG could not be laid out');
    var rootInv = rootCTM.inverse();

    // 1) collect the pieces to sample
    var pieces = [];
    var elements = Array.prototype.slice.call(
      svg.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line'));
    elements.forEach(function(el) {
      if (el.closest(NON_RENDERED)) return;
      var style = getComputedStyle(el);
      if (style.display === 'none') return;
      var ctm = el.getScreenCTM();
      if (!ctm) return;
      var matrix = rootInv.multiply(ctm); // element space -> root user space
      var filled = style.fill !== 'none';
      var name = el.localName;
      var naturallyClosed = name === 'rect' || name === 'circle' || name === 'ellipse' || name === 'polygon';

      if (name === 'path') {
        var d = el.getAttribute('d') || '';
        splitPath(d, svg, el).forEach(function(piece) {
          // an open subpath is only a shape when it is filled (it is closed implicitly)
          if (piece.length > 0 && (piece.closed || filled)) {
            pieces.push({ node: piece.node, length: piece.length, matrix: matrix, closed: true });
          }
        });
      } else if (naturallyClosed || (filled && name === 'polyline')) {
        var len = el.getTotalLength();
        if (len > 0) pieces.push({ node: el, length: len, matrix: matrix, closed: true });
      }
    });

    // 2) bounding box with a coarse sampling
    var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pieces.forEach(function(pc) {
      sample(pc.node, pc.length, 48, pc.matrix).forEach(function(q) {
        minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]);
        minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]);
      });
    });
    if (!isFinite(minX)) return { subpaths: [], bbox: null };
    var maxDim = Math.max(maxX - minX, maxY - minY, 1e-6);

    // 3) dense sampling, relative to the size of the whole drawing (about one
    //    sample per canvas pixel when the drawing is fitted to the canvas)
    var subpaths = [];
    pieces.forEach(function(pc) {
      var lenRoot = pc.length * matrixScale(pc.matrix);
      var count = Math.max(24, Math.min(4000, Math.ceil(lenRoot / maxDim * 1200)));
      subpaths.push({ pts: sample(pc.node, pc.length, count, pc.matrix), closed: pc.closed });
    });
    return { subpaths: subpaths, bbox: { minX: minX, minY: minY, maxX: maxX, maxY: maxY } };
  }

  // -------------------------------------------------------------- placement

  // Computes the affine map (scale + offset) that puts the SVG on the canvas.
  // Mirrored modes place the SVG against the mirror axis.
  function computePlacement(bbox, mirror, fit, W, H, axisX, axisY) {
    var w = Math.max(bbox.maxX - bbox.minX, 1e-6);
    var h = Math.max(bbox.maxY - bbox.minY, 1e-6);
    var margin = Math.round(0.06 * Math.min(W, H));
    var avail = function(v) { return Math.max(v, 10); };

    // region [x0, x1] x [y0, y1] the shape may use, and the point of the bbox
    // (ref) that is pinned to a point on the canvas (target)
    var x0 = margin, x1 = W - margin, y0 = margin, y1 = H - margin;
    var ref = { x: (bbox.minX + bbox.maxX) / 2, y: (bbox.minY + bbox.maxY) / 2 };
    var target = { x: W / 2, y: H / 2 };
    switch (mirror) {
      case 'left':   x1 = axisX; ref.x = bbox.maxX; target.x = axisX; break;
      case 'right':  x0 = axisX; ref.x = bbox.minX; target.x = axisX; break;
      case 'top':    y1 = axisY; ref.y = bbox.maxY; target.y = axisY; break;
      case 'bottom': y0 = axisY; ref.y = bbox.minY; target.y = axisY; break;
      case 'quarter':
        x1 = axisX; y1 = axisY;
        ref.x = bbox.maxX; ref.y = bbox.maxY; target.x = axisX; target.y = axisY;
        break;
    }
    var scale = 1;
    if (fit === 'fit') scale = Math.min(avail(x1 - x0) / w, avail(y1 - y0) / h);
    // the coordinate that is not pinned to an axis is centered in the region
    // ('quarter' is pinned on both coordinates)
    if (mirror === 'left' || mirror === 'right') target.y = (y0 + y1) / 2;
    if (mirror === 'top' || mirror === 'bottom') target.x = (x0 + x1) / 2;
    return function(p) {
      return [(p[0] - ref.x) * scale + target.x, (p[1] - ref.y) * scale + target.y];
    };
  }

  var MIRROR_MASK = { none: 0, left: 1, right: 1, top: 2, bottom: 2, quarter: 3 };

  // ----------------------------------------------------------------- import

  function ensureDrawMode(callback) {
    if (Module._getManipulationMode() < 2) { callback(); return; }
    $('#buttonDraw').click();
    var tries = 0;
    (function wait() {
      if (Module._getManipulationMode() < 2 || tries++ > 40) callback();
      else setTimeout(wait, 100);
    })();
  }

  function doImport() {
    var mirror = $('#svgImportMirror').val();
    var fit = $('#svgImportFit').val();
    var inflate = $('#svgImportInflate').prop('checked');

    var W = Module._getViewportWidth(), H = Module._getViewportHeight();
    // same formula as MainWindow::setSymmetryAxisPercent
    var pctX = parseInt($('#symmetryAxisX').val(), 10), pctY = parseInt($('#symmetryAxisY').val(), 10);
    var axisX = Math.floor(pctX * (W - 1) / 100), axisY = Math.floor(pctY * (H - 1) / 100);

    var place = computePlacement(parsed.bbox, mirror, fit, W, H, axisX, axisY);
    var lines = parsed.subpaths.map(function(sp) {
      var coords = [];
      sp.pts.forEach(function(p) {
        var q = place(p);
        coords.push(q[0].toFixed(1), q[1].toFixed(1));
      });
      return (sp.closed ? '1 ' : '0 ') + coords.join(' ');
    });
    FS.writeFile('/tmp/svgstrokes.txt', lines.join('\n') + '\n');

    $('#modalDialogImportSvg').modal('hide');
    // wait for the modal to close (it pauses/resumes keyboard handling)
    setTimeout(function() {
      ensureDrawMode(function() {
        Module._setSymmetryAxisPercent(pctX, pctY);
        var created = Module._importSvgStrokes(MIRROR_MASK[mirror]);
        if (created === 0) {
          alert('No shape could be imported. Very small shapes (shorter than about 50 pixels of outline) are skipped.');
          return;
        }
        if (inflate) setTimeout(function() { $('#buttonInflateMode').click(); }, 150);
      });
    }, 300);
  }

  $('#buttonImportSvg').change(function() {
    var file = this.files[0];
    this.value = ''; // allow choosing the same file again
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function() {
      try {
        parsed = parseSvgText(reader.result);
      } catch (err) {
        alert('The SVG file could not be read: ' + err.message);
        return;
      }
      if (!parsed.subpaths.length) {
        alert('The SVG file has no filled or closed shapes that can be imported.');
        return;
      }
      $('#svgImportSummary').text(parsed.subpaths.length + ' shape(s) found. ');
      $('#modalDialogImportSvg').modal();
    };
    reader.readAsText(file);
  });

  $('#svgImportButton').click(doImport);

  // exposed for tests
  window.mmSvgImport = { parseSvgText: parseSvgText, computePlacement: computePlacement };
})();
