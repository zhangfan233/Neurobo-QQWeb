/**
 * Home page lightweight VRM 3D viewer.
 * Shows the character's VRM model if available, otherwise loads default momoko.
 * Falls back to the static avatar image if WebGL is not supported.
 *
 * Requires importmap in index.html for 'three', 'three/addons/', '@pixiv/three-vrm'.
 * Usage: call window.homeVrm.show(characterId) from app.js
 */
(function () {
  const MOMOKO_VRM = './vrm-maker/assets/momoko.vrm';

  let THREE, GLTFLoader, VRMLoaderPlugin, VRMUtils;
  let renderer, scene, camera, clock;
  let currentVrm = null;
  let initialized = false;
  let loadingCharId = null;
  let libsLoaded = false;
  let libsLoading = null;
  let modelBounds = null;

  // Drag state
  let isDragging = false;
  let lastPointerX = 0;
  let modelRotationY = Math.PI;

  function getToken() { return localStorage.getItem('app_token') || ''; }
  function getBaseUrl() {
    var env = localStorage.getItem('app_environment_type') || 'production';
    var hosts = { production: 'https://backend.neurobo.net', development: 'https://dev-backend-new.neurobo.net' };
    return hosts[env] || hosts.production;
  }

  function loadLibs() {
    if (libsLoaded) return Promise.resolve();
    if (libsLoading) return libsLoading;
    libsLoading = Promise.all([
      import('three'),
      import('three/addons/loaders/GLTFLoader.js'),
      import('@pixiv/three-vrm'),
    ]).then(function (modules) {
      THREE = modules[0];
      GLTFLoader = modules[1].GLTFLoader;
      VRMLoaderPlugin = modules[2].VRMLoaderPlugin;
      VRMUtils = modules[2].VRMUtils;
      libsLoaded = true;
      console.log('[HomeVRM] libs loaded');
    });
    return libsLoading;
  }

  function initScene(canvas) {
    renderer = new THREE.WebGLRenderer({ canvas: canvas, alpha: true, antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NoToneMapping;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(22, 1, 0.1, 100);
    camera.position.set(0, 0, 3.2);
    camera.lookAt(0, 0, 0);

    // Lighting
    scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2cc, 0.8));

    var keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
    keyLight.position.set(0.35, 5.8, 1.15);
    scene.add(keyLight);

    var fillLight = new THREE.DirectionalLight(0xe8efff, 0.4);
    fillLight.position.set(-2.4, 1.8, 1.6);
    scene.add(fillLight);

    clock = new THREE.Clock();

    // Horizontal drag to rotate
    canvas.addEventListener('pointerdown', function (e) {
      isDragging = true;
      lastPointerX = e.clientX;
      if (canvas.setPointerCapture) canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', function (e) {
      if (!isDragging || !currentVrm) return;
      var dx = e.clientX - lastPointerX;
      lastPointerX = e.clientX;
      modelRotationY += dx * 0.008;
      currentVrm.scene.rotation.y = modelRotationY;
      renderOnce();
    });
    canvas.addEventListener('pointerup', function () { isDragging = false; });
    canvas.addEventListener('pointercancel', function () { isDragging = false; });

    initialized = true;
  }

  function resize() {
    if (!renderer) return;
    var parent = renderer.domElement.parentElement;
    if (!parent) return;
    var w = parent.offsetWidth;
    var h = parent.offsetHeight;
    if (!h || h < 10) h = Math.min(window.innerWidth * 0.90, 390);
    w = Math.min(w, 430);
    h = Math.min(h, 390);
    renderer.setSize(w, h);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    fitModelToCanvas();
    renderOnce();
  }

  function updateModelBounds() {
    if (!currentVrm || !THREE) return;

    var root = currentVrm.scene;
    root.updateMatrixWorld(true);

    var box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;

    var center = new THREE.Vector3();
    var size = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(size);

    // Move the actual model center to the world origin. The camera fitting below
    // can then be calculated from real model size instead of hand-tuned offsets.
    root.position.x -= center.x;
    root.position.y -= center.y;
    root.position.z -= center.z;
    root.updateMatrixWorld(true);

    var normalizedBox = new THREE.Box3().setFromObject(root);
    normalizedBox.getSize(size);
    modelBounds = {
      size: size.clone(),
      maxDimension: Math.max(size.x, size.y, size.z),
    };
  }

  function fitModelToCanvas() {
    if (!currentVrm || !camera || !modelBounds) return;

    var size = modelBounds.size;
    var verticalFov = THREE.MathUtils.degToRad(camera.fov);
    var horizontalFov = 2 * Math.atan(Math.tan(verticalFov / 2) * camera.aspect);
    var distanceForHeight = (size.y / 2) / Math.tan(verticalFov / 2);
    var distanceForWidth = (size.x / 2) / Math.tan(horizontalFov / 2);
    var fitFill = 0.90;
    var distance = Math.max(distanceForHeight, distanceForWidth) / fitFill;

    camera.position.set(0, 0.02, distance);
    camera.lookAt(0, -0.01, 0);
    camera.near = Math.max(0.01, distance - modelBounds.maxDimension * 3);
    camera.far = distance + modelBounds.maxDimension * 3;
    camera.updateProjectionMatrix();
  }

  function renderOnce() {
    if (!renderer || !scene || !camera || document.hidden) return;
    renderer.render(scene, camera);
  }

  function resolveVrmUrl(characterId) {
    var fallback = MOMOKO_VRM + '?v=' + Date.now();
    if (!characterId) return Promise.resolve(fallback);

    var token = getToken();
    var baseUrl = getBaseUrl();
    if (!token) return Promise.resolve(fallback);

    return fetch(baseUrl + '/api/characters/' + encodeURIComponent(characterId), {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then(function (resp) {
        if (!resp.ok) return fallback;
        return resp.json();
      })
      .then(function (data) {
        if (typeof data === 'string') return data; // fallback string
        var character = data.character || data;
        var vrmModelUrl = character.vrm_model_url;
        if (!vrmModelUrl) return fallback;

        console.log('[HomeVRM] found VRM:', vrmModelUrl);
        var proxyUrl = '/proxy-s3?url=' + encodeURIComponent(vrmModelUrl);
        return fetch(proxyUrl)
          .then(function (vrmResp) {
            if (!vrmResp.ok) return fallback;
            return vrmResp.arrayBuffer();
          })
          .then(function (buf) {
            if (typeof buf === 'string') return buf; // fallback
            var blob = new Blob([buf], { type: 'model/gltf-binary' });
            console.log('[HomeVRM] loaded via proxy, size:', buf.byteLength);
            return URL.createObjectURL(blob);
          })
          .catch(function () { return fallback; });
      })
      .catch(function () { return fallback; });
  }

  function loadVrm(url) {
    return new Promise(function (resolve, reject) {
      var loader = new GLTFLoader();
      loader.register(function (parser) { return new VRMLoaderPlugin(parser); });
      loader.load(
        url,
        function (gltf) {
          var vrm = gltf.userData.vrm;
          VRMUtils.removeUnnecessaryVertices(gltf.scene);
          VRMUtils.removeUnnecessaryJoints(gltf.scene);

          if (currentVrm) {
            scene.remove(currentVrm.scene);
            if (VRMUtils && VRMUtils.deepDispose) VRMUtils.deepDispose(currentVrm.scene);
          }
          currentVrm = vrm;
          modelBounds = null;
          modelRotationY = Math.PI;
          currentVrm.scene.rotation.y = modelRotationY;
          currentVrm.scene.position.set(0, 0, 0);
          scene.add(currentVrm.scene);

          // Reset spring bones to rest pose (no bounce animation)
          if (vrm.springBoneManager) {
            vrm.springBoneManager.reset();
          }

          // Store gltf scene ref for applying switch state later
          vrm._gltfScene = gltf.scene;
          updateModelBounds();
          fitModelToCanvas();
          resolve(vrm);
        },
        undefined,
        function (err) {
          console.error('[HomeVRM] load error:', err);
          reject(err);
        }
      );
    });
  }

  // Mesh switch groups — must match vrm-maker's SWITCH_GROUPS
  var SWITCH_GROUPS = {
    clothes: [
      { meshNames: ['水手服身体'] },                        // index 0 = 水手服
      { meshNames: ['身体简易版', '身体简易版_1'] },         // index 1 = 公式服
    ],
    tail: [
      { meshNames: ['双马尾'] },                            // index 0
      { meshNames: ['另一种双马尾'] },                       // index 1
    ],
  };

  // Mouth expression names — must match vrm-maker's MOUTH_SHAPES
  var MOUTH_EXPRS = [null, 'aa', 'ih', 'ou', 'ee', 'oh', 'happy', 'angry', 'sad', 'relaxed', 'surprised'];

  function applyChibiConfig(characterId) {
    if (!currentVrm) return Promise.resolve();

    // First apply defaults: show index-0, hide others
    var gltfScene = currentVrm._gltfScene || currentVrm.scene;
    var meshByName = {};
    gltfScene.traverse(function (obj) {
      if (obj.isMesh) meshByName[obj.name] = obj;
    });

    for (var gk in SWITCH_GROUPS) {
      SWITCH_GROUPS[gk].forEach(function (variant, vi) {
        variant.meshNames.forEach(function (name) {
          if (meshByName[name]) meshByName[name].visible = (vi === 0);
        });
      });
    }

    // Fetch chibi-config to get saved switch state
    if (!characterId) return Promise.resolve();
    var token = getToken();
    var baseUrl = getBaseUrl();
    if (!token) return Promise.resolve();

    return fetch(baseUrl + '/api/characters/' + encodeURIComponent(characterId) + '/chibi-config', {
      headers: { Authorization: 'Bearer ' + token },
    })
      .then(function (resp) { return resp.ok ? resp.json() : null; })
      .then(function (data) {
        if (!data) return;
        var config = data.config;
        if (!config) return;
        var parsed = typeof config === 'string' ? JSON.parse(config) : config;
        var state = parsed.vrm_switch_state;
        if (!state) return;

        console.log('[HomeVRM] applying switch state:', state);

        // Apply variant selections
        if (state.variants) {
          for (var partKey in state.variants) {
            var idx = state.variants[partKey];
            var group = SWITCH_GROUPS[partKey];
            if (!group) continue;
            group.forEach(function (variant, vi) {
              variant.meshNames.forEach(function (name) {
                if (meshByName[name]) meshByName[name].visible = (vi === idx);
              });
            });
          }
        }

        // Apply mouth expression
        if (typeof state.mouth === 'number' && state.mouth > 0 && currentVrm.expressionManager) {
          var exprName = MOUTH_EXPRS[state.mouth];
          if (exprName) {
            // Reset all mouth expressions first
            MOUTH_EXPRS.forEach(function (e) {
              if (e) currentVrm.expressionManager.setValue(e, 0);
            });
            currentVrm.expressionManager.setValue(exprName, 1);
            currentVrm.expressionManager.update();
          }
        }
      })
      .catch(function (e) {
        console.warn('[HomeVRM] chibi-config load failed:', e);
      });
  }

  function show(characterId) {
    var canvas = document.getElementById('vrmCanvas');
    var charImg = document.getElementById('currentCharImg');
    var placeholder = document.getElementById('currentCharPlaceholder');
    if (!canvas) return;

    // Deduplicate rapid calls
    var callId = characterId || '__default__';
    if (loadingCharId === callId) return;
    loadingCharId = callId;

    loadLibs()
      .then(function () {
        // Check WebGL support
        if (!initialized) {
          var testCanvas = document.createElement('canvas');
          var gl = testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
          if (!gl) {
            console.warn('[HomeVRM] WebGL not supported');
            return Promise.reject('no-webgl');
          }
          initScene(canvas);
        }
        return resolveVrmUrl(characterId);
      })
      .then(function (vrmUrl) {
        // Check if still the current request
        if (loadingCharId !== callId) return Promise.reject('stale');
        return loadVrm(vrmUrl);
      })
      .then(function () {
        // Apply mesh visibility + expressions from chibi-config
        return applyChibiConfig(characterId);
      })
      .then(function () {
        updateModelBounds();
        fitModelToCanvas();

        // Show canvas, hide image and shadow
        canvas.style.display = 'block';
        if (charImg) charImg.style.display = 'none';
        if (placeholder) placeholder.style.display = 'none';
        canvas.parentElement.classList.add('vrm-active');

        resize();
        window.removeEventListener('resize', resize);
        window.addEventListener('resize', resize);
        renderOnce();
      })
      .catch(function (err) {
        if (err === 'stale') return;
        console.error('[HomeVRM] failed:', err);
        canvas.style.display = 'none';
        // Show fallback avatar image
        if (charImg && charImg.src) {
          charImg.style.display = 'block';
        } else if (placeholder) {
          placeholder.style.display = 'flex';
        }
      });
  }

  function hide() {
    var canvas = document.getElementById('vrmCanvas');
    if (canvas) canvas.style.display = 'none';
  }

  window.homeVrm = { show: show, hide: hide };
})();
