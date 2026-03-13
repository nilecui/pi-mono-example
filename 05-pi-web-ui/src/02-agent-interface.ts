/**
 * 示例 05-02: AgentInterface 自定义布局
 *
 * 当 ChatPanel 的默认布局不满足需求时，使用 AgentInterface。
 * 它只负责聊天区域，布局完全由你控制。
 *
 * 本示例演示：自定义顶栏 + 聊天区域 + 底部状态栏
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { getModel } from "@mariozechner/pi-ai";
import {
  ApiKeyPromptDialog,
  AppStorage,
  ChatPanel,
  createJavaScriptReplTool,
  IndexedDBStorageBackend,
  ProviderKeysStore,
  SessionsStore,
  SettingsStore,
  CustomProvidersStore,
  setAppStorage,
} from "@mariozechner/pi-web-ui";
import { html, render } from "lit";
import "./app.css";

// 初始化存储
const settings = new SettingsStore();
const providerKeys = new ProviderKeysStore();
const sessions = new SessionsStore();
const customProviders = new CustomProvidersStore();

const backend = new IndexedDBStorageBackend({
  dbName: "pi-web-ui-example-02",
  version: 2,
  stores: [
    settings.getConfig(),
    SessionsStore.getMetadataConfig(),
    providerKeys.getConfig(),
    customProviders.getConfig(),
    sessions.getConfig(),
  ],
});

settings.setBackend(backend);
providerKeys.setBackend(backend);
customProviders.setBackend(backend);
sessions.setBackend(backend);

const storage = new AppStorage(settings, providerKeys, sessions, customProviders, backend);
setAppStorage(storage);

// 预配置 CORS 代理（浏览器跨域必需）
await settings.set("proxy.url", "http://localhost:3001");
await settings.set("proxy.enabled", true);

// 状态
let tokenCount = 0;
let status = "就绪";

// 创建 Agent
const agent = new Agent({
  initialState: {
    systemPrompt: "你是一个专业的代码审查助手，用中文回答。",
    model: getModel("minimax-cn", "MiniMax-M2.5"),
    thinkingLevel: "off",
    messages: [],
    tools: [],
  },
});

// 监听 Agent 事件更新状态
agent.subscribe((event: any) => {
  if (event.type === "message_update") {
    status = "AI 正在回复...";
    renderApp();
  }
  if (event.type === "turn_end") {
    tokenCount += event.usage?.totalTokens ?? 0;
    status = "就绪";
    renderApp();
  }
});

// 创建 ChatPanel（这里用 ChatPanel 但自定义外部布局）
const chatPanel = new ChatPanel();

await chatPanel.setAgent(agent, {
  onApiKeyRequired: async (provider: string) => {
    return await ApiKeyPromptDialog.prompt(provider);
  },
  toolsFactory: (_agent, _agentInterface, _artifactsPanel, runtimeProvidersFactory) => {
    const replTool = createJavaScriptReplTool();
    replTool.runtimeProvidersFactory = runtimeProvidersFactory;
    return [replTool];
  },
});

// 渲染函数
const app = document.getElementById("app")!;

function renderApp() {
  render(
    html`
      <div class="w-full h-screen flex flex-col bg-background text-foreground overflow-hidden">
        <!-- 自定义顶栏 -->
        <div class="flex items-center justify-between px-5 py-3 border-b border-border shrink-0">
          <span class="text-sm font-semibold">AI 编程助手</span>
          <span class="text-xs px-3 py-1 rounded-full bg-secondary text-muted-foreground">
            MiniMax-M2.5
          </span>
        </div>

        <!-- 聊天区域（ChatPanel 提供完整功能） -->
        <div class="flex-1 min-h-0">
          ${chatPanel}
        </div>

        <!-- 自定义底部状态栏 -->
        <div class="flex items-center justify-between px-5 py-2 border-t border-border text-xs text-muted-foreground shrink-0">
          <span>${tokenCount} tokens</span>
          <span>${status}</span>
        </div>
      </div>
    `,
    app,
  );
}

renderApp();
