/**
 * 工具函数：自动检测可用的 API Key，返回第一个可用的 Model + apiKey
 *
 * 按优先级查找：
 *   1. 系统环境变量（ANTHROPIC_API_KEY / MINIMAX_CN_API_KEY 等）
 *   2. pi-agent 配置文件 ~/.pi/agent/auth.json（通过 pi TUI 添加的 key）
 *
 * 如果二者都没有，打印提示后退出。
 */

import { getModel, getEnvApiKey } from "@mariozechner/pi-ai";
import type { Model } from "@mariozechner/pi-ai";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

export interface AutoModelResult {
  model: Model<any>;
  apiKey: string;
  label: string;
}

/** 从 ~/.pi/agent/auth.json 读取 provider 的 API Key */
function readAuthJson(): Record<string, { type: string; key?: string }> {
  const authPath = join(homedir(), ".pi", "agent", "auth.json");
  if (!existsSync(authPath)) return {};
  try {
    return JSON.parse(readFileSync(authPath, "utf-8"));
  } catch {
    return {};
  }
}

/** 读取 pi-agent auth.json 中指定 provider 的 api_key 类型凭据 */
function getAuthJsonApiKey(auth: Record<string, any>, provider: string): string | undefined {
  const cred = auth[provider];
  if (cred?.type === "api_key" && cred.key) return cred.key;
  return undefined;
}

export function autoSelectModel(): AutoModelResult {
  // 预先读取 auth.json（pi TUI 保存的 key）
  const authJson = readAuthJson();

  const candidates = [
    { provider: "anthropic" as const,  modelId: "claude-haiku-4-5-20251001", label: "Anthropic Claude Haiku 4.5" },
    { provider: "google" as const,     modelId: "gemini-2.0-flash",          label: "Google Gemini 2.0 Flash" },
    { provider: "openai" as const,     modelId: "gpt-4o-mini",               label: "OpenAI GPT-4o Mini" },
    { provider: "minimax-cn" as const, modelId: "MiniMax-M2.5",              label: "MiniMax M2.5 (国内)" },
    { provider: "minimax" as const,    modelId: "MiniMax-M2.5",              label: "MiniMax M2.5 (国际)" },
    { provider: "groq" as const,       modelId: "llama-3.3-70b-versatile",   label: "Groq Llama 3.3 70B" },
    { provider: "mistral" as const,    modelId: "mistral-small-latest",      label: "Mistral Small" },
  ];

  // 优先检查 DEEPSEEK_API_KEY（env var）
  const deepseekKey = process.env.DEEPSEEK_API_KEY;
  if (deepseekKey) {
    return {
      model: {
        id: "deepseek-chat",
        name: "DeepSeek Chat",
        api: "openai-completions" as const,
        provider: "deepseek",
        baseUrl: "https://api.deepseek.com/v1",
        reasoning: false,
        input: ["text" as const],
        cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
        contextWindow: 65536,
        maxTokens: 8192,
        compat: { supportsStore: false, supportsDeveloperRole: false },
      },
      apiKey: deepseekKey,
      label: "DeepSeek Chat",
    };
  }

  for (const { provider, modelId, label } of candidates) {
    // 1. 先查环境变量
    const envKey = getEnvApiKey(provider);
    if (envKey) {
      return { model: getModel(provider, modelId as any), apiKey: envKey, label };
    }
    // 2. 再查 auth.json（pi TUI 保存的）
    const authKey = getAuthJsonApiKey(authJson, provider);
    if (authKey) {
      return { model: getModel(provider, modelId as any), apiKey: authKey, label: `${label} (来自 auth.json)` };
    }
  }

  // 都没有，打印帮助信息
  console.error("\n未检测到任何 API Key。可通过以下任意方式配置：\n");
  console.error("方式 A：设置环境变量");
  console.error("  export MINIMAX_CN_API_KEY=你的key    # MiniMax 国内版");
  console.error("  export MINIMAX_API_KEY=你的key       # MiniMax 国际版");
  console.error("  export ANTHROPIC_API_KEY=sk-ant-...  # Anthropic");
  console.error("  export GEMINI_API_KEY=...             # Google Gemini");
  console.error("  export OPENAI_API_KEY=sk-...          # OpenAI");
  console.error("  export DEEPSEEK_API_KEY=sk-...        # DeepSeek");
  console.error("\n  然后重新运行: npm run 01:chat");
  console.error("\n方式 B：使用 pi-agent TUI 添加 key（通过 Settings → API Keys）");
  console.error("  key 会保存在 ~/.pi/agent/auth.json");
  process.exit(1);
}
