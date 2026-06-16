# QQ人 H5 流程规划

## 目标

把当前独立 H5 项目做成一个最小闭环：

1. 账号密码登录
2. 进入角色列表
3. 创建角色
4. 查看角色详情
5. 引导进入 3D VRM 捏脸页
6. 预留上传照片和后端生成接口

当前先不做注册、短信登录、退出登录。

## 页面结构

### 1. 登录页

当前已完成：

- `POST /api/phone/login`
- 请求体：

```json
{
  "phone": "手机号或邮箱",
  "password": "密码"
}
```

- 成功后保存：
  - `localStorage.app_token`
  - `localStorage.app_phone`
  - `localStorage.app_environment_type`

登录成功后进入角色列表页。

### 2. 角色列表页

当前已完成基础版：

- 标题：`QQ人`
- 两列角色列表
- 正方形头像
- 角色名
- 可纵向滚动

后续调整：

- 右上角按钮从 `退出` 改为 `创建角色`
- 不再提供退出登录入口
- 点击角色卡片进入角色详情页

接口：

```text
GET /api/characters?sort=default
Authorization: Bearer <token>
```

返回使用：

- `characters[]._id`
- `characters[].name`
- `characters[].imageUrl`
- 后续详情判断可能还会用到 `characters[].characterBackgroundUrl` 或捏脸相关字段，但最终以详情接口为准。

### 3. 创建角色页

入口：角色列表右上角 `创建角色`。

H5 里先做成一个完整表单，不拆 App 的三步页面，但字段和 App 保持一致。

字段：

```json
{
  "name": "",
  "gender": ["其他"],
  "appearance": "",
  "age": "",
  "birthday": "",
  "openingLine": "",
  "relationWithUser": "",
  "catchPhrase": "",
  "speakingLanguage": "",
  "worldView": "",
  "relationships": "",
  "identity": "",
  "characteristics": "",
  "settings": "",
  "userName": ""
}
```

必填规则按 App 当前逻辑：

- `name` 必填
- `characteristics` 必填
- `avatar` 必传

创建接口和 App 一致：

```text
POST /api/characters
Content-Type: multipart/form-data
Authorization: Bearer <token>
```

multipart 字段：

- `avatar`: 压缩后的头像图片，字段名为 `avatar`
- `character`: JSON 字符串，内容是上面的角色字段

成功响应：

```json
{
  "character": {
    "_id": "...",
    "name": "...",
    "imageUrl": "..."
  }
}
```

创建成功后：

- 不弹 App 那个“立即设计/稍后再说”弹窗
- 直接回角色列表页
- 刷新列表

### 4. 自动生成字段

App 的自动生成接口：

```text
POST /api/characters/enrich
Authorization: Bearer <token>
Content-Type: application/json
```

请求体：

```json
{
  "character": {
    "name": "",
    "gender": ["其他"],
    "speakingLanguage": "",
    "characteristics": "",
    "worldView": "",
    "identity": "",
    "settings": "",
    "catchPhrase": "",
    "appearance": ""
  },
  "targetField": "appearance"
}
```

返回：

```json
{
  "enrichedFields": {
    "appearance": "..."
  }
}
```

H5 表单里给这些字段加“自动生成”按钮：

- `characteristics`
- `appearance`
- `worldView`
- `identity`
- `relationships`
- `settings`
- `userName`
- `relationWithUser`
- `catchPhrase`
- `openingLine`
- `age`

每个按钮只请求自己的 `targetField`，返回后回填对应输入框。

### 5. 角色详情页

入口：角色列表点击角色。

接口：

```text
GET /api/characters/{characterId}
Authorization: Bearer <token>
```

详情展示：

- 头像
- 名称
- 性别
- 年龄
- 性格
- 外貌
- 与用户关系
- 用语习惯
- 世界观
- 身份
- 角色间关系
- 其他设定

详情页底部按钮：

- 如果没有捏脸：`引导捏脸`
- 如果已有捏脸：`修改捏脸`
- 第二个按钮：`上传照片`

“是否已有捏脸”的判断先用：

