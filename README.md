# 办公助手 Agent

个人办公助手，跑在本地，通过**飞书**与你对话。能力：

- 🧠 **记忆个人信息** —— 记住你的资料、偏好、工作上下文，对话时随取随用
- ⏰ **定时提醒** —— 创建一次性或周期性任务，到点主动在飞书提醒你
- 📊 **数据分析** —— 分析本地 CSV / JSON 文件，回答你的分析问题
- 💬 **即时通信** —— 飞书长连接收发消息，无需公网地址

技术栈：TypeScript · 飞书长连接(WebSocket) · DeepSeek(OpenAI 兼容) · Node 内置 `node:sqlite`

---

## 一、准备飞书自建应用

1. 进入 [飞书开放平台](https://open.feishu.cn/) → 开发者后台 → **创建企业自建应用**。
2. 在「凭证与基础信息」里拿到 **App ID** 和 **App Secret**。
3. **开通机器人能力**：应用功能 → 机器人 → 启用。
4. **权限管理**：开通以下权限（至少）：
   - `im:message`（接收与发送消息）
   - `im:message:send_as_bot`
5. **事件订阅**：
   - 订阅方式选择 **「使用长连接接收事件」**（这样本地无需公网回调地址）。
   - 添加事件：**接收消息 `im.message.receive_v1`**。
6. 发布应用版本，并在你的飞书里把该机器人加为联系人 / 拉入群。

## 二、配置

```bash
cp .env.example .env
# 编辑 .env，填入飞书 App ID/Secret 与 DeepSeek API Key
```

## 三、运行

```bash
npm install
npm run dev      # 开发模式（热重载）
# 或
npm start
```

启动后，在飞书里给机器人发消息即可。例如：

- 「记一下，我的职位是产品经理，每周五要交周报」
- 「每周五下午 4 点提醒我交周报」
- 「明天上午 9 点提醒我开晨会」
- 「帮我看看 ./data/sales.csv，这个月哪天销售额最高？」
- 「列一下我现在有哪些提醒」

---

## 项目结构

```
src/
  index.ts        启动入口：拉起调度器 + 飞书长连接
  config.ts       环境变量与启动校验
  db.ts           node:sqlite 初始化与建表
  feishu.ts       飞书客户端：收发消息、长连接
  agent.ts        DeepSeek 对话循环（function calling）
  scheduler.ts    定时调度：周期(cron) + 一次性(轮询)
  tools/
    index.ts      工具定义(给大模型) + 调度分发
    memory.ts     个人信息记忆 (facts 表)
    tasks.ts      提醒任务 (tasks 表)
    analyze.ts    本地数据文件分析
```

数据存放在 `./data/assistant.db`（SQLite 单文件）。

---

## ⚠️ 已知限制 / 后续可演进

- **本地电脑关机或休眠时，定时提醒不会触发**。若提醒很关键，建议把本服务部署到一台常开的小服务器（或云函数 + 数据库）。
- 对话历史目前只存在内存里，重启清空（个人信息和任务是持久化的）。
- 数据分析目前支持 CSV / JSON；如需 Excel，可加 `xlsx` 库扩展 `analyze.ts`。
- 单用户假设：未做多租户隔离，适合自己用。
