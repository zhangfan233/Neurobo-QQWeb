const API_HOSTS = {
  production: "https://backend.neurobo.net",
  development: "https://dev-backend-new.neurobo.net"
};

// Canvas outlined text (like iOS OCOutlinedNameLabel)
function createOutlinedNameCanvas(text) {
  const dpr = Math.min(window.devicePixelRatio || 1, 3);
  const fontSize = 14;
  const letterSpacing = 1.6;
  const outlineWidth = 3;
  const pad = outlineWidth + 2;
  const font = '700 ' + fontSize + 'px -apple-system, "PingFang SC", "Helvetica Neue", sans-serif';

  // Measure text width with letter spacing
  const measure = document.createElement('canvas').getContext('2d');
  measure.font = font;
  let totalW = 0;
  for (let i = 0; i < text.length; i++) {
    totalW += measure.measureText(text[i]).width + (i < text.length - 1 ? letterSpacing : 0);
  }

  const cw = Math.ceil(totalW + pad * 2);
  const ch = Math.ceil(fontSize * 1.4 + pad * 2);

  const canvas = document.createElement('canvas');
  canvas.width = cw * dpr;
  canvas.height = ch * dpr;
  canvas.style.width = cw + 'px';
  canvas.style.height = ch + 'px';

  const ctx = canvas.getContext('2d');
  ctx.scale(dpr, dpr);
  ctx.font = font;
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const y = ch / 2;
  let x = pad;

  // Draw outline (stroke) first
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = outlineWidth;
  for (let i = 0; i < text.length; i++) {
    ctx.strokeText(text[i], x, y);
    x += ctx.measureText(text[i]).width + (i < text.length - 1 ? letterSpacing : 0);
  }

  // Draw fill on top
  x = pad;
  ctx.fillStyle = 'rgba(0,0,0,0.88)';
  for (let i = 0; i < text.length; i++) {
    ctx.fillText(text[i], x, y);
    x += ctx.measureText(text[i]).width + (i < text.length - 1 ? letterSpacing : 0);
  }

  return canvas;
}

const STORAGE_KEYS = {
  token: "app_token",
  account: "app_phone",
  environment: "app_environment_type"
};

const CREATE_FIELDS = [
  { key: "characteristics", label: "性格", required: true, type: "textarea", enrich: true },
  { key: "userName", label: "Ta如何称呼你", type: "input" },
  { key: "relationWithUser", label: "Ta与你的关系", type: "input" },
  { key: "openingLine", label: "示例对话", type: "examples" },
  { key: "worldView", label: "世界观", type: "textarea", enrich: true },
  { key: "identity", label: "身份", type: "textarea", enrich: true },
];

const DETAIL_FIELDS = [
  { key: "characteristics", label: "性格" },
  { key: "appearance", label: "外貌" },
  { key: "relationWithUser", label: "与你的关系" },
  { key: "catchPhrase", label: "用语习惯" },
  { key: "worldView", label: "世界观" },
  { key: "identity", label: "身份" },
  { key: "relationships", label: "角色间关系" },
  { key: "settings", label: "其他设定" }
];

const form = document.querySelector("#loginForm");
const accountInput = document.querySelector("#accountInput");
const passwordInput = document.querySelector("#passwordInput");
const environmentSelect = document.querySelector("#environmentSelect");
const loginButton = document.querySelector("#loginButton");
const message = document.querySelector("#message");
const resultPanel = document.querySelector("#resultPanel");
const tokenOutput = document.querySelector("#tokenOutput");
const togglePasswordButton = document.querySelector("#togglePasswordButton");
const copyTokenButton = document.querySelector("#copyTokenButton");
const loginView = document.querySelector("#loginView");
const characterView = document.querySelector("#characterView");
const createView = document.querySelector("#createView");
const detailView = document.querySelector("#detailView");
const listSubtitle = document.querySelector("#listSubtitle");
const listMessage = document.querySelector("#listMessage");
const characterGrid = document.querySelector("#characterGrid");
const createCharacterButton = document.querySelector("#createCharacterButton");
const createBackButton = document.querySelector("#createBackButton");
const detailBackButton = document.querySelector("#detailBackButton");
const characterForm = document.querySelector("#characterForm");
const createFields = document.querySelector("#createFields");
const avatarInput = document.querySelector("#avatarInput");
const avatarPreview = document.querySelector("#avatarPreview");
const characterNameInput = document.querySelector("#characterNameInput");
const genderInput = document.querySelector("#genderInput");
const createMessage = document.querySelector("#createMessage");
const submitCharacterButton = document.querySelector("#submitCharacterButton");
// Detail view removed — selectors safely return null
const detailAvatar = document.querySelector("#detailAvatar");
const detailName = document.querySelector("#detailName");
const detailMeta = document.querySelector("#detailMeta");
const detailFields = document.querySelector("#detailFields");
const chibiButton = document.querySelector("#chibiButton");
const uploadPhotoButton = document.querySelector("#uploadPhotoButton");
const photoInput = document.querySelector("#photoInput");
const photoPreview = document.querySelector("#photoPreview");
const detailMessage = document.querySelector("#detailMessage");

let selectedAvatarFile = null;
let selectedCharacter = null;
let selectedCharacterHasChibi = false;

function restoreFormState() {
  const savedEnvironment = localStorage.getItem(STORAGE_KEYS.environment);
  const savedAccount = localStorage.getItem(STORAGE_KEYS.account);

  if (savedEnvironment && API_HOSTS[savedEnvironment]) {
    environmentSelect.value = savedEnvironment;
  }

  if (savedAccount) {
    accountInput.value = savedAccount;
  }

  updateLoginButtonState();
}

function updateLoginButtonState() {
  const account = accountInput.value.trim();
  const password = passwordInput.value;
  const canLogin = account && password.length > 5;
  loginButton.disabled = !canLogin;
  loginButton.classList.toggle("active", !!canLogin);
}

function showView(view) {
  document.documentElement.classList.remove("boot-character", "boot-create");
  [loginView, characterView, createView, detailView].forEach(item => {
    if (item) item.hidden = item !== view;
  });
}

function setMessage(target, text, type = "normal") {
  if (!target) return;
  target.textContent = text;
  target.classList.toggle("error", type === "error");
  target.classList.toggle("success", type === "success");
}

