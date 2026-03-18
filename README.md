# pi-mono 课程示例

每个示例都是独立的 TypeScript 文件，用 `tsx` 直接运行，无需编译。

## 快速开始

```bash
# 1. 在 monorepo 根目录安装依赖并构建（首次需要）
cd /path/to/pi-mono
npm install && npm run build

# 2. 进入示例目录
cd course/examples

# 3. 设置 API Key（任选一个即可）
export MINIMAX_CN_API_KEY=你的key   # MiniMax 国内版（推荐，国内直连）
export MINIMAX_API_KEY=你的key      # MiniMax 国际版
export ANTHROPIC_API_KEY=sk-ant-... # Anthropic Claude
export GEMINI_API_KEY=...            # Google Gemini
export OPENAI_API_KEY=sk-...         # OpenAI
export DEEPSEEK_API_KEY=sk-...       # DeepSeek

# 4. 运行任意示例
npm run 01:chat
npm run 02:employee
npm run 06:prompt
npm run 07:connect
```

> **提示**：所有示例会自动检测已配置的 API Key，无需修改代码。
> 将 `export ...` 加入 `~/.zshrc` 可永久生效。
> 模块 06（pi-mom）和模块 07（pi-pods）部分示例不需要 API Key，可直接运行。

---

## 模块 01：pi-ai — 统一 LLM API

> 核心思想：用同一套 API 调用任意 AI 厂商，屏蔽底层差异。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 01:chat` | `01-simple-chat.ts` | 最简单的一问一答，理解 `completeSimple()` |
| `npm run 01:stream` | `02-streaming.ts` | 流式输出，逐字打印（打字机效果） |
| `npm run 01:tools` | `03-tool-calling.ts` | 工具调用循环：天气查询 + 数学计算 |
| `npm run 01:multiturn` | `04-multi-turn.ts` | 多轮对话，手动维护 messages 历史 |
| `npm run 01:switch` | `05-provider-switch.ts` | 自动检测并依次调用所有可用 Provider |
| `npm run 01:custom` | `06-custom-provider.ts` | 自定义 base_url：MiniMax / DeepSeek / Ollama |

**核心 API 速查：**

```typescript
import { getModel, completeSimple, streamSimple } from "@mariozechner/pi-ai";

const model = getModel("minimax-cn", "MiniMax-M2.5");

// 等待完整回复
const reply = await completeSimple(model, context, { apiKey });

// 流式逐字回复
for await (const event of streamSimple(model, context, { apiKey })) {
  if (event.type === "text_delta") process.stdout.write(event.delta);
}
```

---

## 模块 02：pi-agent-core — Agent 运行时

> 核心思想：Agent 就像"雇了一个员工"——有记忆、能用工具、持续工作。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 02:agent` | `01-basic-agent.ts` | 最简 Agent，自动维护对话历史 |
| `npm run 02:tools` | `02-agent-with-tools.ts` | Agent + 工具：文件读取模拟 |
| `npm run 02:events` | `03-agent-events.ts` | 监听所有事件，理解 Agent 生命周期 |
| `npm run 02:employee` | `04-employee-agent.ts` | **核心示例**：体现记忆/工具/持续工作三特征 |
| `npm run 02:state` | `05-state-management.ts` | Agent 状态管理与持久化 |

**"员工"类比：**

| 真实员工 | Agent 对应 |
|---------|-----------|
| 工作记忆 | `agent.state.messages`（自动累积） |
| 工具/技能 | `AgentTool[]`（自主决定调用时机） |
| 草稿本 | 工具内部共享状态 |
| 持续完成任务 | `await agent.prompt(...)` 内部自动循环工具调用 |

**核心 API 速查：**

```typescript
import { Agent } from "@mariozechner/pi-agent-core";

const agent = new Agent({
  getApiKey: () => apiKey,
  initialState: { systemPrompt, model, tools, messages: [], ... },
});

// 订阅事件（流式输出、工具调用等）
agent.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta")
    process.stdout.write(event.assistantMessageEvent.delta);
});

// 发送任务（Agent 自动完成工具循环，直到任务结束）
await agent.prompt("调研三家公司并出报告");
// ↑ Agent 内部可能执行了 8 次工具调用，你只需等这一行

// 继续追问（Agent 记得上面的对话）
await agent.prompt("哪家公司成立最晚？");
```

