import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import {
  VRMLoaderPlugin,
  VRMUtils,
} from '@pixiv/three-vrm';

const canvas = document.querySelector('#vrm-canvas');
const canvasWrap = document.querySelector('#canvasWrap');

const renderer = new THREE.WebGLRenderer({
  canvas,
  alpha: true,
  antialias: true,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.toneMapping = THREE.NoToneMapping;

const scene = new THREE.Scene();

const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 100);
camera.position.set(0, 1.18, 4.1);

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.enablePan = false;
controls.enableZoom = false;
controls.enableRotate = false;
controls.target.set(0, 1.0, 0);

const hemiLight = new THREE.HemisphereLight(0xffffff, 0xb8c2cc, 0.8);
scene.add(hemiLight);

const keyLight = new THREE.DirectionalLight(0xffffff, 2.0);
keyLight.position.set(0.35, 5.8, 1.15);
keyLight.castShadow = true;
keyLight.shadow.mapSize.set(2048, 2048);
keyLight.shadow.camera.near = 0.1;
keyLight.shadow.camera.far = 10;
keyLight.shadow.camera.left = -3;
keyLight.shadow.camera.right = 3;
keyLight.shadow.camera.top = 4;
keyLight.shadow.camera.bottom = -3;
scene.add(keyLight);

const topLight = new THREE.SpotLight(0xffffff, 1.0, 7, Math.PI / 4.8, 0.58, 1.2);
topLight.position.set(0, 4.8, 0.35);
topLight.target.position.set(0, 0.85, 0);
topLight.castShadow = true;
topLight.shadow.mapSize.set(2048, 2048);
scene.add(topLight);
scene.add(topLight.target);

const fillLight = new THREE.DirectionalLight(0xe8efff, 0.4);
fillLight.position.set(-2.4, 1.8, 1.6);
scene.add(fillLight);

// Floor/platform removed

const clock = new THREE.Clock();
let currentVrm = null;
let isDragging = false;
let lastPointerX = 0;
let modelRotationY = Math.PI;

init();

async function init() {
  resize();
  window.addEventListener('resize', resize);
  setupHorizontalDrag();

  // Try loading the character's existing VRM from backend first
  const vrmUrl = await resolveVrmUrl();
  await loadVrm(vrmUrl);

  // Check if loaded model has new meshes; if not, reload with local model
  const fallback = './assets/momoko.vrm?v=' + Date.now();
  if (vrmUrl !== fallback && !window._vrmHasNewMeshes) {
    console.log('[VRM] backend model is outdated (missing new meshes), reloading local model');
    await loadVrm(fallback);
  }

  animate();

  // Hide loading overlay
  const loadingOverlay = document.getElementById('vrmLoadingOverlay');
  if (loadingOverlay) loadingOverlay.style.display = 'none';
}

async function resolveVrmUrl() {
  const fallback = './assets/momoko.vrm?v=' + Date.now();
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('forceLocal') === '1') {
      console.log('[VRM] forceLocal=1, using local fallback');
      return fallback;
    }
    const characterId = params.get('characterId');
    const token = localStorage.getItem('app_token');
    const env = localStorage.getItem('app_environment_type') || 'production';
    const hosts = { production: 'https://backend.neurobo.net', development: 'https://dev-backend-new.neurobo.net' };
    const baseUrl = hosts[env] || hosts.production;

    if (!characterId || !token) return fallback;

    const resp = await fetch(baseUrl + '/api/characters/' + encodeURIComponent(characterId), {
      headers: { Authorization: 'Bearer ' + token },
    });
    if (!resp.ok) return fallback;

    const data = await resp.json();
    const character = data.character || data;
    const vrmModelUrl = character.vrm_model_url;

    if (vrmModelUrl) {
      console.log('[VRM] found backend VRM:', vrmModelUrl);
      // Use local proxy to bypass S3 CORS
      const proxyUrl = '/proxy-s3?url=' + encodeURIComponent(vrmModelUrl);
      try {
        const vrmResp = await fetch(proxyUrl);
        if (vrmResp.ok) {
          const buf = await vrmResp.arrayBuffer();
          window._vrmOriginalBuffer = buf.slice(0); // cache for export
          const blob = new Blob([buf], { type: 'model/gltf-binary' });
          const blobUrl = URL.createObjectURL(blob);
          console.log('[VRM] loaded via proxy, size:', buf.byteLength);
          return blobUrl;
        }
      } catch (e) {
        console.warn('[VRM] proxy fetch failed:', e);
      }
      return fallback;
    }
  } catch (e) {
    console.warn('[VRM] failed to fetch character VRM, using fallback:', e);
  }
  return fallback;
}