function setLoading(isLoading) {
  const canLogin = accountInput.value.trim() && passwordInput.value.length > 5;
  loginButton.disabled = isLoading || !canLogin;
  loginButton.classList.toggle("active", !isLoading && canLogin);
  loginButton.textContent = isLoading ? "登录中..." : "登录";
  accountInput.disabled = isLoading;
  passwordInput.disabled = isLoading;
  environmentSelect.disabled = isLoading;
}

function getEnvironment() {
  return localStorage.getItem(STORAGE_KEYS.environment) || environmentSelect.value;
}

function getToken() {
  return localStorage.getItem(STORAGE_KEYS.token) || "";
}

function getBaseUrl() {
  return API_HOSTS[getEnvironment()] || API_HOSTS.production;
}

function parseErrorMessage(status, data, fallback = "请求失败") {
  if (data && typeof data === "object") {
    return data.error || data.message || data.detail || `${fallback}（${status}）`;
  }
  return `${fallback}（${status}）`;
}

async function readResponse(response, fallback) {
  let data = null;
  try {
    data = await response.json();
  } catch {
    data = null;
  }

  if (!response.ok) {
    throw new Error(parseErrorMessage(response.status, data, fallback));
  }

  return data;
}

async function apiJson(path, options = {}) {
  const headers = {
    Accept: "application/json",
    "Content-Type": "application/json",
    ...(options.headers || {})
  };

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${getBaseUrl()}${path}`, {
    ...options,
    headers
  });

  return readResponse(response, options.fallback || "请求失败");
}

async function apiForm(path, formData, options = {}) {
  const headers = {
    Accept: "application/json",
    ...(options.headers || {})
  };

  const token = getToken();
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${getBaseUrl()}${path}`, {
    method: options.method || "POST",
    body: formData,
    headers
  });

  return readResponse(response, options.fallback || "提交失败");
}

async function login(account, password, environment) {
  const response = await fetch(`${API_HOSTS[environment]}/api/phone/login`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      phone: account,
      password
    })
  });

  const data = await readResponse(response, "登录失败");

  if (!data || !data.token) {
    throw new Error("登录成功但响应里没有 token");
  }

  return data;
}

function getImageUrl(url) {
  if (!url) {
    return "";
  }
  if (/^https?:\/\//i.test(url)) {
    return url;
  }
  return `${getBaseUrl()}${url.startsWith("/") ? "" : "/"}${url}`;
}

async function fetchCharacters() {
  if (!getToken()) {
    throw new Error("登录状态缺失，请重新登录");
  }

  const data = await apiJson("/api/characters?sort=default", {
    method: "GET",
    fallback: "角色列表加载失败"
  });

  return Array.isArray(data?.characters) ? data.characters : [];
}

async function fetchCharacterDetail(characterId) {
  const data = await apiJson(`/api/characters/${encodeURIComponent(characterId)}`, {
    method: "GET",
    fallback: "角色详情加载失败"
  });

  return data?.character || data;
}

async function fetchChibiConfig(characterId) {
  try {
    const data = await apiJson(`/api/characters/${encodeURIComponent(characterId)}/chibi-config`, {
      method: "GET",
      fallback: "捏脸状态加载失败"
    });
    return data || {};
  } catch {
    return {};
  }
}

const FIELD_PLACEHOLDERS = {
  characteristics: "优缺点、兴趣爱好、MBTI、立场...",
  userName: "主人、挚友、阁下...",
  relationWithUser: "主仆、挚友、上下级...",
  worldView: "时代背景、文化冲突...",
  identity: "种族、职业、阶层...",
};

let exampleCount = 2; // Default 2 example slots

function renderCreateFields() {
  const fragment = document.createDocumentFragment();

  CREATE_FIELDS.forEach(field => {
    const wrapper = document.createElement("div");
    wrapper.className = "cf-field";

    if (field.type === "examples") {
      // Special: example dialogs with add button
      const headerRow = document.createElement("div");
      headerRow.className = "cf-field-header";
      const label = document.createElement("span");
      label.className = "cf-label";
      label.style.marginBottom = "0";
      label.textContent = field.label;
      headerRow.appendChild(label);

      const addBtn = document.createElement("button");
      addBtn.className = "cf-enrich-btn cf-add-example-btn";
      addBtn.type = "button";
      addBtn.innerHTML = "⊕ 增加示例";
      addBtn.style.cssText = "font-size:13px;";
      addBtn.onclick = () => {
        exampleCount++;
        const container = document.getElementById("examplesContainer");
        container.appendChild(createExampleInput(exampleCount));
      };
      headerRow.appendChild(addBtn);

      const container = document.createElement("div");
      container.id = "examplesContainer";
      container.className = "cf-examples";
      for (let i = 1; i <= exampleCount; i++) {
        container.appendChild(createExampleInput(i));
      }

      wrapper.append(headerRow, container);
    } else {
      const headerRow = document.createElement("div");
      headerRow.className = "cf-field-header";

      const label = document.createElement("span");
      label.className = "cf-label";
      label.style.marginBottom = "0";
      label.innerHTML = field.label + (field.required ? '<span class="cf-required">*</span>' : '');
      headerRow.appendChild(label);

      if (field.enrich) {
        const button = document.createElement("button");
        button.className = "cf-enrich-btn";
        button.type = "button";
        button.textContent = "自动补完";
        button.dataset.enrichField = field.key;
        headerRow.appendChild(button);
      }

      const control = field.type === "textarea" ? document.createElement("textarea") : document.createElement("input");
      control.id = `field-${field.key}`;
      control.name = field.key;
      control.placeholder = FIELD_PLACEHOLDERS[field.key] || `请输入${field.label}`;
      if (field.type === "textarea") {
        control.className = "cf-textarea";
      } else {
        control.type = "text";
        control.className = "cf-input";
      }

      wrapper.append(headerRow, control);
    }

    fragment.appendChild(wrapper);
  });

  createFields.replaceChildren(fragment);
}

function createExampleInput(index) {
  const row = document.createElement("div");
  row.className = "cf-example-row";

  const ta = document.createElement("textarea");
  ta.className = "cf-textarea cf-example-input";
  ta.name = "example_" + index;
  ta.rows = 1;
  ta.placeholder = index === 1 ? "示例1：麻麻，今天吃什么？" : index === 2 ? "示例2：陪我睡觉吧~" : "示例" + index + "...";
  ta.addEventListener("input", () => autoResize(ta));

  const starBtn = document.createElement("button");
  starBtn.className = "cf-example-star";
  starBtn.type = "button";
  starBtn.innerHTML = '<img src="./assets/sparkle_icon.png" style="width:20px;height:20px;">';
  starBtn.dataset.enrichField = "openingLine";
  starBtn.title = "自动生成";

  row.append(ta, starBtn);
  return row;
}