---

## 模块 03：pi-tui — 终端 UI 框架

> 核心思想：差分渲染的终端 UI，组件化开发，支持键盘交互。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 03:tui` | `01-hello-tui.ts` | 自定义 Component：计数器 + 进度条 |
| `npm run 03:list` | `02-list-component.ts` | 内置 SelectList 组件，键盘导航选择 |

> **注意**：TUI 需要真实终端（TTY），不能通过管道或重定向运行。

**核心规则：`render()` 输出必须精确匹配宽度**

```typescript
import { visibleWidth, truncateToWidth } from "@mariozechner/pi-tui";

render(width: number): string[] {
  // 中文/emoji 是双宽字符，必须用 visibleWidth() 度量，不能用 .length
  const content = "你好 World";
  const vw = visibleWidth(content);       // = 9（"你好"各占2列）
  const truncated = truncateToWidth(content, width - 2);  // 按列数裁剪
  return [`│${truncated}${" ".repeat(width - 2 - visibleWidth(truncated))}│`];
}
```

**核心 API 速查：**

```typescript
import { TUI, ProcessTerminal, SelectList } from "@mariozechner/pi-tui";

const terminal = new ProcessTerminal();
const tui = new TUI(terminal);

// 添加自定义组件
tui.addChild(myComponent);
tui.setFocus(myComponent);   // 获得焦点的组件接收键盘输入
tui.start();                  // 开始监听输入和窗口变化

// 全局键盘监听
tui.addInputListener((data) => {
  if (data === "q") { tui.stop(); terminal.stop(); process.exit(0); }
});

// 定时刷新
setInterval(() => { tui.requestRender(); }, 200);
```

---

## 模块 04：pi-coding-agent — AI 编程助手

> 核心思想：基于 pi-agent-core，预置了文件读写/bash/grep 等编程工具链。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 04:minimal` | `01-minimal.ts` | 一行创建具备完整工具链的 Agent |
| `npm run 04:tools` | `02-custom-tools.ts` | 通过扩展系统注册自定义工具 |

**核心 API 速查：**

```typescript
import { createAgentSession, SessionManager } from "@mariozechner/pi-coding-agent";

const { session } = await createAgentSession({
  sessionManager: SessionManager.inMemory(),
});

// session 等同于 Agent，但内置了 read/write/bash/grep 等工具
await session.prompt("当前目录有哪些 TypeScript 文件？");
```

---

## 模块 05：pi-web-ui — 浏览器 AI 聊天界面

> 核心思想：把 AI 对话能力嵌入任何 Web 应用，一行 HTML 标签搞定。

| 脚本 | 文件 | 说明 |
|------|------|------|
| 浏览器打开 | `01-chat-panel.html` | ChatPanel 一行代码嵌入完整聊天界面 |
| 浏览器打开 | `02-agent-interface.html` | AgentInterface 自定义三栏布局 |
| `npm run 05:proxy` | `03-cors-proxy.ts` | CORS 代理服务器（浏览器跨域必需） |
| 浏览器打开 | `04-customer-service.html` | AI 客服悬浮窗实战示例 |

**运行方式：**

```bash
# 1. 先启动 CORS 代理（新终端窗口）
npm run 05:proxy

# 2. 用 HTTP 服务器提供 HTML 文件
npx serve 05-pi-web-ui/

# 3. 打开浏览器访问 http://localhost:3000/01-chat-panel.html
```

> **注意**：HTML 示例需要浏览器运行，不是 tsx 脚本。先启动 CORS 代理再打开页面。

---

## 模块 06：pi-mom — Slack AI 助手