function setupHorizontalDrag() {
  canvas.addEventListener('pointerdown', (event) => {
    isDragging = true;
    lastPointerX = event.clientX;
    canvas.setPointerCapture?.(event.pointerId);
  });

  canvas.addEventListener('pointermove', (event) => {
    if (!isDragging || !currentVrm) return;
    const deltaX = event.clientX - lastPointerX;
    lastPointerX = event.clientX;
    modelRotationY += deltaX * 0.008;
    currentVrm.scene.rotation.y = modelRotationY;
  });

  canvas.addEventListener('pointerup', endHorizontalDrag);
  canvas.addEventListener('pointercancel', endHorizontalDrag);
}

function endHorizontalDrag() {
  isDragging = false;
}

function loadVrm(url) {
  return new Promise((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.load(
      url,
      (gltf) => {
        const vrm = gltf.userData.vrm;
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.removeUnnecessaryJoints(gltf.scene);

        if (currentVrm) scene.remove(currentVrm.scene);
        currentVrm = vrm;
        modelRotationY = Math.PI;
        currentVrm.scene.rotation.y = modelRotationY;
        currentVrm.scene.position.y = 0.38;
        setupModelShadows(currentVrm.scene);
        scene.add(currentVrm.scene);

        // ---- Collect all materials by part ----
        // Map: material name keyword -> part key
        const PART_MATCHERS = {
          hair: ['hair', 'bangs', 'kami', '头发'],
          face: ['face', '脸', '脸部'],
          clothes: ['cloth', '衣服', '服装', 'outfit', 'dress'],
        };

        const allMats = {};   // { hair: [mat, ...], face: [mat, ...] }
        gltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m) => {
            const name = (m.name || '').toLowerCase();
            console.log('[VRM] material:', m.name, 'type:', m.type);
            for (const [partKey, keywords] of Object.entries(PART_MATCHERS)) {
              if (keywords.some((kw) => name.includes(kw))) {
                if (!allMats[partKey]) allMats[partKey] = [];
                allMats[partKey].push(m);
              }
            }
          });
        });
        Object.entries(allMats).forEach(([k, v]) =>
          console.log(`[VRM] ${k} materials:`, v.length, v.map((m) => m.name)),
        );

        // ---- Texture hue-shift engine ----
        const _tmpCanvas = document.createElement('canvas');
        const _tmpCtx = _tmpCanvas.getContext('2d', { willReadFrequently: true });

        function hslToRgb(h, s, l) {
          if (s === 0) return [l, l, l];
          const hue2rgb = (p, q, t) => {
            if (t < 0) t += 1; if (t > 1) t -= 1;
            if (t < 1 / 6) return p + (q - p) * 6 * t;
            if (t < 1 / 2) return q;
            if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
            return p;
          };
          const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
          const p = 2 * l - q;
          return [hue2rgb(p, q, h + 1 / 3), hue2rgb(p, q, h), hue2rgb(p, q, h - 1 / 3)];
        }

        function rgbToHsl(r, g, b) {
          const max = Math.max(r, g, b), min = Math.min(r, g, b);
          let h = 0, s = 0, l = (max + min) / 2;
          if (max !== min) {
            const d = max - min;
            s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
            if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
            else if (max === g) h = ((b - r) / d + 2) / 6;
            else h = ((r - g) / d + 4) / 6;
          }
          return [h, s, l];
        }

        // Pre-compute HSL data for a material's texture
        function captureTexHSL(mat) {
          const tex = (mat.uniforms && mat.uniforms.map && mat.uniforms.map.value) || mat.map;
          if (!tex || !tex.image) return null;
          const img = tex.image;
          _tmpCanvas.width = img.width;
          _tmpCanvas.height = img.height;
          _tmpCtx.drawImage(img, 0, 0);
          const pixels = _tmpCtx.getImageData(0, 0, img.width, img.height).data;
          const hslArr = new Float32Array(pixels.length);
          for (let i = 0; i < pixels.length; i += 4) {
            const r = pixels[i] / 255, g = pixels[i + 1] / 255, b = pixels[i + 2] / 255;
            const max = Math.max(r, g, b), min = Math.min(r, g, b);
            let h = 0, s = 0, l = (max + min) / 2;
            if (max !== min) {
              const d = max - min;
              s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
              if (max === r) h = ((g - b) / d + (g < b ? 6 : 0)) / 6;
              else if (max === g) h = ((b - r) / d + 2) / 6;
              else h = ((r - g) / d + 4) / 6;
            }
            hslArr[i] = h; hslArr[i + 1] = s; hslArr[i + 2] = l; hslArr[i + 3] = pixels[i + 3] / 255;
          }
          return { tex, width: img.width, height: img.height, hslArr };
        }

        // Build per-part texture data cache
        const partTexData = {}; // { hair: [texData, ...], face: [texData, ...] }
        for (const [partKey, mats] of Object.entries(allMats)) {
          partTexData[partKey] = mats.map(captureTexHSL).filter(Boolean);
        }

        // Apply hue-shift with lightness + saturation filter
        // filter: { minL, maxL, minS } — only shift pixels matching ALL conditions
        function applyHueShift(texDataList, r, g, b, filter) {
          const minL = (filter && filter.minL) || 0;
          const maxL = (filter && filter.maxL !== undefined) ? filter.maxL : 1;
          const minS = (filter && filter.minS) || 0.05;
          const [targetH, targetS] = rgbToHsl(r, g, b);
          texDataList.forEach((data) => {
            const { tex, width, height, hslArr } = data;
            const imgData = new ImageData(width, height);
            const out = imgData.data;
            for (let i = 0; i < hslArr.length; i += 4) {
              const origH = hslArr[i];
              const origS = hslArr[i + 1];
              const origL = hslArr[i + 2];
              const shouldShift = origS >= minS && origL >= minL && origL <= maxL;
              if (shouldShift) {
                const newS = origS * 0.4 + targetS * 0.6;
                const [nr, ng, nb] = hslToRgb(targetH, newS, origL);
                out[i] = Math.round(nr * 255);
                out[i + 1] = Math.round(ng * 255);
                out[i + 2] = Math.round(nb * 255);
              } else {
                const [nr, ng, nb] = hslToRgb(origH, origS, origL);
                out[i] = Math.round(nr * 255);
                out[i + 1] = Math.round(ng * 255);
                out[i + 2] = Math.round(nb * 255);
              }
              out[i + 3] = Math.round(hslArr[i + 3] * 255);
            }
            const c = document.createElement('canvas');
            c.width = width; c.height = height;
            c.getContext('2d').putImageData(imgData, 0, 0);
            tex.image = c;
            tex.needsUpdate = true;
          });
        }

        function resetTextures(texDataList) {
          texDataList.forEach((data) => {
            const { tex, width, height, hslArr } = data;
            const imgData = new ImageData(width, height);
            const out = imgData.data;
            for (let i = 0; i < hslArr.length; i += 4) {
              const [nr, ng, nb] = hslToRgb(hslArr[i], hslArr[i + 1], hslArr[i + 2]);
              out[i] = Math.round(nr * 255);
              out[i + 1] = Math.round(ng * 255);
              out[i + 2] = Math.round(nb * 255);
              out[i + 3] = Math.round(hslArr[i + 3] * 255);
            }
            const c = document.createElement('canvas');
            c.width = width; c.height = height;
            c.getContext('2d').putImageData(imgData, 0, 0);
            tex.image = c;
            tex.needsUpdate = true;
          });
        }

        // Per-part pixel filters for hue-shift
        // hair: shift all colored pixels
        // face (eyes): only shift saturated pixels (S>0.15), skip low-sat skin
        // clothes: only shift dark pixels (L<0.55), skip bright skin
        const PART_FILTER = {
          hair:    { minS: 0.05 },
          face:    { minS: 0.15 },
          clothes: { maxL: 0.55 },
        };

        /**
         * Set VRM part color via texture hue-shift.
         * @param {string} part - 'hair' | 'face'
         * @param {number} r 0-1
         * @param {number} g 0-1
         * @param {number} b 0-1
         */
        window.setVrmPartColor = function (part, r, g, b) {
          const list = partTexData[part];
          if (!list || !list.length) {
            console.warn('[VRM] no texture data for part:', part);
            return;
          }
          applyHueShift(list, r, g, b, PART_FILTER[part]);
        };

        window.resetVrmPartColor = function (part) {
          const list = partTexData[part];
          if (!list || !list.length) return;
          resetTextures(list);
        };

        // Keep backward compat
        window.setVrmHairColor = (r, g, b) => window.setVrmPartColor('hair', r, g, b);
        window.resetVrmHairColor = () => window.resetVrmPartColor('hair');

        // ---- VRM export: replace textures in original binary ----
        // Store original VRM ArrayBuffer for re-packing (use the same URL we loaded from)
        window._vrmOriginalBuffer = null;
        window._vrmLoadedUrl = url; // capture the URL passed to loadVrm
        fetch(url)
          .then((r) => r.arrayBuffer())
          .then((buf) => {
            window._vrmOriginalBuffer = buf;
            console.log('[VRM] original buffer cached:', buf.byteLength, 'bytes from', url);
          });

        // Track which textures have been modified (tex -> canvas)
        window._vrmModifiedTextures = new Map();
        const origSetVrmPartColor = window.setVrmPartColor;
        window.setVrmPartColor = function (part, r, g, b) {
          origSetVrmPartColor(part, r, g, b);
          // After hue-shift, record modified textures
          const list = partTexData[part];
          if (list) {
            list.forEach((data) => {
              if (data && data.tex && data.tex.image) {
                window._vrmModifiedTextures.set(data.tex, data.tex.image);
              }
            });
          }
        };

        /**
         * Export modified VRM as Blob.
         * Parses the original GLB, replaces modified texture images, re-packs.
         * @returns {Promise<Blob>}
         */
        window.exportVrmBlob = async function () {
          const originalBuf = window._vrmOriginalBuffer;
          if (!originalBuf) throw new Error('Original VRM buffer not loaded');

          // Parse GLB: 12-byte header + chunks
          const view = new DataView(originalBuf);
          // Header: magic(4) version(4) length(4)
          const jsonChunkLen = view.getUint32(12, true);
          // const jsonChunkType = view.getUint32(16, true); // 0x4E4F534A = JSON
          const jsonBytes = new Uint8Array(originalBuf, 20, jsonChunkLen);
          const jsonStr = new TextDecoder().decode(jsonBytes);
          const gltf = JSON.parse(jsonStr);

          const binChunkOffset = 20 + jsonChunkLen;
          const binChunkLen = view.getUint32(binChunkOffset, true);
          // const binChunkType = view.getUint32(binChunkOffset + 4, true); // 0x004E4942 = BIN
          const binData = new Uint8Array(originalBuf, binChunkOffset + 8, binChunkLen);

          // Build map: texture name -> modified canvas
          // Match by finding which GLTF images correspond to modified textures
          const modifiedImages = new Map(); // gltf image index -> PNG ArrayBuffer

          console.log('[VRM export] modified textures count:', window._vrmModifiedTextures.size);
          console.log('[VRM export] allMats keys:', Object.keys(allMats));
          console.log('[VRM export] gltf materials:', (gltf.materials || []).map(m => m.name));

          if (window._vrmModifiedTextures.size > 0) {
            // For each material in allMats, find corresponding gltf material & texture
            for (const [partKey, mats] of Object.entries(allMats)) {
              for (const mat of mats) {
                const tex = (mat.uniforms && mat.uniforms.map && mat.uniforms.map.value) || mat.map;
                console.log('[VRM export] checking part=%s mat=%s tex=%s inMap=%s', partKey, mat.name, !!tex, tex ? window._vrmModifiedTextures.has(tex) : 'N/A');
                if (!tex || !window._vrmModifiedTextures.has(tex)) continue;
                const canvas = window._vrmModifiedTextures.get(tex);

                // Find this texture's image index in GLTF
                // Match by material name -> gltf material -> baseColorTexture -> image
                const matName = mat.name;
                for (let mi = 0; mi < (gltf.materials || []).length; mi++) {
                  const gMat = gltf.materials[mi];
                  if (gMat.name !== matName) continue;

                  // Check pbrMetallicRoughness.baseColorTexture
                  let texIdx = -1;
                  if (gMat.pbrMetallicRoughness && gMat.pbrMetallicRoughness.baseColorTexture) {
                    texIdx = gMat.pbrMetallicRoughness.baseColorTexture.index;
                  }
                  // Also check MToon extensions
                  if (texIdx < 0 && gMat.extensions) {
                    for (const ext of Object.values(gMat.extensions)) {
                      if (ext && typeof ext === 'object') {
                        if (ext.shadeMultiplyTexture) texIdx = ext.shadeMultiplyTexture.index;
                        if (texIdx < 0 && ext.litMultiplyTexture) texIdx = ext.litMultiplyTexture.index;
                      }
                    }
                  }
                  if (texIdx < 0) continue;

                  const gTex = gltf.textures[texIdx];
                  const imgIdx = gTex.source;

                  // Convert canvas to PNG blob
                  const pngBlob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
                  const pngBuf = await pngBlob.arrayBuffer();
                  modifiedImages.set(imgIdx, new Uint8Array(pngBuf));
                  console.log('[VRM export] replaced image[%d] for material "%s" (%d bytes)', imgIdx, matName, pngBuf.byteLength);
                  break;
                }
              }
            }
          }

          // If no modifications, return original
          if (modifiedImages.size === 0) {
            return new Blob([originalBuf], { type: 'model/gltf-binary' });
          }

          // Rebuild binary chunk with replaced images
          // Images reference bufferViews which reference byte ranges in the bin chunk
          const newBinParts = [];
          let offset = 0;

          // Copy all bufferViews, replacing image ones
          const bufferViews = gltf.bufferViews || [];
          const newBufferViews = bufferViews.map((bv, bvIdx) => ({ ...bv }));

          // Find which bufferViews are used by modified images
          const imageBvMap = new Map(); // bufferView index -> new PNG data
          for (const [imgIdx, pngData] of modifiedImages) {
            const img = gltf.images[imgIdx];
            if (img.bufferView !== undefined) {
              imageBvMap.set(img.bufferView, pngData);
              // Update MIME type
              img.mimeType = 'image/png';
            }
          }

          // Rebuild bin chunk sequentially
          for (let bvIdx = 0; bvIdx < newBufferViews.length; bvIdx++) {
            const bv = newBufferViews[bvIdx];
            let data;
            if (imageBvMap.has(bvIdx)) {
              data = imageBvMap.get(bvIdx);
            } else {
              data = binData.slice(bv.byteOffset, bv.byteOffset + bv.byteLength);
            }
            // Align to 4 bytes
            const padding = (4 - (data.byteLength % 4)) % 4;
            bv.byteOffset = offset;
            bv.byteLength = data.byteLength;
            newBinParts.push(data);
            if (padding > 0) newBinParts.push(new Uint8Array(padding));
            offset += data.byteLength + padding;
          }

          // Write updated bufferViews back to gltf
          gltf.bufferViews = newBufferViews;

          // Update buffer length
          if (gltf.buffers && gltf.buffers[0]) {
            gltf.buffers[0].byteLength = offset;
          }

          // Re-encode JSON
          const newJsonStr = JSON.stringify(gltf);
          const newJsonBytes = new TextEncoder().encode(newJsonStr);
          // Pad JSON to 4-byte alignment with spaces
          const jsonPad = (4 - (newJsonBytes.length % 4)) % 4;
          const paddedJsonLen = newJsonBytes.length + jsonPad;

          // Build GLB
          const totalLen = 12 + 8 + paddedJsonLen + 8 + offset;
          const result = new ArrayBuffer(totalLen);
          const rv = new DataView(result);
          const ru = new Uint8Array(result);

          // GLB header
          rv.setUint32(0, 0x46546C67, true); // glTF magic
          rv.setUint32(4, 2, true);           // version 2
          rv.setUint32(8, totalLen, true);     // total length

          // JSON chunk
          rv.setUint32(12, paddedJsonLen, true);
          rv.setUint32(16, 0x4E4F534A, true); // JSON
          ru.set(newJsonBytes, 20);
          for (let p = 0; p < jsonPad; p++) ru[20 + newJsonBytes.length + p] = 0x20; // space padding

          // BIN chunk
          const binStart = 20 + paddedJsonLen;
          rv.setUint32(binStart, offset, true);
          rv.setUint32(binStart + 4, 0x004E4942, true); // BIN
          let binWriteOffset = binStart + 8;
          for (const part of newBinParts) {
            ru.set(part, binWriteOffset);
            binWriteOffset += part.byteLength;
          }

          console.log('[VRM export] done, size:', totalLen, 'bytes');
          return new Blob([result], { type: 'model/gltf-binary' });
        };

        // ---- Switchable meshes: exact name matching from VRM model ----
        // Clothes: "水手服身体" (default) vs "公式服"
        // Hair tail: "双马尾" (default) vs "另一种双马尾"
        const SWITCH_GROUPS = {
          clothes: {
            variants: [
              { label: '水手服', meshNames: ['水手服身体'] },
              { label: '公式服', meshNames: ['身体简易版', '身体简易版_1'] },
            ],
            defaultIndex: 0,
          },
          tail: {
            variants: [
              { label: '双马尾', meshNames: ['双马尾'] },
              { label: '新双马尾', meshNames: ['另一种双马尾'] },
            ],
            defaultIndex: 0,
          },
        };

        // Build mesh references
        const meshByName = {};
        const allMeshes = [];
        gltf.scene.traverse((obj) => {
          if (!obj.isMesh) return;
          console.log('[VRM] mesh:', obj.name, 'visible:', obj.visible);
          allMeshes.push({ name: obj.name, mesh: obj });
          meshByName[obj.name] = obj;
        });
        console.log('[VRM] all meshes:', allMeshes.map(m => m.name));

        // Check if model has the new meshes (公式服 body + 另一种双马尾)
        const meshNames = allMeshes.map(m => m.name);
        window._vrmHasNewMeshes = meshNames.includes('身体简易版') && meshNames.includes('另一种双马尾');
        console.log('[VRM] has new meshes:', window._vrmHasNewMeshes);

        // Resolve mesh references and set default visibility
        const meshParts = {};
        for (const [groupKey, group] of Object.entries(SWITCH_GROUPS)) {
          const resolved = [];
          group.variants.forEach((variant, vi) => {
            const meshes = variant.meshNames.map(n => meshByName[n]).filter(Boolean);
            if (meshes.length > 0) {
              resolved.push({ name: variant.label, meshes });
              // Set default visibility
              const show = (vi === group.defaultIndex);
              meshes.forEach(m => { m.visible = show; });
            }
          });
          if (resolved.length > 0) {
            meshParts[groupKey] = resolved;
            console.log('[VRM] switch group "%s":', groupKey, resolved.map(r => r.name));
          }
        }

        /**
         * Switch mesh variant within a group.
         * Shows all meshes of the selected variant, hides all meshes of other variants.
         */
        window.switchMeshVariant = function(groupKey, index) {
          const items = meshParts[groupKey];
          if (!items || !items.length) return;
          items.forEach((item, i) => {
            const show = (i === index);
            item.meshes.forEach(m => { m.visible = show; });
          });
          console.log('[VRM] switched %s to variant %d (%s)', groupKey, index, items[index]?.name);
        };

        window.getMeshParts = function() {
          const result = {};
          for (const [k, v] of Object.entries(meshParts)) {
            result[k] = v.map((item, i) => ({
              index: i, name: item.name, visible: item.meshes[0]?.visible ?? false
            }));
          }
          return result;
        };
        window.getMeshGroups = window.getMeshParts;

        // ---- VRM Expressions (Shape Keys / Blend Shapes) ----
        const expressionManager = vrm.expressionManager;
        const availableExpressions = [];
        if (expressionManager) {
          // Collect all expression names
          const exprMap = expressionManager._expressionMap || expressionManager.expressionMap || {};
          for (const [name, expr] of Object.entries(exprMap)) {
            availableExpressions.push(name);
          }
          console.log('[VRM] expressions:', availableExpressions);
        }
        window._vrmExpressions = availableExpressions;

        /**
         * Set VRM expression value
         * @param {string} name - expression name (e.g. 'happy', 'sad', 'aa')
         * @param {number} value - 0 to 1
         */
        window.setVrmExpression = function(name, value) {
          if (!expressionManager) return;
          expressionManager.setValue(name, value);
          expressionManager.update();
        };

        /**
         * Reset all expressions to 0
         */
        window.resetVrmExpressions = function() {
          if (!expressionManager) return;
          availableExpressions.forEach(name => expressionManager.setValue(name, 0));
          expressionManager.update();
        };

        /**
         * Apply an expression preset (resets others first)
         * @param {string} name
         */
        window.applyVrmExpression = function(name) {
          window.resetVrmExpressions();
          if (name && name !== 'neutral') {
            window.setVrmExpression(name, 1);
          }
        };

        console.log('[VRM] loaded OK');
        resolve(vrm);
      },
      undefined,
      (error) => {
        console.error('[VRM] load failed', error);
        reject(error);
      },
    );
  });
}

function setupModelShadows(root) {
  root.traverse((object) => {
    if (!object.isMesh) return;
    object.castShadow = true;
    object.receiveShadow = true;
  });
}

function animate() {
  requestAnimationFrame(animate);
  const delta = clock.getDelta();
  controls.update();
  currentVrm?.update(delta);
  renderer.render(scene, camera);
}

function resize() {
  const rect = canvasWrap?.getBoundingClientRect();
  const width = Math.max(1, Math.round(rect?.width || window.innerWidth));
  const height = Math.max(1, Math.round(rect?.height || window.innerHeight));
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}
