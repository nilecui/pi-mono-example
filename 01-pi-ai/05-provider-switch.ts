/**
 * 示例 01-05: 切换不同 Provider (Provider Switch)
 *
 * 演示 pi-ai 统一 API 的优势：相同代码，切换不同厂商的模型。
 * 脚本会自动检测你配置了哪些 API Key，并依次调用所有可用 Provider。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 01-pi-ai/05-provider-switch.ts
 *   npm run 01:switch
 */

import { completeSimple, getModel, getEnvApiKey } from "@mariozechner/pi-ai";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

// 读取 pi-agent auth.json
function readAuthKey(provider: string): string | undefined {
  const authPath = join(homedir(), ".pi", "agent", "auth.json");
  if (!existsSync(authPath)) return undefined;
  try {
    const data = JSON.parse(readFileSync(authPath, "utf-8"));
    const cred = data[provider];
    return cred?.type === "api_key" ? cred.key : undefined;
  } catch { return undefined; }
}

function getKey(provider: string): string | undefined {
  return getEnvApiKey(provider as any) || readAuthKey(provider);
}

const candidates = [
  { provider: "anthropic",  modelId: "claude-haiku-4-5-20251001", label: "Anthropic Claude Haiku" },
  { provider: "google",     modelId: "gemini-2.0-flash",          label: "Google Gemini 2.0 Flash" },
  { provider: "openai",     modelId: "gpt-4o-mini",               label: "OpenAI GPT-4o Mini" },
  { provider: "minimax-cn", modelId: "MiniMax-M2.5",              label: "MiniMax M2.5 (国内)" },
  { provider: "minimax",    modelId: "MiniMax-M2.5",              label: "MiniMax M2.5 (国际)" },
  { provider: "groq",       modelId: "llama-3.3-70b-versatile",   label: "Groq Llama 3.3 70B" },
  { provider: "mistral",    modelId: "mistral-small-latest",      label: "Mistral Small" },
];

const question = "用一句中文解释：什么是大语言模型（LLM）？";
const context = {
  systemPrompt: "你是一个简洁的 AI 助手，回答不超过 2 句话。",
  messages: [{ role: "user" as const, content: question, timestamp: Date.now() }],
};

console.log(`问题: ${question}\n`);
console.log("═".repeat(60));

let testedCount = 0;
for (const { provider, modelId, label } of candidates) {
  const apiKey = getKey(provider);
  if (!apiKey) {
    console.log(`\n[${label}] 跳过（未配置 API Key）`);
    continue;
  }
  testedCount++;
  console.log(`\n[${label}]`);
  try {
    const model = getModel(provider as any, modelId as any);
    const reply = await completeSimple(model, context, { apiKey });
    const text = reply.content.filter((c) => c.type === "text").map((c: any) => c.text).join("");
    console.log("回答:", text);
    console.log(`(tokens: ${reply.usage.input} in / ${reply.usage.output} out)`);
  } catch (err: any) {
    console.error("调用失败:", err.message?.slice(0, 100));
  }
}

console.log("\n" + "═".repeat(60));
if (testedCount === 0) {
  console.log("未检测到任何 API Key，请设置环境变量，如：");
  console.log("  export MINIMAX_CN_API_KEY=你的key");
} else {
  console.log(`共测试了 ${testedCount} 个 Provider，pi-ai 对所有 Provider 使用相同 API。`);
}