function readCharacterForm() {
  const character = {
    name: characterNameInput.value.trim(),
    gender: [document.querySelector('.cf-gender-chip.active')?.dataset.gender || genderInput.value || "其他"],
    appearance: "",
    age: "",
    birthday: "",
    openingLine: "",
    relationWithUser: "",
    catchPhrase: "",
    speakingLanguage: "",
    worldView: "",
    relationships: "",
    identity: "",
    characteristics: "",
    settings: "",
    userName: ""
  };

  CREATE_FIELDS.forEach(field => {
    if (field.type === "examples") {
      // Collect all example inputs
      const examples = [];
      document.querySelectorAll(".cf-example-input").forEach(input => {
        const val = input.value.trim();
        if (val) examples.push(val);
      });
      character[field.key] = examples.join("\n");
    } else {
      const control = document.querySelector(`#field-${field.key}`);
      character[field.key] = control ? control.value.trim() : "";
    }
  });

  return character;
}

function resetCreateForm() {
  characterForm.reset();
  genderInput.value = "其他";
  selectedAvatarFile = null;
  editingCharacterId = null;
  avatarPreview.style.backgroundImage = "";
  // Reset avatar placeholder
  const ph = document.getElementById("avatarPlaceholderImg");
  if (ph) ph.style.display = "";
  // Reset gender chips
  document.querySelectorAll('.cf-gender-chip').forEach(c => c.classList.remove('active'));
  document.querySelector('.cf-gender-chip[data-gender="其他"]')?.classList.add('active');
  submitCharacterButton.textContent = "完成";
  setMessage(createMessage, "");
  // Reset header to create mode
  const createHeader = createView?.querySelector(".create-header h1");
  if (createHeader) createHeader.textContent = "创建角色";
  updateCreateFormState();
}

function makeAvatarPlaceholder(name = "") {
  const placeholder = document.createElement("div");
  placeholder.className = "avatar-placeholder";
  placeholder.textContent = name.trim().slice(0, 1) || "Q";
  return placeholder;
}

function renderImageBox(parent, imageUrl, name) {
  parent.replaceChildren();
  parent.style.backgroundImage = "";

  if (imageUrl) {
    const image = document.createElement("img");
    image.src = imageUrl;
    image.alt = name || "角色头像";
    image.loading = "lazy";
    image.onerror = () => {
      parent.replaceChildren(makeAvatarPlaceholder(name));
    };
    parent.appendChild(image);
  } else {
    parent.appendChild(makeAvatarPlaceholder(name));
  }
}

// Fetch user profile to get bind_character_id
async function fetchUserProfile() {
  try {
    const data = await apiJson("/api/users/profile", { method: "GET", fallback: "获取用户信息失败" });
    window._userProfile = data;
    return data;
  } catch (e) {
    console.warn("[User] fetch profile failed:", e);
    return null;
  }
}

// Bind character: PUT /api/users/profile { bind_character_id }
async function bindCharacter(characterId) {
  try {
    await apiJson("/api/users/profile", {
      method: "PUT",
      body: JSON.stringify({ bind_character_id: characterId }),
      fallback: "绑定角色失败"
    });
    if (window._userProfile) window._userProfile.bind_character_id = characterId;
    console.log("[User] bound character:", characterId);
  } catch (e) {
    console.warn("[User] bind failed:", e);
  }
}

function displayCurrentCharacter(character) {
  const currentId = character._id || character.id || "";
  window._currentCharacterId = currentId;

  document.getElementById("currentCharName").textContent = character.name || "未命名角色";

  const charImg = document.getElementById("currentCharImg");
  const imgUrl = getImageUrl(character.imageUrl || character.image_url || character.avatar);
  charImg.dataset.characterId = currentId;

  // Try to show 3D VRM model; hide image to avoid flash, VRM will show fallback on failure
  if (window.homeVrm) {
    charImg.style.display = "none";
    const ph = document.getElementById("currentCharPlaceholder");
    if (ph) ph.style.display = "none";
    // Preload image URL in background so fallback is instant if VRM fails
    if (imgUrl) { charImg.src = imgUrl; }
    window.homeVrm.show(currentId);
  } else {
    // No VRM viewer available, show static image
    if (imgUrl) {
      charImg.src = imgUrl;
      charImg.style.display = "block";
      charImg.onerror = () => {
        charImg.style.display = "none";
        const ph = document.getElementById("currentCharPlaceholder");
        if (ph) { ph.style.display = "flex"; ph.textContent = (character.name || "Q").slice(0, 1); }
      };
      const ph = document.getElementById("currentCharPlaceholder");
      if (ph) ph.style.display = "none";
    } else {
      charImg.style.display = "none";
      const ph = document.getElementById("currentCharPlaceholder");
      if (ph) { ph.style.display = "flex"; ph.textContent = (character.name || "Q").slice(0, 1); }
    }
  }
}

async function switchCurrentCharacter(character, cardEl) {
  const currentId = character._id || character.id || "";
  const previousId = window._currentCharacterId;

  // Highlight selected card
  document.querySelectorAll("#characterScroll .char-card").forEach(c => {
    c.classList.toggle("char-card-active", c.dataset.characterId === currentId);
  });

  // Only reload model if switching to a different character
  if (currentId !== previousId) {
    displayCurrentCharacter(character);
    // Bind to backend
    await bindCharacter(currentId);
  }
}

function renderCharacters(characters) {
  window._allCharacters = characters;
  renderCharacterList(characters);
}