```text
GET /api/characters/{characterId}/chibi-config
Authorization: Bearer <token>
```

如果返回里有有效 `config` 或 `image_url`，认为已有捏脸。

注意：这里接口名字沿用 App 现在的配置存储接口，但页面不使用旧远端 `/api/chibi-maker/`。

### 6. 3D VRM 捏脸页

这里要用新写的主页 `Web` 按钮跳转的 3D VRM H5，不是旧的远端接口页面。

正确来源：

```text
/Users/zhangfan/Documents/Neurobo-ios-beta/web-vrm-demo
```

以及工程内已打包副本：

```text
/Users/zhangfan/Documents/Neurobo-ios-beta/neurobo-ios/Source/WebVRMDemo
```

需要迁移到当前 H5 项目的目录建议：

```text
/Users/zhangfan/Desktop/neurobo-h5-login/vrm-maker/
```

需要迁移的文件：

```text
index.html
styles.css
app.js
bundle.js
assets/momoko.vrm
package.json
package-lock.json
```

当前能力：

- Three.js + `@pixiv/three-vrm`
- 加载 `momoko.vrm`
- 表情切换
- 静态/动作按钮
- 水平旋转
- 光照和阴影调试

后续要补的捏脸能力：

- 部件配置数据结构
- 部件显示/隐藏
- 颜色配置
- 表情/动作/角度保存
- 导出当前配置 JSON
- 可选导出预览图 dataURL

H5 内部页面跳转：

```text
角色详情页 -> /vrm-maker/index.html?characterId=xxx
```

保存时先预留：

```text
PUT /api/characters/{characterId}/chibi-config
Authorization: Bearer <token>
Content-Type: application/json
```

请求体：

```json
{
  "config": "{...VRM捏脸配置JSON字符串...}",
  "image": "data:image/png;base64,..."
}
```

如果 3D 捏脸接口后续重做，保留一层 H5 方法：

```js
saveVrmConfig(characterId, config, previewImage)
```

后面只替换这个方法里的接口。

### 7. 上传照片

详情页底部 `上传照片` 按钮先实现前端功能：

- 选择图片
- 本地预览
- 压缩到合理尺寸
- 生成 multipart
- 显示上传中 / 成功 / 失败状态

后端接口先预留，具体 URL 等后端定：

```text
POST /api/characters/{characterId}/chibi-from-photo
Authorization: Bearer <token>
Content-Type: multipart/form-data
```

multipart 字段建议：

- `photo`: 用户上传照片
- `character_id`: 角色 ID，可选，如果 URL 已带则不需要
- `config`: 当前捏脸配置，可选

预期返回建议：

```json
{
  "task_id": "...",
  "status": "processing",
  "message": "已提交生成"
}
```

后续如果是异步生成，补轮询：

```text
GET /api/characters/{characterId}/chibi-from-photo/{taskId}
```

或服务端完成后直接更新：

```text
GET /api/characters/{characterId}/chibi-config
```

## 前端路由建议

先不用引入框架，继续单页状态机：

```text
login
character-list
character-create
character-detail
vrm-maker
photo-upload
```

如果后续页面变多，再迁到 Vue / React。

## 文件组织建议

```text
neurobo-h5-login/
  index.html
  styles.css
  app.js
  QQ人H5流程规划.md
  vrm-maker/
    index.html
    styles.css
    app.js
    bundle.js
    assets/
      momoko.vrm
```

## 一次性实现顺序

1. 改列表页右上角按钮为 `创建角色`
2. 新增创建角色表单页
3. 接 `/api/characters/enrich` 自动生成
4. 接 `/api/characters` 创建角色
5. 创建成功回列表并刷新
6. 点击角色进详情页
7. 详情页接 `/api/characters/{id}` 和 `/api/characters/{id}/chibi-config`
8. 迁移 `web-vrm-demo` 到 `vrm-maker`
9. 详情页 `引导捏脸/修改捏脸` 跳转 `vrm-maker`
10. 新增上传照片前端选择/预览/压缩/提交占位接口

