/**
 * 示例 05-04: AI 客服系统
 *
 * 实战示例：在产品页面右下角嵌入一个 AI 客服悬浮窗。
 * 演示如何把 pi-web-ui 嵌入现有网站。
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
  dbName: "pi-web-ui-example-04",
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

// 客服 Agent —— 使用 MiniMax-M2.5（低成本）
const agent = new Agent({
  initialState: {
    systemPrompt: `你是科技未来有限公司的 AI 客服助手。

你的职责：
1. 回答关于"云端数据管理平台"的产品问题
2. 帮助用户解决技术问题（登录、数据导入、API 对接等）
3. 处理常见咨询（价格、功能对比、免费试用）
4. 态度友善，用中文回答，回答简洁不超过 3 句话

产品信息：
- 公司名：科技未来有限公司
- 产品：云端数据管理平台
- 价格：基础版 ¥99/月，专业版 ¥299/月，企业版定制
- 免费试用：14 天
- 客服时间：工作日 9:00-18:00（AI 全天候）

开场白：你好！我是智能客服小云，有什么可以帮您的吗？`,
    model: getModel("minimax-cn", "MiniMax-M2.5"),
    thinkingLevel: "off",
    messages: [],
    tools: [],
  },
});

// 创建 ChatPanel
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

// 悬浮窗状态
let isOpen = true;

const app = document.getElementById("app")!;

function renderApp() {
  render(
    html`
      <!-- 模拟产品页面背景 -->
      <div class="min-h-screen" style="background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);">
        <div class="p-10 text-white">
          <h1 class="text-4xl font-bold mb-2">云端数据管理平台</h1>
          <p class="text-lg opacity-80">科技未来有限公司 - 让数据管理更简单</p>
          <div class="mt-8 space-y-4 max-w-lg">
            <div class="bg-white/10 backdrop-blur rounded-xl p-6">
              <h3 class="font-semibold mb-2">产品亮点</h3>
              <ul class="text-sm space-y-1 opacity-90">
                <li>- 支持 TB 级数据实时处理</li>
                <li>- 可视化数据看板</li>
                <li>- API 对接一键完成</li>
                <li>- 14 天免费试用</li>
              </ul>
            </div>
          </div>
        </div>

        <!-- 客服悬浮窗 -->
        ${isOpen
          ? html`
            <div class="fixed bottom-6 right-6 w-[400px] h-[600px] rounded-2xl overflow-hidden flex flex-col"
                 style="box-shadow: 0 8px 32px rgba(0,0,0,0.3); z-index: 1000;">
              <!-- 客服头部 -->
              <div class="flex items-center gap-3 px-5 py-3 text-white shrink-0" style="background: #0071e3;">
                <span class="text-lg">🤖</span>
                <div>
                  <div class="text-sm font-semibold">智能客服</div>
                  <div class="text-[11px] opacity-80">在线 · 通常秒回</div>
                </div>
                <button class="ml-auto text-white text-xl bg-transparent border-none cursor-pointer hover:opacity-70"
                        @click=${() => { isOpen = false; renderApp(); }}>
                  ×
                </button>
              </div>
              <!-- ChatPanel 聊天区域 -->
              <div class="flex-1 min-h-0 bg-background">
                ${chatPanel}
              </div>
            </div>
          `
          : html`
            <!-- 关闭状态：显示打开按钮 -->
            <button class="fixed bottom-6 right-6 w-14 h-14 rounded-full border-none text-2xl text-white cursor-pointer flex items-center justify-center"
                    style="background: #0071e3; box-shadow: 0 4px 16px rgba(0,113,227,0.4); z-index: 1000;"
                    @click=${() => { isOpen = true; renderApp(); }}>
              💬
            </button>
          `
        }
      </div>
    `,
    app,
  );
}

renderApp();
