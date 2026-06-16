# H5 登录 Demo

这个目录是独立的账号密码登录 H5。

## 接口

默认按 App 当前生产环境请求：

```text
POST https://backend.neurobo.net/api/phone/login
```

请求体和 App 保持一致：

```json
{
  "phone": "手机号或邮箱",
  "password": "密码"
}
```

登录成功后会把 `token` 保存到 `localStorage.app_token`。

## 本地预览

建议用本地服务打开，避免 `file://` 下接口请求和 CORS 行为不稳定：

```bash
cd /Users/zhangfan/Documents/Neurobo-ios-beta/h5-login-demo
python3 -m http.server 3002
```

然后打开：

```text
http://localhost:3002/
```

如果请求被浏览器拦截，通常是线上接口没有允许 `localhost` 的 CORS，需要后端放开 `http://localhost:3002`，或本地加代理。