function renderCharacterList(characters) {
  const emptyState = document.getElementById("emptyState");
  const hasCharState = document.getElementById("hasCharacterState");

  if (!characters.length) {
    emptyState.hidden = false;
    hasCharState.hidden = true;
    return;
  }

  emptyState.hidden = true;
  hasCharState.hidden = false;

  // Find bound character
  const bindId = window._userProfile?.bind_character_id || "";
  let boundChar = bindId ? characters.find(c => (c._id || c.id) === bindId) : null;
  if (!boundChar) boundChar = characters[0]; // fallback to first

  // Show bound character on top
  displayCurrentCharacter(boundChar);

  // Render list: show ALL characters, bound one gets active style
  const boundId = boundChar._id || boundChar.id || "";

  const scroll = document.getElementById("characterScroll");
  scroll.innerHTML = "";

  characters.forEach(character => {
    const charId = character._id || character.id || "";
    const card = document.createElement("button");
    card.className = "char-card";
    if (charId === boundId) card.classList.add("char-card-active");
    card.type = "button";
    card.dataset.characterId = charId;

    const avatarUrl = getImageUrl(character.imageUrl || character.image_url || character.avatar);
    const img = document.createElement("img");
    img.className = "char-card-img";
    img.src = avatarUrl || "./assets/default_avatar.png";
    img.alt = character.name || "";
    img.onerror = () => { img.src = "./assets/default_avatar.png"; img.onerror = null; };
    card.appendChild(img);

    const nameCanvas = createOutlinedNameCanvas(character.name || "未命名角色");
    nameCanvas.className = "char-card-name";
    card.appendChild(nameCanvas);

    card.onclick = () => {
      // Switch current character (don't navigate away)
      switchCurrentCharacter(character, card);
    };
    scroll.appendChild(card);
  });

  // Add "create new" card
  const addCard = document.createElement("div");
  addCard.className = "char-card";
  addCard.style.cursor = "pointer";
  addCard.onclick = () => {
    resetCreateForm();
    showView(createView);
  };

  const addImg = document.createElement("img");
  addImg.className = "char-card-img";
  addImg.src = "./assets/create_char_btn.png";
  addImg.alt = "创建新角色";
  addCard.appendChild(addImg);

  scroll.appendChild(addCard);
}

async function loadCharacterList() {
  showView(characterView);


  try {
    // Fetch user profile (for bind_character_id) and character list in parallel
    const [profile, characters] = await Promise.all([
      fetchUserProfile(),
      fetchCharacters()
    ]);
    renderCharacters(characters);
  } catch (error) {
    renderCharacters([]);
    setMessage(listMessage, error.message || "角色列表加载失败", "error");
  }
}

function renderDetail(character, hasChibi) {
  selectedCharacter = character;
  selectedCharacterHasChibi = hasChibi;
  const name = character.name || "未命名角色";

  detailName.textContent = name;
  detailMeta.textContent = [
    Array.isArray(character.gender) ? character.gender.join(" / ") : character.gender,
    character.age
  ].filter(Boolean).join(" · ");

  renderImageBox(detailAvatar, getImageUrl(character.imageUrl || character.image_url || character.avatar), name);
  chibiButton.textContent = hasChibi ? "修改捏脸" : "引导捏脸";
  setMessage(detailMessage, "");
  photoPreview.hidden = true;
  photoPreview.replaceChildren();

  const fragment = document.createDocumentFragment();
  DETAIL_FIELDS.forEach(field => {
    const value = character[field.key];
    if (!value) {
      return;
    }

    const row = document.createElement("section");
    row.className = "detail-field";

    const label = document.createElement("span");
    label.textContent = field.label;

    const text = document.createElement("p");
    text.textContent = Array.isArray(value) ? value.join("、") : value;

    row.append(label, text);
    fragment.appendChild(row);
  });

  detailFields.replaceChildren(fragment);
}

async function openCharacterDetail(characterId) {
  if (!characterId) {
    return;
  }

  showView(detailView);
  detailName.textContent = "加载中...";
  detailMeta.textContent = "";
  detailAvatar.replaceChildren();
  detailFields.replaceChildren();
  setMessage(detailMessage, "正在加载角色详情...");

  try {
    const [character, chibiConfig] = await Promise.all([
      fetchCharacterDetail(characterId),
      fetchChibiConfig(characterId)
    ]);
    const hasChibi = Boolean(chibiConfig?.config || chibiConfig?.image_url || chibiConfig?.imageUrl);
    renderDetail(character, hasChibi);
  } catch (error) {
    setMessage(detailMessage, error.message || "角色详情加载失败", "error");
  }
}

