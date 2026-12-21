/* A thin layer over three.js shared by the 3D games: one call sets up a lit scene that resizes with its holder. */
window.K3 = (function () {
  'use strict';
  var T = window.THREE;
  function create(holder, o) {
    o = o || {};
    var ratio = o.ratio || 0.66, renderer = new T.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    var cv = renderer.domElement; cv.style.cssText = 'width:100%;display:block;border-radius:4px;touch-action:' + (o.touch || 'none'); holder.innerHTML = ''; holder.appendChild(cv);
    if (o.label) { cv.setAttribute('role', 'img'); cv.setAttribute('aria-label', o.label); }
    var scene = new T.Scene(), camera = new T.PerspectiveCamera(o.fov || 40, 1 / ratio, o.near || 1, o.far || 6000);
    scene.add(new T.HemisphereLight(0xf3ead8, 0x1a1815, o.ambient == null ? 0.52 : o.ambient));
    var sun = new T.DirectionalLight(0xffffff, o.sun == null ? 0.6 : o.sun), s = o.shadow || 500, lp = o.light || [-0.5, 1, 0.45];
    sun.position.set(lp[0] * s * 2, lp[1] * s * 2, lp[2] * s * 2); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536);
    sun.shadow.camera.left = -s; sun.shadow.camera.right = s; sun.shadow.camera.top = s; sun.shadow.camera.bottom = -s; sun.shadow.camera.near = 1; sun.shadow.camera.far = s * 6; sun.shadow.bias = -0.0006;
    scene.add(sun);
    var ray = new T.Raycaster(), ptr = new T.Vector2(), plane = new T.Plane(new T.Vector3(0, 1, 0), 0), stopLoop = null, ro = null;
    function size() { var w = holder.clientWidth || 600, h = Math.round(w * ratio); renderer.setSize(w, h, false); cv.style.height = h + 'px'; camera.aspect = w / h; camera.updateProjectionMatrix(); }
    function aim(e) { var r = cv.getBoundingClientRect(); ptr.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ptr, camera); }
    size();
    if (window.ResizeObserver) { ro = new ResizeObserver(size); ro.observe(holder); } else window.addEventListener('resize', size);
    var view = {
      T: T, scene: scene, camera: camera, renderer: renderer, canvas: cv, sun: sun,
      ground: function (e, y) { aim(e); plane.constant = -(y || 0); var p = new T.Vector3(); return ray.ray.intersectPlane(plane, p) ? p : null; },
      hit: function (e, objs) { aim(e); var h = ray.intersectObjects(objs, true); return h.length ? h[0] : null; },
      render: function () { renderer.render(scene, camera); },
      start: function (fn) { view.stop(); stopLoop = window.U.loop(function (t, dt) { if (fn) fn(t, dt); renderer.render(scene, camera); }); },
      stop: function () { if (stopLoop) stopLoop(); stopLoop = null; },
      dispose: function () { view.stop(); if (ro) ro.disconnect(); renderer.dispose(); if (cv.parentNode) cv.parentNode.removeChild(cv); }
    };
    return view;
  }
  /* A text label that always faces the camera. */
  function label(text, o) {
    o = o || {};
    var c = document.createElement('canvas'), px = 128, g = c.getContext('2d'); c.width = c.height = px;
    if (o.bg) { g.fillStyle = o.bg; g.beginPath(); g.arc(px / 2, px / 2, px / 2 - 6, 0, 7); g.fill(); if (o.ring) { g.strokeStyle = o.ring; g.lineWidth = 6; g.stroke(); } }
    g.fillStyle = o.fg || '#f3ead8'; g.font = '700 ' + (o.font || 64) + 'px "Instrument Sans", system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, px / 2, px / 2 + 4);
    var tex = new T.CanvasTexture(c); tex.anisotropy = 4;
    var sp = new T.Sprite(new T.SpriteMaterial({ map: tex, transparent: true, opacity: o.opacity == null ? 1 : o.opacity, depthWrite: false })); sp.scale.set(o.size || 30, o.size || 30, 1); return sp;
  }
  /* Drag to look around, wheel or pinch to zoom, and a tap callback for anything that is not a drag. */
  function orbit(view, o) {
    var az = o.az || 0, pol = o.pol || 0.9, rad = o.radius, minR = o.minR || o.radius * 0.55, maxR = o.maxR || o.radius * 1.8, tgt = new T.Vector3().fromArray(o.target || [0, 0, 0]), down = null, moved = 0, cv = view.canvas;
    function place() { view.camera.position.set(tgt.x + rad * Math.sin(pol) * Math.sin(az), tgt.y + rad * Math.cos(pol), tgt.z + rad * Math.sin(pol) * Math.cos(az)); view.camera.lookAt(tgt); }
    function pd(e) { down = [e.clientX, e.clientY]; moved = 0; cv.setPointerCapture(e.pointerId); }
    function pm(e) { if (!down) { if (o.onHover) o.onHover(e); return; } var dx = e.clientX - down[0], dy = e.clientY - down[1]; moved += Math.abs(dx) + Math.abs(dy); if (moved > 6) { az -= dx * 0.008; pol = Math.max(o.minPol || 0.25, Math.min(o.maxPol || 1.35, pol - dy * 0.006)); place(); } down = [e.clientX, e.clientY]; }
    function pu(e) { if (down && moved <= 6 && o.onTap) o.onTap(e); down = null; }
    function wh(e) { e.preventDefault(); rad = Math.max(minR, Math.min(maxR, rad * (1 + Math.sign(e.deltaY) * 0.08))); place(); }
    cv.addEventListener('pointerdown', pd); cv.addEventListener('pointermove', pm); cv.addEventListener('pointerup', pu); cv.addEventListener('pointercancel', function () { down = null; });
    if (o.zoom !== false) cv.addEventListener('wheel', wh, { passive: false });
    cv.style.cursor = 'grab'; place(); return { place: place };
  }
  function mat(color, extra) { var m = new T.MeshStandardMaterial({ color: color, roughness: 0.75, metalness: 0.05 }); if (extra) for (var k in extra) m[k] = extra[k]; return m; }
  function mesh(geo, material, shadow) { var m = new T.Mesh(geo, material); if (shadow !== false) { m.castShadow = true; m.receiveShadow = true; } return m; }
  /* A simple athlete about `h` units tall. step(t, moving 0..1) swings the limbs; swing() throws the right arm for a hit. */
  function person(color, accent, h) {
    var k = (h || 60) / 60, g = new T.Group(), skin = mat(color, { roughness: 0.6 }), kit = mat(accent || color, { roughness: 0.7 }), hitT = 0;
    function limb(r, len, m, x, y) { var pivot = new T.Group(), part = mesh(new T.CapsuleGeometry(r * k, len * k, 6, 12), m); part.position.y = -(len / 2 + r * 0.4) * k; pivot.add(part); pivot.position.set(x * k, y * k, 0); g.add(pivot); return pivot; }
    var legL = limb(3.1, 19, skin, -4, 26), legR = limb(3.1, 19, skin, 4, 26), armL = limb(2.3, 15, skin, -10.2, 45), armR = limb(2.3, 15, skin, 10.2, 45);
    var shorts = mesh(new T.CylinderGeometry(7 * k, 7.6 * k, 8 * k, 16), kit); shorts.position.y = 26 * k; g.add(shorts);
    var torso = mesh(new T.CylinderGeometry(8.6 * k, 6.2 * k, 17 * k, 18), kit); torso.position.y = 38.5 * k; g.add(torso);
    var head = mesh(new T.SphereGeometry(6.3 * k, 22, 16), skin); head.position.y = 54.5 * k; g.add(head);
    g.step = function (t, m, dt) {
      var s = Math.sin(t * 13) * 0.75 * m; legL.rotation.x = s; legR.rotation.x = -s; armL.rotation.x = -s * 0.8; armL.rotation.z = -0.12;
      hitT = Math.max(0, hitT - (dt || 0.016) * 3.2);
      armR.rotation.x = hitT > 0 ? -2.7 * Math.sin(hitT * Math.PI) - 0.2 : s * 0.8; armR.rotation.z = 0.12;
      torso.rotation.x = 0.1 * m; g.position.y = Math.abs(Math.sin(t * 13)) * 2.2 * k * m;
    };
    g.swing = function () { hitT = 1; };
    g.armR = armR;
    return g;
  }
  return { create: create, label: label, orbit: orbit, mat: mat, mesh: mesh, person: person };
})();
