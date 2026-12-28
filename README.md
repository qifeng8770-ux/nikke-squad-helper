# 胜利女神双服截图配队助手（NIKKE Squad Helper）

支持 **国服《胜利女神：新的希望》** 与 **国际服《NIKKE》** 双区服隔离的截图识图与全玩法自动配队工具：上传 1~6 张游戏内妮姬列表截图，服务端用 `sharp` 智能切片后调用多视觉模型识别你的 Box，结合唯一权威规则引擎即时生成 **主线推图 / 拦截战 / 单人突袭 5 队 / 联盟突袭 3 刀 / 竞技场 PVP / 企业塔 4 塔** 完整配队、爆裂循环校验、缺卡诊断、AI 指挥官点评与高清配队分享海报。

## 核心特性

- **双服独立权威数据与规则**：国服实装标记、国服特调加成说明与独立评分，双服 Box 互不串台。
- **真实 20s 爆裂循环引擎**：完整处理黑白兔（布兰儿 60s → 20s 降 CD）、蒂亚 2-1-2 重置轴、小红帽全阶位、拉毗：小红帽 B1/B3 灵活切位，以及个突 5 队 / 联盟 3 刀 / 特竞 3 队 0 重复强互斥。
- **纯内存高清切片识图**：手机竖屏长截图自动裁去顶部 7% 状态栏和底部 5% 导航栏，按 2~3 段带 14% 垂直重叠切成宽 ≤ 1280px 高清 JPEG，纯内存处理绝不落盘。
- **多视觉模型自由切换**：支持智谱免费 `GLM-4V-Flash`（国内直连推荐，亦可选 `glm-4.6v-flash`）、阿里云通义千问 `Qwen-VL`、Google `Gemini 3.5 Flash-Lite`；服务端默认锁定官方 HTTPS 端点防 SSRF，也支持前端右上角填入临时 Key（仅存本地浏览器，服务端绝不落盘、不打印日志）。
- **无 Key 也能完整体验**：内置双服示例 Box 一键加载，AI 指挥官顾问在未配置 Key 或模型异常时自动优雅降级为本地规则引擎点评。

## 本地快速启动

环境要求：Node.js `>= 20`（推荐 22 LTS）。

```bash
# 1. 安装依赖（仅 express / multer / sharp）
npm install

# 2. 复制环境变量模板（可选：不填 Key 也可体验示例 Box 与规则顾问）
cp .env.example .env

# 3. 启动服务（默认监听 http://localhost:3880）
npm start
```

开发热重载模式：

```bash
npm run dev
```

运行全量自动化单测与数据同步校验：

```bash
npm test
npm run sync:roster
```

## 获取免费智谱 GLM-4V-Flash API Key

智谱开放平台的 `glm-4v-flash`（默认免费视觉模型，已实测真机 6 张截图 12 切片约 25s 跑通，也支持在 `.env` 中切换为 `glm-4.6v-flash`）与 `glm-4-flash`（文字顾问）目前提供免费调用额度，且国内服务器与本地网络均可直连：

1. 打开智谱 AI 开放平台：[https://open.bigmodel.cn/](https://open.bigmodel.cn/) 并完成注册/登录。
2. 进入控制台右上角 **「API 密钥」** 页面，点击创建新的 API Key 并复制。
3. 使用方式二选一：
   - **服务端全局配置**：写入 `.env` 的 `ZHIPU_API_KEY=你的Key` 后重启服务；
   - **浏览器临时配置**：打开页面右上角 **「模型/Key 设置」** 粘贴保存，Key 仅保存在你的浏览器本地存储中，请求时通过请求头转发给模型接口，服务端不存库、不写日志。

## 真实截图测试建议

为了获得接近 100% 的识别准确率，截游戏图时建议注意以下几点：

1. **在游戏内「妮姬」→「列表」界面截图**：优先切到 **按战力或稀有度排序** 的网格视图，避免弹窗或对话遮挡角色名。
2. **竖屏翻页多截几张**：本系统会自动对竖屏长图做 2~3 段带 14% 重叠切片并跨图自动去重，一次最多可上传 **6 张**（单张 ≤ 12MB），无需手动拼接长图。
3. **先选好区服再识图**：国服选「国服 · 新的希望」，国际服选「国际服」——系统会把当前区服的标准角色名白名单注入视觉模型 Prompt，并自动隔离未实装的跨服角色。
4. **5 秒核对微调**：识图完成后会自动展开 Box 面板并高亮本次新增命中的角色，若有极少数皮肤/模糊头像漏识，点一下卡片即可补齐；对已开珍藏品的角色点亮小星星即可实时重算评分。

## 腾讯云一键部署（Docker + Nginx HTTPS）

适用于腾讯云轻量应用服务器（Lighthouse）或 CVM（推荐 Ubuntu 22.04 / 24.04 或 Docker 应用镜像）：

```bash
# 1. 上传或克隆项目到服务器目录（例如 /opt/nikke-squad-helper）
cd /opt/nikke-squad-helper

# 2. 配置环境变量（可选填入 ZHIPU_API_KEY / QWEN_API_KEY）
cp .env.example .env
vim .env

# 3. 执行一键构建与启动脚本
bash deploy/deploy-tencent.sh
```

配置域名与 HTTPS（Nginx 反向代理）：

```bash
# 复制模板并修改其中的域名与 SSL 证书路径
sudo cp deploy/nginx-nikke.conf /etc/nginx/conf.d/nikke.conf
sudo vim /etc/nginx/conf.d/nikke.conf

# 校验并重载 Nginx
sudo nginx -t && sudo nginx -s reload
```

> 提示：Nginx 配置已预设 `client_max_body_size 50M` 与 `proxy_read_timeout 120s`，确保多张高清截图上传与视觉模型并发识别不超时。

## Antigravity Cloud Run 部署

本仓库根目录下已提供标准 `Dockerfile`，原生遵循 Cloud Run 端口注入规范（自动监听 `process.env.PORT || 3880`，并绑定 `0.0.0.0`）：

1. 直接使用根目录 `Dockerfile` 构建镜像并部署至 Cloud Run 服务（建议内存 ≥ 512MiB，CPU ≥ 1，请求超时设为 120s）。
2. 在 Cloud Run 环境变量中按需配置 `ZHIPU_API_KEY`、`QWEN_API_KEY` 或 `GEMINI_API_KEY`（也可以留空，由用户在前端界面填入自己的 Key）。
3. 健康检查路径配置为 `GET /api/health`。

## 主要接口一览

| 接口 | 方法 | 说明 |
| --- | --- | --- |
| `/api/health` | `GET` | 返回服务版本、三家视觉模型配置状态与是否处于 Demo 模式 |
| `/api/roster?server=cn\|global` | `GET` | 返回指定区服权威角色库、示例 Box 与属性/企业/武器元数据 |
| `/api/events?server=cn\|global` | `GET` | 返回指定区服当期活动摘要、即将上新妮姬与限时礼包码情报 |
| `/api/recognize` | `POST` | `multipart/form-data` 上传 `images`（1~6 张）执行切片识图与权威名校验 |
| `/api/squads` | `POST` | 接收 `{ server, ownedIds, treasureIds, bossElement }` 计算六大玩法配队 |
| `/api/ai-advice` | `POST` | AI 指挥官顾问点评（无 Key 或上游异常自动降级本地权威规则点评） |
