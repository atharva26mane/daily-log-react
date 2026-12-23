/* eslint-disable */
// @ts-nocheck
// The 3D shore on Home (Forest theme): sand, uneven waves, seven shells (one per day of the week) and a crab.
// Ported from the approved preview; three.js is loaded only when Home shows it (see ShoreScene.tsx).
// Colours match the Forest theme. The caller owns sizing (host height), reduced motion and tap handling.
import * as THREE from 'three';

export interface ShoreOpts {
  height: number;
  days: { label: string }[];
  animated: boolean;
  onPick: (i: number) => void;
  onFail: () => void;
  onError: (message: string) => void;
  /** True while something covers Home (a sheet, the welcome, a check-in): nothing is drawn. */
  covered: () => boolean;
}
export interface ShoreHandle {
  setTide: (f: number) => void;
  setMet: (met: boolean[]) => void;
  setAnimated: (v: boolean) => void;
  dispose: () => void;
}

export function mountShore(host: HTMLElement, opts: ShoreOpts): ShoreHandle | null {
  var T = THREE,
    sc = host,
    H = opts.height;
  var renderer;
  try {
    renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'high-performance' });
  } catch (e) {
    opts.onFail();
    return null;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  sc.appendChild(renderer.domElement);
  renderer.domElement.style.cssText = 'display:block;width:100%;height:100%';
  var scene = new T.Scene();
  scene.background = null;
  var cam = new T.PerspectiveCamera(38, 1, 0.1, 200);
  var hemi = new T.HemisphereLight(0xfff1d6, 0x8f7a4e, 0.85),
    sun = new T.DirectionalLight(0xffedc8, 1.05);
  sun.position.set(-5, 9, 3);
  scene.add(hemi, sun);
  var NOISE =
    'float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}float fbm(vec2 p){float a=.5,s=0.;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}';
  var U = {
    uAmp: { value: 0.3 },
    uT: { value: 0 },
    uFront: { value: 0 },
    uWet: { value: 0 },
    uHole: { value: new T.Vector3(0, 0, 0.55) },
    uHW: { value: 5 },
  };
  var sandMat = new T.ShaderMaterial({
    uniforms: U,
    vertexShader:
      'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:
      'varying vec3 vW;uniform float uT,uFront,uWet;uniform vec3 uHole;' +
      NOISE +
      'float ht(vec2 p){float r=sin(p.x*2.1+fbm(p*1.3)*5.+p.y*.9)*.5+.5;return fbm(p*3.)*.5+fbm(p*13.)*.3+r*.35+fbm(p*55.)*.15;}' +
      'void main(){vec2 p=vW.xz;float d=length(p-uHole.xy);float h=ht(p),e=.02;float dx=ht(p+vec2(e,0.))-h,dz=ht(p+vec2(0.,e))-h;' +
      'float rim=0.;vec3 n=normalize(vec3(-dx/e*.06,1.,-dz/e*.06));vec3 L=normalize(vec3(-.5,.9,.35));float df=max(dot(n,L),0.)*.75+.35;' +
      'vec3 base=mix(vec3(.95,.88,.76),vec3(.87,.77,.60),fbm(p*4.));base*=.9+.2*h21(floor(p*260.));base=mix(base,base*vec3(.82,.76,.7),smoothstep(.55,.85,fbm(p*9.)));' +
      'float wet=smoothstep(uWet-.15,uWet+.9,vW.z);vec3 col=base*df;col=mix(col,col*vec3(.8,.75,.7),wet*.75);col+=wet*pow(max(dot(reflect(-L,n),normalize(vec3(0.,1.,.8))),0.),20.)*.25;' +
      'col*=1.-rim*.45;float far=smoothstep(-14.,-4.,vW.z);col=mix(col,vec3(.82,.7,.48),far*.0);gl_FragColor=vec4(col,1.);}',
  });
  var sand = new T.Mesh(new T.PlaneGeometry(70, 70), sandMat);
  sand.rotation.x = -Math.PI / 2;
  scene.add(sand);
  var waterMat = new T.ShaderMaterial({
    uniforms: U,
    transparent: true,
    depthWrite: false,
    vertexShader:
      'varying vec3 vW;void main(){vec4 w=modelMatrix*vec4(position,1.);vW=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader:
      'varying vec3 vW;uniform float uT,uFront,uAmp;' +
      NOISE +
      'float edge(float x){float w=1.7*sin(x*.45+uT*.3);return uFront+uAmp*(.55*sin(x*.9+uT*.6+w)+.3*sin(x*2.1-uT*1.0+w*.5)+.15*sin(x*4.3+uT*1.6))+.22*sin(x*.35+uT*.25+1.);}' +
      'void main(){float d=vW.z-edge(vW.x);float a=smoothstep(-.02,.05,d);if(a<=0.&&d<-.3)discard;vec2 p=vW.xz;' +
      'vec3 shal=vec3(.58,.82,.76),deep=vec3(.16,.50,.62);vec3 col=mix(shal,deep,smoothstep(0.,4.,d));col+=.05*(fbm(p*3.+uT*.2)-.5);' +
      'float al=mix(.35,.93,smoothstep(0.,2.2,d))*a;' +
      'float foam=(1.-smoothstep(0.,.3,d))*(.65+.45*vn(p*14.+uT*.5))*smoothstep(-.12,.0,d)+.5*(1.-smoothstep(-.12,.0,abs(d+.04)))*.0;' +
      'float lines=smoothstep(.9,1.,sin(d*7.-uT*.7+vn(p*3.)*3.))*smoothstep(0.,.5,d)*(1.-smoothstep(1.2,2.2,d))*.5;' +
      'float lace=smoothstep(.55,.7,vn(p*22.+uT*.3))*(1.-smoothstep(0.,.9,d))*.5*smoothstep(-.1,.02,d);' +
      'float gl=smoothstep(.86,.95,vn(p*26.+vec2(uT*.7,0.)))*.3*smoothstep(.2,1.,d);' +
      'col=mix(col,vec3(1.),clamp(foam+lines+lace+gl,0.,1.));al=max(al,clamp(foam+lace*.8,0.,1.)*smoothstep(-.12,-.02,d));gl_FragColor=vec4(col,al);}',
  });
  var water = new T.Mesh(new T.PlaneGeometry(70, 70), waterMat);
  water.rotation.x = -Math.PI / 2;
  water.position.y = 0.03;
  water.renderOrder = 3;
  scene.add(water);

  /* shadow blob */
  var sc2 = document.createElement('canvas');
  sc2.width = sc2.height = 64;
  var g2 = sc2.getContext('2d'),
    gr = g2.createRadialGradient(32, 32, 2, 32, 32, 32);
  gr.addColorStop(0, 'rgba(90,60,25,.5)');
  gr.addColorStop(1, 'rgba(90,60,25,0)');
  g2.fillStyle = gr;
  g2.fillRect(0, 0, 64, 64);
  var shTex = new T.CanvasTexture(sc2);
  function blob(w, c) {
    var m = new T.Mesh(
      new T.PlaneGeometry(w, w),
      new T.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, color: c || 0xffffff }),
    );
    m.rotation.x = -Math.PI / 2;
    m.position.y = 0.012;
    m.renderOrder = 1;
    return m;
  }
  /* realistic 3D shells and crab, colours from the Forest theme (cream, driftwood, terracotta against the green) */
  function noiseTex() {
    var c = document.createElement('canvas');
    c.width = c.height = 128;
    var x = c.getContext('2d'),
      d = x.createImageData(128, 128);
    for (var i = 0; i < 128 * 128; i++) {
      var v = 110 + Math.random() * 90;
      d.data[i * 4] = d.data[i * 4 + 1] = d.data[i * 4 + 2] = v;
      d.data[i * 4 + 3] = 255;
    }
    x.putImageData(d, 0, 0);
    var t = new T.CanvasTexture(c);
    t.wrapS = t.wrapT = T.RepeatWrapping;
    t.repeat.set(3, 3);
    return t;
  }
  var bump = noiseTex();
  function mat(c, r, bs, vc) {
    return new T.MeshStandardMaterial({
      color: c,
      roughness: r == null ? 0.55 : r,
      metalness: 0.04,
      bumpMap: bump,
      bumpScale: bs == null ? 0.5 : bs,
      vertexColors: !!vc,
      side: T.DoubleSide,
      transparent: true,
    });
  }
  function shellGeo() {
    var nu = 26,
      nv = 70,
      pos = [],
      col = [],
      idx = [],
      c = new T.Color(),
      cl = new T.Color(0xf0dcc0),
      cd = new T.Color(0xb9764f),
      ch = new T.Color(0x8d6445),
      cp = new T.Color(0xe9b9a0);
    for (var i = 0; i <= nu; i++)
      for (var j = 0; j <= nv; j++) {
        var u = i / nu,
          v = (j / nv) * 2 - 1,
          ang = v * 1.12,
          ph = ((v + 1) / 2) * 13 * Math.PI,
          rib = Math.abs(Math.sin(ph)),
          sc = 1 + 0.07 * rib * Math.max(0, (u - 0.85) / 0.15),
          R = 0.78 * u * sc;
        var x = R * Math.sin(ang),
          z = -R * Math.cos(ang),
          y =
            0.24 * Math.pow(u, 0.7) * (1 - 0.45 * v * v) * (1 - 0.25 * u) +
            rib * 0.05 * Math.pow(u, 0.9) +
            0.011 * Math.sin(u * 40) * u +
            0.025;
        pos.push(x, y, z);
        c.copy(cl);
        var st = rib > 0.55 ? 0 : 1;
        c.lerp(cp, Math.min(1, u * 0.9) * 0.5);
        if (st) c.lerp(cd, 0.62 * Math.min(1, u * 1.3));
        c.lerp(ch, Math.max(0, 0.35 - u) * 1.6);
        c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.03);
        col.push(c.r, c.g, c.b);
      }
    for (i = 0; i < nu; i++)
      for (j = 0; j < nv; j++) {
        var a0 = i * (nv + 1) + j,
          b0 = a0 + 1,
          c0 = a0 + nv + 1,
          d0 = c0 + 1;
        idx.push(a0, c0, b0, b0, c0, d0);
      }
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  }
  var SG = shellGeo(),
    days = opts.days.map(function (d) {
      return d.label;
    }),
    shells = [];
  function earGeo(s) {
    var p = [
        0,
        0.04,
        0,
        s * 0.42,
        0.035,
        0.02,
        s * 0.34,
        0.07,
        -0.17,
        0,
        0.04,
        0,
        s * 0.34,
        0.07,
        -0.17,
        s * 0.12,
        0.08,
        -0.2,
      ],
      c = [],
      k = new T.Color(0xc9976f);
    for (var i = 0; i < 6; i++) c.push(k.r, k.g, k.b);
    var g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(p, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(c, 3));
    g.computeVertexNormals();
    return g;
  }
  function label(txt) {
    var c = document.createElement('canvas');
    c.width = 128;
    c.height = 48;
    var x = c.getContext('2d');
    x.font = '700 30px system-ui';
    x.textAlign = 'center';
    x.fillStyle = '#fefae0';
    x.strokeStyle = 'rgba(64,81,59,.95)';
    x.lineWidth = 7;
    x.strokeText(txt, 64, 34);
    x.fillText(txt, 64, 34);
    var s = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c), transparent: true, depthTest: false }));
    s.scale.set(1.0, 0.38, 1);
    s.renderOrder = 9;
    return s;
  }
  days.forEach(function (d, i) {
    var g = new T.Group(),
      lean = new T.Group(),
      m = new T.Mesh(SG, mat(0xffffff, 0.42, 0.35, true));
    m.userData.i = i;
    var e1 = new T.Mesh(earGeo(1), mat(0xffffff, 0.5, 0.3, true)),
      e2 = new T.Mesh(earGeo(-1), mat(0xffffff, 0.5, 0.3, true));
    lean.add(m, e1, e2);
    lean.rotation.y = (i % 2 ? 1 : -1) * 0.5 + (i - 3) * 0.12;
    lean.rotation.x = -0.05;
    var b = blob(1.4);
    b.position.set(0.05, 0.012, -0.2);
    var l = label(d);
    l.position.set(0, 0.2, 0.5);
    g.add(b, lean, l);
    g.userData = { cap: 1, m: m, e: [e1, e2], lean: lean, b: b, l: l };
    scene.add(g);
    shells.push(g);
  });
  /* crab */
  var CR = 0xc4603a,
    crab = new T.Group(),
    cmat = mat(0xffffff, 0.5, 0.7, true),
    limb = mat(0xc9633d, 0.5, 0.5),
    dmat = mat(0xa84a29, 0.5, 0.6),
    lmat = mat(0xd2714a, 0.5, 0.5),
    legs = [],
    arms = [],
    eyes = [];
  var bodyG = new T.SphereGeometry(0.5, 56, 36),
    bp = bodyG.attributes.position,
    bc = [],
    cc = new T.Color();
  for (var vi = 0; vi < bp.count; vi++) {
    var px = bp.getX(vi),
      py = bp.getY(vi),
      pz = bp.getZ(vi);
    var nn = Math.sin(px * 11) * Math.sin(pz * 9 + px * 3) * 0.012 + Math.sin(px * 23 + pz * 17) * 0.005;
    var f = Math.max(0, py) * 0;
    bp.setXYZ(vi, px * (1.38 + nn), py * (0.5 + nn * 2), pz * (1.0 + nn));
    var h = py + 0.5;
    cc.set(0xa84a29).lerp(new T.Color(0xdb7c52), Math.min(1, Math.abs(px) * 1.2 + (py < 0 ? 0.5 : 0)));
    cc.lerp(new T.Color(0xf0b48d), Math.max(0, 0.3 - py) * 1.4);
    bc.push(cc.r, cc.g, cc.b);
  }
  bodyG.setAttribute('color', new T.Float32BufferAttribute(bc, 3));
  bodyG.computeVertexNormals();
  var body = new T.Mesh(bodyG, cmat);
  body.position.y = 0.3;
  crab.add(body);
  var hump = new T.Mesh(new T.SphereGeometry(0.34, 32, 20), dmat);
  hump.scale.set(1.2, 0.34, 0.8);
  hump.position.set(0, 0.5, -0.02);
  crab.add(hump);
  [-1, 1].forEach(function (sd) {
    var t = new T.Mesh(new T.ConeGeometry(0.045, 0.13, 8), dmat);
    t.position.set(sd * 0.12, 0.5, 0.43);
    t.rotation.x = 1.2;
    crab.add(t);
  });
  function seg(len, r1, r2, m, side) {
    var cy = new T.Mesh(new T.CylinderGeometry(r2, r1, len, 12), m);
    cy.rotation.z = (-side * Math.PI) / 2;
    cy.position.x = (side * len) / 2;
    return cy;
  }
  function ball(r, m) {
    return new T.Mesh(new T.SphereGeometry(r, 14, 10), m);
  }
  [-1, 1].forEach(function (sd) {
    for (var k = 0; k < 4; k++) {
      var P = new T.Group();
      P.position.set(sd * 0.56, 0.3, -0.28 + k * 0.2);
      var baseY = -sd * (k - 1.5) * 0.24,
        baseZ = sd * (0.5 - k * 0.04);
      P.rotation.set(0, baseY, baseZ);
      var s1 = seg(0.42, 0.04, 0.03, lmat, sd);
      P.add(s1);
      var kn = new T.Group();
      kn.position.set(sd * 0.42, 0, 0);
      kn.rotation.z = -sd * 1.85;
      kn.add(ball(0.045, dmat), seg(0.52, 0.03, 0.014, limb, sd));
      var tip = new T.Mesh(new T.ConeGeometry(0.018, 0.07, 8), dmat);
      tip.rotation.z = (-sd * Math.PI) / 2;
      tip.position.x = sd * 0.55;
      kn.add(tip);
      P.add(kn, ball(0.05, dmat));
      P.userData = { s: sd, k: k, bz: baseZ, by: baseY };
      crab.add(P);
      legs.push(P);
    }
    var A = new T.Group();
    A.position.set(sd * 0.58, 0.36, 0.28);
    A.rotation.z = sd * 0.35;
    var u1 = seg(0.34, 0.05, 0.04, lmat, sd);
    A.add(u1, ball(0.055, dmat));
    var el = new T.Group();
    el.position.set(sd * 0.34, 0, 0);
    el.rotation.y = -sd * 1.25;
    var u2 = seg(0.3, 0.045, 0.038, limb, sd);
    el.add(ball(0.05, dmat), u2);
    var cw = new T.Group();
    cw.position.set(sd * 0.32, 0, 0);
    var palm = ball(0.17, limb);
    palm.scale.set(1.15, 0.85, 1.0);
    palm.position.x = sd * 0.1;
    cw.add(palm);
    var f1 = new T.Group(),
      f2 = new T.Group();
    [f1, f2].forEach(function (f, q) {
      f.position.set(sd * 0.2, 0, (q ? -1 : 1) * 0.05);
      var fc = new T.Mesh(new T.ConeGeometry(0.065, 0.3, 10), limb);
      fc.rotation.z = (-sd * Math.PI) / 2;
      fc.position.x = sd * 0.15;
      fc.scale.set(1, 1, 0.7);
      f.add(fc);
      cw.add(f);
    });
    el.add(cw);
    A.add(el);
    A.userData = { s: sd, f1: f1, f2: f2, el: el };
    crab.add(A);
    arms.push(A);
    var E = new T.Group();
    E.position.set(sd * 0.2, 0.5, 0.4);
    E.rotation.z = -sd * 0.22;
    var st = new T.Mesh(new T.CylinderGeometry(0.025, 0.032, 0.2, 10), dmat);
    st.position.y = 0.1;
    var eb = new T.Mesh(
      new T.SphereGeometry(0.08, 20, 14),
      new T.MeshStandardMaterial({ color: 0x151515, roughness: 0.1, metalness: 0.3 }),
    );
    eb.position.y = 0.22;
    var hl = new T.Mesh(new T.SphereGeometry(0.02, 8, 6), new T.MeshBasicMaterial({ color: 0xffffff }));
    hl.position.set(-0.025, 0.25, 0.05);
    E.add(st, eb, hl);
    crab.add(E);
    eyes.push(E);
  });
  crab.scale.setScalar(0.72);
  crab.visible = false;
  scene.add(crab);
  var cshadow = blob(1.7);
  scene.add(cshadow);
  var ex = label('!');
  ex.scale.set(0.5, 0.5, 1);
  ex.visible = false;
  scene.add(ex);
  /* digging: sand thrown up and a disturbed patch */
  var dig = blob(1.8, 0x8a6a3a);
  dig.material.opacity = 0;
  scene.add(dig);
  var sp = [];
  for (var q = 0; q < 26; q++) {
    var pm2 = new T.Mesh(
      new T.SphereGeometry(0.07 + Math.random() * 0.05, 8, 6),
      new T.MeshBasicMaterial({ color: q % 3 ? 0xe0cba2 : 0xb89a68 }),
    );
    pm2.visible = false;
    pm2.userData = {
      a: Math.random() * Math.PI * 2,
      v: 0.6 + Math.random() * 1.4,
      u: 1.2 + Math.random() * 1.6,
      d: Math.random() * 0.25,
    };
    scene.add(pm2);
    sp.push(pm2);
  }
  /* picking */
  var ray = new T.Raycaster(),
    pm = new T.Vector2();
  renderer.domElement.addEventListener('pointerup', function (e) {
    var r = renderer.domElement.getBoundingClientRect();
    pm.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(pm, cam);
    var hit = ray.intersectObjects(
      shells.map(function (s) {
        return s.userData.m;
      }),
      false,
    )[0];
    if (hit && hit.object.material.opacity > 0.3) {
      opts.onPick(hit.object.userData.i);
    }
  });

  /* layout */
  var tilt = (55 * Math.PI) / 180,
    halfW = 5,
    zTop = -4,
    zBot = 4,
    hx = 3,
    hz = 0,
    ox = 1.2,
    oz = 0,
    zRest = 3,
    zRest0 = 3,
    zTide = 2.6,
    zFar = -3.2,
    pos = [];
  function zAt(ny) {
    ray.setFromCamera(new T.Vector2(0, ny), cam);
    var p = new T.Vector3();
    ray.ray.intersectPlane(new T.Plane(new T.Vector3(0, 1, 0), 0), p);
    return p.z;
  }
  function layout() {
    var w = sc.clientWidth || 360;
    renderer.setSize(w, H);
    sc.style.height = H + 'px';
    var asp = w / H;
    cam.aspect = asp;
    var vf = (cam.fov * Math.PI) / 180,
      dist = (halfW / (Math.tan(vf / 2) * asp)) * 1.0;
    cam.position.set(0, dist * Math.sin(tilt), dist * Math.cos(tilt));
    cam.lookAt(0, 0, 0);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    zTop = zAt(0.97);
    zBot = zAt(-0.97);
    var zs = function (v) {
      return zTop + (zBot - zTop) * v;
    };
    zRest0 = zs(0.94);
    zTide = zs(0.86);
    zFar = zs(0.02);
    dirty = true;
    var X = [-0.82, -0.52, -0.2, 0.12, 0.42, 0.7, 0.92],
      V = [0.5, 0.58, 0.46, 0.56, 0.6, 0.48, 0.57];
    shells.forEach(function (g, i) {
      g.position.set(X[i] * halfW * 0.95, 0, zs(V[i]));
    });
    hx = halfW * 0.62;
    hz = zs(0.8);
    ox = halfW * 0.25;
    oz = zs(0.84);
    U.uHole.value.set(0, 0, 0);
    U.uHW.value = halfW;
  }
  function setSize(h) {
    H = h;
    layout();
  }
  layout();
  var ro = new ResizeObserver(layout);
  ro.observe(sc);

  function ez(x) {
    x = Math.max(0, Math.min(1, x));
    return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
  }
  var C = 15;
  function Lv(p) {
    if (p < 1.5) return 1;
    if (p < 4) return 1 - ez((p - 1.5) / 2.5);
    if (p < 11.2) return 0;
    if (p < 13.4) return ez((p - 11.2) / 2.2);
    return 1;
  }
  function edgeAt(x, t) {
    var w = 1.7 * Math.sin(x * 0.45 + t * 0.3);
    return (
      U.uFront.value +
      U.uAmp.value *
        (0.55 * Math.sin(x * 0.9 + t * 0.6 + w) +
          0.3 * Math.sin(x * 2.1 - t * 1 + w * 0.5) +
          0.15 * Math.sin(x * 4.3 + t * 1.6)) +
      0.22 * Math.sin(x * 0.35 + t * 0.25 + 1)
    );
  }
  var raf = 0,
    dead = false,
    onscreen = true,
    dirty = true,
    tide = 0,
    tideNow = 0,
    anim = opts.animated,
    t0 = performance.now(),
    last = t0,
    wet = zFar;
  function lerp(a, b, k) {
    return a + (b - a) * k;
  }
  function frame(now) {
    if (dead) return;
    try {
      frame2(now);
    } catch (e) {
      dead = true;
      opts.onError(String((e && e.message) || e).slice(0, 120));
    }
  }
  function frame2(now) {
    raf = requestAnimationFrame(frame);
    // 30 pictures a second is enough for slow waves, and half the battery of 60
    if (now - last < 30 && !dirty) return;
    if (!onscreen || document.hidden || opts.covered()) {
      last = now;
      return;
    }
    if (!anim && !dirty) {
      last = now;
      return;
    }
    dirty = false;
    var t = anim ? (now - t0) / 1000 : 20,
      dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    tideNow += (tide - tideNow) * Math.min(1, dt * 1.5);
    zRest = zRest0 + (zTide - zRest0) * tideNow;
    var p = anim ? t % C : 13.8;
    var front = zRest + (zFar - zRest) * Lv(p);
    U.uFront.value = front;
    U.uAmp.value = 0.3 + 0.85 * Math.sin(Math.PI * Lv(p));
    U.uT.value = t;
    wet = Math.min(wet, front);
    wet += (zRest - wet) * Math.min(1, dt * 0.13);
    U.uWet.value = wet;
    shells.forEach(function (g, i) {
      var u = g.userData,
        rise = ez((p - (3 + i * 0.4)) / 0.8);
      if (p >= 13.4) rise = 1;
      if (p < 3) rise = 0;
      var cover = Math.max(0, Math.min(1, (g.position.z - edgeAt(g.position.x, t)) / 0.35 + 0.5));
      var vis = rise * (1 - cover);
      g.visible = vis > 0.01;
      var o = Math.min(1, vis * 1.5) * u.cap;
      u.m.material.opacity = o;
      u.e[0].material.opacity = o;
      u.e[1].material.opacity = o;
      u.lean.position.y = -0.55 * (1 - rise);
      u.lean.scale.setScalar((0.6 + 0.4 * rise) * 0.68);
      u.b.material.opacity = vis * 0.8;
      u.l.material.opacity = Math.max(0, vis * 1.3 - 0.3);
    });
    /* crab: digs up out of the plain sand, dances, then digs back down when the wave comes */
    var x = hx,
      z = hz,
      y = -1.1,
      sway = 0,
      swing = 0,
      up = 0,
      scared = false,
      vis = false,
      jump = 0;
    if (p >= 4.8 && p < 5.8) {
      vis = true;
      y = lerp(-1.1, 0, ez((p - 4.8) / 1));
      sway = Math.sin(t * 20) * 0.08;
      up = 0.4;
    } else if (p >= 5.8 && p < 7) {
      vis = true;
      var k = ez((p - 5.8) / 1.2);
      x = lerp(hx, ox, k);
      z = lerp(hz, oz, k);
      y = 0;
      swing = 1;
    } else if (p >= 7 && p < 9.5) {
      vis = true;
      var q = p - 7;
      x = ox + Math.sin(q * 2.2) * 0.45;
      z = oz;
      y = Math.abs(Math.sin(q * 6.5)) * 0.16;
      sway = Math.sin(q * 3.2) * 0.22;
      up = 1;
    } else if (p >= 9.5 && p < 10.2) {
      vis = true;
      scared = true;
      var q2 = p - 9.5;
      x = ox + Math.sin(q2 * 45) * 0.03;
      z = oz;
      y = Math.abs(Math.sin(q2 * 4.5)) * 0.55;
      up = 1.6;
      sway = Math.sin(q2 * 30) * 0.1;
    } else if (p >= 10.2 && p < 11.3) {
      vis = true;
      scared = true;
      var k3 = ez((p - 10.2) / 1.05);
      x = lerp(ox, hx, k3);
      z = lerp(oz, hz, k3);
      y = 0;
      swing = 1.6;
      up = 1.2;
    } else if (p >= 11.3 && p < 12.2) {
      vis = true;
      x = hx;
      z = hz;
      y = lerp(0, -1.1, ez((p - 11.3) / 0.9));
      up = 0.4;
      sway = Math.sin(t * 22) * 0.08;
    }
    crab.visible = vis;
    if (vis) {
      crab.position.set(x, y, z);
      crab.rotation.z = sway * 0.5;
      crab.rotation.y = sway * 0.8;
      cshadow.position.set(x, 0.014, z + 0.05);
      cshadow.material.opacity = Math.max(0, Math.min(1, (y + 0.7) / 0.7));
      legs.forEach(function (P) {
        var d = P.userData,
          ph = Math.sin(t * 16 + d.k * 1.7 + (d.s > 0 ? 0 : Math.PI));
        P.rotation.y = d.by + ph * 0.22 * swing;
        P.rotation.z = d.bz + Math.max(0, ph) * 0.18 * swing;
      });
      arms.forEach(function (A) {
        var d = A.userData,
          lift = up ? (0.35 + 0.55 * Math.sin(t * 8 + (d.s > 0 ? 0 : 2))) * Math.min(up, 1.5) : 0;
        A.rotation.z = d.s * (0.35 + lift * 0.8);
        d.el.rotation.y = -d.s * (1.25 - lift * 0.4);
        var op = up ? (0.5 + 0.5 * Math.sin(t * 12 + (d.s > 0 ? 1 : 0))) * 0.35 : 0;
        d.f1.rotation.y = op;
        d.f2.rotation.y = -op;
      });
      eyes.forEach(function (E) {
        E.scale.set(scared ? 1.25 : 1, scared ? 1.5 : 1, scared ? 1.25 : 1);
      });
      ex.visible = scared && p < 10.3;
      ex.position.set(x, 1.9 + y, z);
    } else cshadow.material.opacity = 0;
    /* dig: sand thrown up and a disturbed patch */
    function bump(v, a, b, c, d) {
      return v < a || v > d ? 0 : v < b ? (v - a) / (b - a) : v < c ? 1 : (d - v) / (d - c);
    }
    dig.position.set(hx, 0.013, hz);
    dig.material.opacity = 0.7 * Math.max(bump(p, 4.7, 5.2, 6.6, 8.6), bump(p, 11.2, 11.7, 13.2, 14.9));
    sp.forEach(function (m, i) {
      var d = m.userData,
        tt = p - 4.8 - d.d,
        tt2 = p - 11.3 - d.d,
        e = tt >= 0 && tt < 1.5 ? tt : tt2 >= 0 && tt2 < 1.5 ? tt2 : -1;
      if (e < 0) {
        m.visible = false;
        return;
      }
      var yy = d.u * e * 0.9 - 2.3 * e * e;
      if (yy < 0) {
        m.visible = false;
        return;
      }
      m.visible = true;
      m.position.set(hx + Math.cos(d.a) * d.v * e * 0.9, yy, hz + Math.sin(d.a) * d.v * e * 0.6);
    });
    renderer.render(scene, cam);
  }
  raf = requestAnimationFrame(frame);
  var io = new IntersectionObserver(function (es) {
    onscreen = es[0].isIntersecting;
    dirty = true;
  });
  io.observe(sc);
  return {
    setTide: function (f) {
      tide = Math.max(0, Math.min(1, f));
      if (!anim) {
        tideNow = tide;
        dirty = true;
      }
    },
    setMet: function (a) {
      shells.forEach(function (g, i) {
        g.userData.cap = a[i] ? 1 : 0.5;
      });
      dirty = true;
    },
    setAnimated: function (v) {
      if (v && !anim) t0 = performance.now();
      anim = v;
      dirty = true;
    },
    dispose: function () {
      dead = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      io.disconnect();
      scene.traverse(function (o) {
        if (o.geometry) o.geometry.dispose();
        var m = o.material;
        if (m) {
          (Array.isArray(m) ? m : [m]).forEach(function (x) {
            if (x.map) x.map.dispose();
            x.dispose();
          });
        }
      });
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode) renderer.domElement.parentNode.removeChild(renderer.domElement);
    },
  };
}
