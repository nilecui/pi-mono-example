/**
 * 示例 05-01: ChatPanel 快速上手
 *
 * 最简单的 pi-web-ui 用法：
 *   1. 创建 Agent（使用 MiniMax-M2.5）
 *   2. 创建 ChatPanel
 *   3. 调用 setAgent() 关联
 *   4. 渲染到页面
 *
 * ChatPanel 内置了：模型选择器、会话管理、输入框、消息列表、API Key 管理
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

// ① 初始化存储（IndexedDB）
const settings = new SettingsStore();
const providerKeys = new ProviderKeysStore();
const sessions = new SessionsStore();
const customProviders = new CustomProvidersStore();

const backend = new IndexedDBStorageBackend({
  dbName: "pi-web-ui-example-01",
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

// ② 创建 Agent —— 使用 MiniMax-M2.5 模型
const agent = new Agent({
  initialState: {
    systemPrompt: "你是一个友善的 AI 助手，用中文回答问题。回答简洁清晰。",
    model: getModel("minimax-cn", "MiniMax-M2.5"),
    thinkingLevel: "off",
    messages: [],
    tools: [],
  },
});

// ③ 创建 ChatPanel 并关联 Agent
const chatPanel = new ChatPanel();

await chatPanel.setAgent(agent, {
  // 当需要 API Key 时弹出输入框
  onApiKeyRequired: async (provider: string) => {
    return await ApiKeyPromptDialog.prompt(provider);
  },
  // 配置工具：JavaScript REPL + Artifacts
  toolsFactory: (_agent, _agentInterface, _artifactsPanel, runtimeProvidersFactory) => {
    const replTool = createJavaScriptReplTool();
    replTool.runtimeProvidersFactory = runtimeProvidersFactory;
    return [replTool];
  },
});

// ④ 渲染到页面
const app = document.getElementById("app")!;
render(
  html`
    <div class="w-full h-screen flex flex-col bg-background text-foreground">
      ${chatPanel}
    </div>
  `,
  app,
);