async function compressImageFile(file, maxSize = 1024, quality = 0.82) {
  if (!file || !file.type.startsWith("image/")) {
    return file;
  }

  const image = new Image();
  const objectUrl = URL.createObjectURL(file);

  try {
    await new Promise((resolve, reject) => {
      image.onload = resolve;
      image.onerror = reject;
      image.src = objectUrl;
    });

    const scale = Math.min(1, maxSize / Math.max(image.width, image.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));

    const context = canvas.getContext("2d");
    context.drawImage(image, 0, 0, canvas.width, canvas.height);

    const blob = await new Promise(resolve => {
      canvas.toBlob(resolve, "image/jpeg", quality);
    });

    return blob || file;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function enrichField(fieldKey, button) {
  const character = readCharacterForm();
  if (!character.name && !character.characteristics) {
    setMessage(createMessage, "先填写角色名或性格，再自动生成。", "error");
    return;
  }

  const previousText = button.textContent;
  const isExampleStar = button.classList.contains("cf-example-star");
  button.disabled = true;
  if (!isExampleStar) button.textContent = "生成中...";
  const fieldLabel = button.closest(".cf-field-header")?.querySelector(".cf-label")?.textContent?.replace("*", "").trim()
    || button.closest(".cf-field")?.querySelector(".cf-label")?.textContent?.replace("*", "").trim()
    || fieldKey;
  setMessage(createMessage, `正在生成${fieldLabel}...`);

  try {
    const data = await apiJson("/api/characters/enrich", {
      method: "POST",
      body: JSON.stringify({
        character: {
          name: character.name,
          gender: character.gender,
          speakingLanguage: character.speakingLanguage,
          characteristics: character.characteristics,
          worldView: character.worldView,
          identity: character.identity,
          settings: character.settings,
          catchPhrase: character.catchPhrase,
          appearance: character.appearance
        },
        targetField: fieldKey
      }),
      fallback: "自动生成失败"
    });

    const value = data?.enrichedFields?.[fieldKey];
    if (value === undefined || value === null) {
      setMessage(createMessage, "接口返回为空。", "error");
    } else {
      const text = Array.isArray(value) ? value.join("、") : value;
      // For example dialogs: fill into the sibling input of the clicked star button
      const exampleInput = button.closest(".cf-example-row")?.querySelector(".cf-example-input");
      const control = exampleInput || document.querySelector(`#field-${fieldKey}`);
      if (control) {
        control.value = text;
        autoResize(control);
        setMessage(createMessage, "已回填生成内容。", "success");
        updateCreateFormState();
      } else {
        setMessage(createMessage, "接口返回为空。", "error");
      }
    }
  } catch (error) {
    setMessage(createMessage, error.message || "自动生成失败", "error");
  } finally {
    button.disabled = false;
    button.textContent = previousText;
  }
}

// Track edit mode: null = creating, characterId = editing
let editingCharacterId = null;

async function openEditCharacterForm(characterId) {
  if (!characterId) return;

  try {
    const character = await fetchCharacterDetail(characterId);
    resetCreateForm();
    editingCharacterId = characterId;
    window._editingOriginalCharacter = character;

    // Fill in name
    characterNameInput.value = character.name || "";

    // Fill in gender
    const gender = Array.isArray(character.gender) ? character.gender[0] : (character.gender || "其他");
    genderInput.value = gender;
    document.querySelectorAll('.cf-gender-chip').forEach(c => c.classList.remove('active'));
    const matchChip = document.querySelector(`.cf-gender-chip[data-gender="${gender}"]`);
    if (matchChip) matchChip.classList.add('active');
    else document.querySelector('.cf-gender-chip[data-gender="其他"]')?.classList.add('active');

    // Fill in fields
    CREATE_FIELDS.forEach(field => {
      if (field.type === "examples") {
        const lines = (character[field.key] || "").split("\n").filter(Boolean);
        if (lines.length > 0) {
          exampleCount = lines.length;
          const container = document.getElementById("examplesContainer");
          if (container) {
            container.replaceChildren();
            lines.forEach((line, i) => {
              const el = createExampleInput(i + 1);
              const input = el.querySelector("input, textarea");
              if (input) input.value = line;
              container.appendChild(el);
            });
          }
        }
      } else {
        const control = document.querySelector(`#field-${field.key}`);
        if (control) {
          control.value = character[field.key] || "";
          // Trigger input event so updateCreateFormState picks up the value
          control.dispatchEvent(new Event("input", { bubbles: true }));
        }
      }
    });

    // Set avatar preview from existing image
    const imgUrl = getImageUrl(character.imageUrl || character.image_url || character.avatar);
    if (imgUrl) {
      avatarPreview.style.backgroundImage = `url("${imgUrl}")`;
      const ph = document.getElementById("avatarPlaceholderImg");
      if (ph) ph.style.display = "none";
    }

    // Update button text & header
    submitCharacterButton.textContent = "完成";
    const createHeader = createView.querySelector(".create-header h1");
    if (createHeader) createHeader.textContent = "编辑角色";
    updateCreateFormState();
    showView(createView);
  } catch (err) {
    console.error("[Edit] failed to load character:", err);
  }
}

async function submitCharacter() {
  let character = readCharacterForm();

  if (!character.name) {
    setMessage(createMessage, "请输入角色名。", "error");
    return;
  }

  const isEditing = !!editingCharacterId;

  if (!character.characteristics && !isEditing) {
    setMessage(createMessage, "请输入性格。", "error");
    return;
  }

  if (!isEditing && !selectedAvatarFile) {
    setMessage(createMessage, "请上传角色头像。", "error");
    return;
  }

  submitCharacterButton.disabled = true;
  submitCharacterButton.textContent = "提交中...";
  setMessage(createMessage, isEditing ? "正在保存..." : "正在创建角色...");

  try {
    const formData = new FormData();
    if (selectedAvatarFile) {
      const avatarBlob = await compressImageFile(selectedAvatarFile, 1024, 0.82);
      formData.append("avatar", avatarBlob, "upload.jpg");
    }
    formData.append("character", JSON.stringify(character));

    if (isEditing) {
      // Merge: start from original data, overlay with form values
      if (window._editingOriginalCharacter) {
        const orig = window._editingOriginalCharacter;
        const merged = { ...orig };
        // Apply form values — only overwrite if user actually filled something
        for (const key of Object.keys(character)) {
          if (character[key] !== "") {
            merged[key] = character[key];
          }
        }
        // Gender: wrap as array per API spec
        if (merged.gender && !Array.isArray(merged.gender)) {
          merged.gender = [merged.gender];
        }
        // Remove internal fields that shouldn't be sent
        delete merged._id;
        delete merged.createdAt;
        delete merged.userId;
        delete merged.imageUrl;
        delete merged.imageKey;
        delete merged.audioUrl;
        delete merged.audioKey;
        delete merged.voiceId;
        delete merged.voiceStatus;
        delete merged.voiceError;
        delete merged.documentKey;
        delete merged.xmlPrompt;
        delete merged.promptTaskId;
        character = merged;
        formData.set("character", JSON.stringify(character));
      }
      await apiForm(`/api/characters/${encodeURIComponent(editingCharacterId)}`, formData, {
        method: "PATCH",
        fallback: "保存角色失败"
      });
      console.log("[Edit] character updated:", editingCharacterId);
      setMessage(createMessage, "保存成功。", "success");
    } else {
      const result = await apiForm("/api/characters", formData, {
        method: "POST",
        fallback: "创建角色失败"
      });
      const newCharId = result?._id || result?.character?._id;
      console.log("[Create] character created:", newCharId);
      if (newCharId) {
        await uploadPendingVrm(newCharId);
      }
      setMessage(createMessage, "创建成功。", "success");
    }

    editingCharacterId = null;
    resetCreateForm();
    await loadCharacterList();
  } catch (error) {
    setMessage(createMessage, error.message || (isEditing ? "保存角色失败" : "创建角色失败"), "error");
  } finally {
    submitCharacterButton.disabled = false;
    submitCharacterButton.textContent = "完成";
  }
}

function openVrmMaker() {
  const characterId = selectedCharacter?._id || selectedCharacter?.id;
  if (!characterId) {
    setMessage(detailMessage, "角色 ID 缺失，无法进入捏脸。", "error");
    return;
  }

  window.location.replace(`./vrm-maker/index.html?characterId=${encodeURIComponent(characterId)}&mode=${selectedCharacterHasChibi ? "edit" : "create"}&t=${Date.now()}`);
}

async function uploadPhoto(file) {
  const characterId = selectedCharacter?._id || selectedCharacter?.id;
  if (!characterId || !file) {
    return;
  }

  setMessage(detailMessage, "正在上传照片...");
  uploadPhotoButton.disabled = true;

  const previewUrl = URL.createObjectURL(file);
  photoPreview.hidden = false;
  photoPreview.replaceChildren();
  const previewImage = document.createElement("img");
  previewImage.src = previewUrl;
  previewImage.alt = "上传照片预览";
  photoPreview.appendChild(previewImage);

  try {
    const imageBlob = await compressImageFile(file, 1600, 0.84);
    const formData = new FormData();
    formData.append("photo", imageBlob, "photo.jpg");

    await apiForm(`/api/characters/${encodeURIComponent(characterId)}/chibi-from-photo`, formData, {
      method: "POST",
      fallback: "照片上传失败"
    });

    setMessage(detailMessage, "照片已提交处理。", "success");
  } catch (error) {
    setMessage(detailMessage, error.message || "照片上传失败", "error");
  } finally {
    uploadPhotoButton.disabled = false;
    URL.revokeObjectURL(previewUrl);
  }
}

form.addEventListener("submit", async event => {
  event.preventDefault();

  const account = accountInput.value.trim();
  const password = passwordInput.value;
  const environment = environmentSelect.value;

  if (!account) {
    setMessage(message, "请输入手机号或邮箱", "error");
    return;
  }

  if (!password) {
    setMessage(message, "请输入密码", "error");
    return;
  }

  setLoading(true);
  setMessage(message, "正在请求登录接口...");
  resultPanel.hidden = true;

  try {
    const data = await login(account, password, environment);
    localStorage.setItem(STORAGE_KEYS.token, data.token);
    localStorage.setItem(STORAGE_KEYS.account, account);
    localStorage.setItem(STORAGE_KEYS.environment, environment);

    tokenOutput.textContent = data.token;
    resultPanel.hidden = true;
    setMessage(message, "登录成功。", "success");
    await loadCharacterList();
  } catch (error) {
    setMessage(message, error.message || "登录失败", "error");
  } finally {
    setLoading(false);
  }
});

accountInput.addEventListener("input", updateLoginButtonState);
passwordInput.addEventListener("input", updateLoginButtonState);

environmentSelect.addEventListener("change", () => {
  localStorage.setItem(STORAGE_KEYS.environment, environmentSelect.value);
});

// ========== Login panel switching ==========
const passwordPanel = document.getElementById("passwordLoginPanel");
const smsPanel = document.getElementById("smsLoginPanel");
const switchToSmsBtn = document.getElementById("switchToSmsBtn");
const switchToPwBtn = document.getElementById("switchToPwBtn");
const envToggleBtn = document.getElementById("envToggleBtn");

switchToSmsBtn?.addEventListener("click", () => {
  passwordPanel.hidden = true;
  smsPanel.hidden = false;
  switchToSmsBtn.hidden = true;
  switchToPwBtn.hidden = false;
  setMessage(message, "");
  // Sync phone number
  const phone = accountInput.value.trim();
  if (phone) document.getElementById("smsPhoneInput").value = phone;
});

switchToPwBtn?.addEventListener("click", () => {
  passwordPanel.hidden = false;
  smsPanel.hidden = true;
  switchToSmsBtn.hidden = false;
  switchToPwBtn.hidden = true;
  setMessage(message, "");
  const phone = document.getElementById("smsPhoneInput").value.trim();
  if (phone) accountInput.value = phone;
});

// Environment toggle (hidden by default, tap to show env selector)
envToggleBtn?.addEventListener("click", () => {
  const envField = document.querySelector("#loginForm .login-field[style*='display:none']") ||
    document.querySelector("#loginForm .login-field:last-of-type");
  if (envField) {
    envField.style.display = envField.style.display === 'none' ? '' : 'none';
  }
});

// ========== SMS Login Logic ==========
const smsPhoneInput = document.getElementById("smsPhoneInput");
const smsCodeInput = document.getElementById("smsCodeInput");
const smsSendBtn = document.getElementById("smsSendBtn");
const smsLoginButton = document.getElementById("smsLoginButton");

function updateSmsLoginState() {
  const phone = smsPhoneInput?.value.trim() || "";
  const code = smsCodeInput?.value.trim() || "";
  const canLogin = phone.length > 0 && code.length === 6;
  if (smsLoginButton) {
    smsLoginButton.disabled = !canLogin;
    smsLoginButton.classList.toggle("active", canLogin);
  }
}

smsPhoneInput?.addEventListener("input", updateSmsLoginState);
smsCodeInput?.addEventListener("input", () => {
  // Limit to 6 digits
  if (smsCodeInput.value.length > 6) smsCodeInput.value = smsCodeInput.value.slice(0, 6);
  // Only digits
  smsCodeInput.value = smsCodeInput.value.replace(/\D/g, "");
  updateSmsLoginState();
});

// Send SMS code
let smsTimer = null;
let smsRemaining = 0;

smsSendBtn?.addEventListener("click", async () => {
  const phone = smsPhoneInput?.value.trim();
  if (!phone) {
    setMessage(message, "请输入手机号", "error");
    return;
  }
  smsSendBtn.disabled = true;
  setMessage(message, "正在发送验证码...");

  try {
    const resp = await fetch(`${getBaseUrl()}/api/sms/send`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ phone })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || data?.message || "发送失败 " + resp.status);
    }
    setMessage(message, "验证码已发送", "success");
    smsCodeInput?.focus();

    // Start countdown
    smsRemaining = 60;
    smsSendBtn.textContent = smsRemaining + "s";
    smsTimer = setInterval(() => {
      smsRemaining--;
      if (smsRemaining <= 0) {
        clearInterval(smsTimer);
        smsSendBtn.disabled = false;
        smsSendBtn.textContent = "发送";
      } else {
        smsSendBtn.textContent = smsRemaining + "s";
      }
    }, 1000);
  } catch (err) {
    smsSendBtn.disabled = false;
    smsSendBtn.textContent = "发送";
    setMessage(message, err.message || "发送失败", "error");
  }
});