> 核心思想：一个运行在 Slack 中的 AI Bot，具备记忆、事件驱动和工具调用能力。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 06:prompt` | `01-system-prompt.ts` | 系统提示词动态构建（离线演示，无需 Slack/API Key） |
| `npm run 06:events` | `02-event-system.ts` | 事件系统：immediate / one-shot / periodic 三种事件 |
| `npm run 06:memory` | `03-memory-and-tools.ts` | 双层记忆结构 + 5 个工具 + context.jsonl vs log.jsonl |

> **注意**：所有 06 示例均为离线演示，不需要 Slack 连接，也不需要 API Key。

**核心设计：**

| 概念 | 说明 |
|------|------|
| 双层记忆 | `MEMORY.md`（全局共享） + `<channelId>/MEMORY.md`（频道专属） |
| 事件驱动 | JSON 文件写入 `events/` 目录即触发，支持即时/定时/周期三种类型 |
| 工具集 | bash / read / write / edit / attach，每个工具都有 `label` 参数显示进度 |
| 沙箱模式 | Docker（生产推荐）或 Host（开发便捷） |
| `[SILENT]` | 周期事件无需上报时，Agent 回复 `[SILENT]`，Bot 不发送任何消息 |

---

## 模块 07：pi-pods — 自托管模型部署

> 核心思想：用 pi-ai 统一 API 连接自托管的 vLLM 服务器，零 API 费用运行大模型。

| 脚本 | 文件 | 说明 |
|------|------|------|
| `npm run 07:connect` | `01-connect-vllm.ts` | 连接本地 vLLM（OpenAI 兼容接口），一问一答 |
| `npm run 07:stream` | `02-streaming-vllm.ts` | vLLM 流式输出，逐字打印 |
| `npm run 07:tools` | `03-tool-calling-vllm.ts` | vLLM 工具调用（Qwen2.5 原生支持 Function Calling） |
| `npm run 07:router` | `04-multi-model-router.ts` | 多模型路由器：根据任务类型自动选择模型 |

**前置条件：**

```bash
# vLLM 服务器需要已启动（本地或远程 GPU 服务器）
export VLLM_BASE_URL=http://your-gpu:8000/v1   # 默认 http://192.168.12.178:8383/v1
export VLLM_MODEL_ID=Qwen2.5-32B-Instruct      # 可选，指定模型名

npm run 07:connect
```

**核心 API 速查：**

```typescript
import { completeSimple, streamSimple } from "@mariozechner/pi-ai";
import type { Model } from "@mariozechner/pi-ai";

// 构造指向 vLLM 的 Model 对象
const vllmModel: Model<"openai-completions"> = {
  id: "Qwen2.5-32B-Instruct",
  name: "Qwen2.5-32B-Instruct",
  api: "openai-completions",        // ← vLLM 兼容 OpenAI 格式
  provider: "vllm",
  baseUrl: "http://your-gpu:8000/v1", // ← 指向你的 vLLM 服务器
  // ...其他配置
};

// 调用方式和 Claude/GPT 完全一致！
const reply = await completeSimple(vllmModel, context, { apiKey: "not-needed" });
```

---

## 支持的 API Key 环境变量

| Provider | 环境变量 | 备注 |
|---------|---------|------|
| MiniMax 国内版 | `MINIMAX_CN_API_KEY` | 国内直连，推荐 |
| MiniMax 国际版 | `MINIMAX_API_KEY` | 需访问 api.minimax.io |
| Anthropic | `ANTHROPIC_API_KEY` | Claude 系列 |
| Google | `GEMINI_API_KEY` | Gemini 系列 |
| OpenAI | `OPENAI_API_KEY` | GPT 系列 |
| DeepSeek | `DEEPSEEK_API_KEY` | OpenAI 兼容接口 |
| Groq | `GROQ_API_KEY` | 高速推理 |
| Mistral | `MISTRAL_API_KEY` | 欧洲厂商 |
| 自定义接口 | `CUSTOM_BASE_URL` + `CUSTOM_API_KEY` | 见 `01:custom` |
| vLLM 自托管 | `VLLM_BASE_URL` + `VLLM_MODEL_ID` | 见 `07:connect` |

## 常见问题

**Q: 运行报错 "Cannot find package"**
```bash
# 回到根目录重新安装和构建
cd /path/to/pi-mono && npm install && npm run build
```

**Q: 示例提示"未检测到任何 API Key"**
```bash
export MINIMAX_CN_API_KEY=你的key
# 或一行运行：
MINIMAX_CN_API_KEY=你的key npm run 01:chat
```

**Q: TUI 显示乱码或宽度错误**
- 确保终端支持 UTF-8（推荐 iTerm2 / Alacritty）
- 自定义组件中使用 `visibleWidth()` 而非 `.length` 度量宽度

**Q: Agent 示例没有调用工具**
- 部分模型对工具调用支持有限，可尝试换用 Claude 或 GPT-4o
- 检查工具的 `description` 是否清晰，AI 靠描述决定是否调用