// SMS login submit
smsLoginButton?.addEventListener("click", async () => {
  const phone = smsPhoneInput?.value.trim();
  const code = smsCodeInput?.value.trim();
  if (!phone || code.length !== 6) return;

  smsLoginButton.disabled = true;
  smsLoginButton.textContent = "登录中...";
  setMessage(message, "正在登录...");

  try {
    const resp = await fetch(`${getBaseUrl()}/api/sms/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ phone, code })
    });
    const data = await resp.json().catch(() => null);
    if (!resp.ok) {
      throw new Error(data?.error || data?.message || "登录失败 " + resp.status);
    }
    if (!data?.token) throw new Error("登录成功但缺少 token");

    localStorage.setItem(STORAGE_KEYS.token, data.token);
    localStorage.setItem(STORAGE_KEYS.account, phone);
    localStorage.setItem(STORAGE_KEYS.environment, environmentSelect.value);

    setMessage(message, "登录成功", "success");
    await loadCharacterList();
  } catch (err) {
    setMessage(message, err.message || "登录失败", "error");
  } finally {
    smsLoginButton.disabled = false;
    smsLoginButton.textContent = "登录";
    updateSmsLoginState();
  }
});

togglePasswordButton.addEventListener("click", () => {
  const isHidden = passwordInput.type === "password";
  passwordInput.type = isHidden ? "text" : "password";
  togglePasswordButton.textContent = isHidden ? "隐藏" : "显示";
});

copyTokenButton.addEventListener("click", async () => {
  const token = tokenOutput.textContent.trim();
  if (!token) {
    return;
  }

  try {
    await navigator.clipboard.writeText(token);
    setMessage(message, "token 已复制。", "success");
  } catch {
    setMessage(message, "复制失败，请手动选择 token。", "error");
  }
});

createCharacterButton.addEventListener("click", () => {
  resetCreateForm();
  showView(createView);
});

createBackButton.addEventListener("click", loadCharacterList);
detailBackButton?.addEventListener("click", loadCharacterList);
characterForm.addEventListener("submit", event => {
  event.preventDefault();
  submitCharacter();
});
document.getElementById("submitCharacterButton")?.addEventListener("click", (e) => {
  e.preventDefault();
  if (!e.target.disabled) submitCharacter();
});

createFields.addEventListener("click", event => {
  const button = event.target.closest("[data-enrich-field]");
  if (!button) {
    return;
  }

  enrichField(button.dataset.enrichField, button);
});

// Auto-resize textareas on input
function autoResize(el) {
  el.style.height = "auto";
  el.style.height = el.scrollHeight + "px";
}

createFields.addEventListener("input", event => {
  if (event.target.classList.contains("cf-textarea")) {
    autoResize(event.target);
  }
});

// Also auto-resize after enrich fills content
const origEnrichField = enrichField;
// Use MutationObserver to catch programmatic value changes on textareas
new MutationObserver(() => {
  document.querySelectorAll(".cf-textarea").forEach(autoResize);
}).observe(createFields, { childList: true, subtree: true });

avatarInput.addEventListener("change", () => {
  const file = avatarInput.files?.[0];
  selectedAvatarFile = file || null;

  if (!file) {
    avatarPreview.style.backgroundImage = "";
    const ph = document.getElementById("avatarPlaceholderImg");
    if (ph) ph.style.display = "";
    updateCreateFormState();
    return;
  }

  const imageUrl = URL.createObjectURL(file);
  const ph = document.getElementById("avatarPlaceholderImg");
  if (ph) ph.style.display = "none";
  avatarPreview.style.backgroundImage = `url("${imageUrl}")`;
  updateCreateFormState();
});

characterGrid?.addEventListener("click", event => {
  const card = event.target.closest("[data-character-id]");
  if (!card) {
    return;
  }

  openEditCharacterForm(card.dataset.characterId);
});

chibiButton?.addEventListener("click", openVrmMaker);

// Gender chip buttons
document.querySelectorAll('.cf-gender-chip').forEach(chip => {
  chip.addEventListener("click", () => {
    document.querySelectorAll('.cf-gender-chip').forEach(c => c.classList.remove('active'));
    chip.classList.add('active');
    const val = chip.dataset.gender;
    // Map to select value
    if (val === '男性') genderInput.value = '男';
    else if (val === '女性') genderInput.value = '女';
    else genderInput.value = '其他';
  });
});

// Figma home buttons
document.getElementById("emptyCreateBtn")?.addEventListener("click", () => {
  // No character → go to vrm-maker first, then create after
  window.location.replace(`./vrm-maker/index.html?mode=create&t=${Date.now()}`);
});

document.getElementById("makeCardBtn")?.addEventListener("click", () => {
  const status = sessionStorage.getItem('card_task_status');
  if (status === 'generating') {
    // Go to card-maker loading page with existing taskId
    const taskId = sessionStorage.getItem('card_task_id');
    const characterId = window._currentCharacterId;
    window.location.replace(`./card-maker/index.html?characterId=${encodeURIComponent(characterId || '')}&resumeTaskId=${encodeURIComponent(taskId || '')}&t=${Date.now()}`);
    return;
  }

  if (status === 'done') {
    // Go to result page
    const taskId = sessionStorage.getItem('card_task_id');
    const characterId = window._currentCharacterId;
    sessionStorage.removeItem('card_task_id');
    sessionStorage.removeItem('card_task_status');
    updateMakeCardBtn();
    window.location.replace(`./card-maker/index.html?characterId=${encodeURIComponent(characterId || '')}&taskId=${encodeURIComponent(taskId || '')}&t=${Date.now()}`);
    return;
  }

  // Normal: open card maker
  const characterId = window._currentCharacterId || document.getElementById("currentCharImg")?.dataset?.characterId;
  if (characterId) {
    window.location.replace(`./card-maker/index.html?characterId=${encodeURIComponent(characterId)}&t=${Date.now()}`);
  }
});

// ===== Card task status polling =====
function updateMakeCardBtn() {
  const btn = document.getElementById("makeCardBtn");
  if (!btn) return;
  const img = btn.querySelector("img");
  if (!img) return;
  const status = sessionStorage.getItem('card_task_status');
  if (status === 'generating') {
    img.src = './assets/make_card_busy.png';
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
  } else if (status === 'done') {
    img.src = './assets/make_card_done.png';
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
  } else {
    img.src = './assets/make_card_btn.png';
    btn.style.opacity = '1';
    btn.style.pointerEvents = 'auto';
  }
}

let cardPollTimer = null;
function startCardTaskPoll() {
  stopCardTaskPoll();
  const taskId = sessionStorage.getItem('card_task_id');
  const status = sessionStorage.getItem('card_task_status');
  if (!taskId || status !== 'generating') return;

  updateMakeCardBtn();

  cardPollTimer = setInterval(async () => {
    try {
      const resp = await fetch(getBaseUrl() + '/api/characters/filtered-generate/tasks/' + encodeURIComponent(taskId), {
        headers: { Authorization: 'Bearer ' + getToken() },
      });
      if (!resp.ok) return;
      const task = await resp.json();
      console.log('[Home] card task poll:', task.status);

      if (task.status === 'done') {
        sessionStorage.setItem('card_task_status', 'done');
        sessionStorage.setItem('card_task_result', JSON.stringify(task));
        stopCardTaskPoll();
        updateMakeCardBtn();
      } else if (task.status === 'failed') {
        sessionStorage.removeItem('card_task_id');
        sessionStorage.removeItem('card_task_status');
        stopCardTaskPoll();
        updateMakeCardBtn();
      }
    } catch (e) {
      console.warn('[Home] card poll error:', e);
    }
  }, 5000);
}

function stopCardTaskPoll() {
  if (cardPollTimer) { clearInterval(cardPollTimer); cardPollTimer = null; }
}

// Start polling on page load if there's an active task
updateMakeCardBtn();
startCardTaskPoll();

function goToCardList() {
  const characterId = window._currentCharacterId;
  if (characterId) {
    window.location.replace(`./card-list/index.html?characterId=${encodeURIComponent(characterId)}&t=${Date.now()}`);
  }
}
document.getElementById("memoryCardBtn")?.addEventListener("click", goToCardList);
document.getElementById("viewMoreBtn")?.addEventListener("click", goToCardList);

// Click character image/placeholder → go to vrm editor
function goToVrmMaker() {
  const characterId = window._currentCharacterId;
  if (characterId) {
    window.location.replace(`./vrm-maker/index.html?characterId=${encodeURIComponent(characterId)}&mode=edit&t=${Date.now()}`);
  }
}
document.getElementById("currentCharImg")?.addEventListener("click", goToVrmMaker);
document.getElementById("currentCharPlaceholder")?.addEventListener("click", goToVrmMaker);
document.getElementById("vrmCanvas")?.addEventListener("click", goToVrmMaker);

document.getElementById("editNameBtn")?.addEventListener("click", () => {
  const characterId = window._currentCharacterId;
  if (characterId) {
    openEditCharacterForm(characterId);
  }
});

document.getElementById("currentCharName")?.addEventListener("click", () => {
  const characterId = window._currentCharacterId;
  if (characterId) {
    openEditCharacterForm(characterId);
  }
});
uploadPhotoButton?.addEventListener("click", () => photoInput?.click());
photoInput?.addEventListener("change", () => {
  const file = photoInput.files?.[0];
  if (file) {
    uploadPhoto(file);
  }
});

renderCreateFields();
restoreFormState();

// Form validation: enable submit only when avatar + name + characteristics filled
function updateCreateFormState() {
  const hasAvatar = !!selectedAvatarFile || !!editingCharacterId;
  const hasName = characterNameInput.value.trim().length > 0;
  const charField = document.getElementById("field-characteristics");
  const hasCharacteristics = charField && charField.value.trim().length > 0;
  // In edit mode, allow submit even if characteristics is empty (user may want to clear it)
  const canSubmit = hasAvatar && hasName && (hasCharacteristics || !!editingCharacterId);
  const btn = document.getElementById("submitCharacterButton");
  if (btn) {
    btn.classList.toggle("active", canSubmit);
    btn.disabled = !canSubmit;
  }
}

characterNameInput.addEventListener("input", updateCreateFormState);
// Listen for characteristics field changes (it's dynamically created)
document.getElementById("createFields")?.addEventListener("input", (e) => {
  if (e.target.id === "field-characteristics" || e.target.name === "characteristics") {
    updateCreateFormState();
  }
});

// Initial state: disabled
updateCreateFormState();

// ========== Pending VRM (pre-create flow) ==========
function openVrmDB() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('vrmPending', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('blobs');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function getPendingVrm() {
  try {
    const db = await openVrmDB();
    return new Promise((resolve) => {
      const tx = db.transaction('blobs', 'readonly');
      const req = tx.objectStore('blobs').get('pendingVrm');
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => resolve(null);
    });
  } catch { return null; }
}

async function clearPendingVrm() {
  try {
    const db = await openVrmDB();
    const tx = db.transaction('blobs', 'readwrite');
    tx.objectStore('blobs').delete('pendingVrm');
  } catch {}
}

async function uploadPendingVrm(characterId) {
  const blob = await getPendingVrm();
  if (!blob) return;

  console.log("[PendingVRM] found pending VRM, uploading to character:", characterId, "size:", blob.size);
  const token = getToken();
  const baseUrl = getBaseUrl();

  try {
    const formData = new FormData();
    formData.append('model', blob, 'model.vrm');

    const resp = await fetch(baseUrl + '/api/characters/' + encodeURIComponent(characterId) + '/vrm-model', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token },
      body: formData,
    });

    if (resp.ok) {
      const data = await resp.json();
      console.log("[PendingVRM] uploaded:", data.vrm_model_url);
      await clearPendingVrm();
    } else {
      console.error("[PendingVRM] upload failed:", resp.status);
    }
  } catch (err) {
    console.error("[PendingVRM] upload error:", err);
  }
}

// ========== Boot ==========
if (localStorage.getItem(STORAGE_KEYS.token)) {
  // Check if returning from vrm-maker with pending VRM
  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get('pendingVrm') === 'true') {
    // Auto-open create character form
    resetCreateForm();
    showView(createView);
    setMessage(createMessage, "VRM 已暂存，请填写角色信息后完成创建。", "success");
    // Clean up URL
    history.replaceState(null, '', window.location.pathname);
  } else {
    loadCharacterList();
  }
}

// Fix iOS Safari keyboard dismiss layout issue
if (window.visualViewport) {
  window.visualViewport.addEventListener('resize', () => {
    const createView = document.getElementById('createView');
    if (createView && !createView.hidden) {
      createView.style.height = window.visualViewport.height + 'px';
    }
  });
}
