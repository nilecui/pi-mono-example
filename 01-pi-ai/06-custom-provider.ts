/**
 * 示例 01-06: 自定义 Provider / Base URL
 *
 * 演示三种方式配置自定义模型：
 *
 * 方式 1 —— 使用内置 MiniMax Provider（推荐）
 *   getModel("minimax", "MiniMax-M2.5") 直接使用，已内置 base_url
 *
 * 方式 2 —— 使用内置 MiniMax-CN Provider（国内接口）
 *   getModel("minimax-cn", "MiniMax-M2.5") 使用 api.minimaxi.com
 *
 * 方式 3 —— 完全自定义 Model 对象（DeepSeek、本地 Ollama 等 OpenAI 兼容接口）
 *   自定义 baseUrl、api 类型，适合任何 OpenAI 兼容的接口
 *
 * 环境变量:
 *   MINIMAX_API_KEY     —— MiniMax 国际版 API Key
 *   MINIMAX_CN_API_KEY  —— MiniMax 国内版 API Key
 *   DEEPSEEK_API_KEY    —— DeepSeek API Key（示例用）
 *   CUSTOM_BASE_URL     —— 自定义接口地址（可选）
 *   CUSTOM_API_KEY      —— 自定义接口 API Key（可选）
 *   CUSTOM_MODEL_ID     —— 自定义模型 ID（可选）
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 01-pi-ai/06-custom-provider.ts
 */

import { completeSimple, getModel, getEnvApiKey, streamSimple } from "@mariozechner/pi-ai";
import type { Model, Context } from "@mariozechner/pi-ai";

const question = "用一句话解释：什么是向量数据库？";

const context: Context = {
  systemPrompt: "你是一个简洁的 AI 助手。",
  messages: [
    {
      role: "user",
      content: question,
      timestamp: Date.now(),
    },
  ],
};

console.log(`问题: ${question}\n`);
console.log("═".repeat(60));

// ─────────────────────────────────────────────────────────────
// 方式 1: 内置 MiniMax（国际版）Provider
// baseUrl: https://api.minimax.io/anthropic
// API: anthropic-messages（与 Claude 相同的 API 格式）
// ─────────────────────────────────────────────────────────────
const minimaxKey = getEnvApiKey("minimax");  // 读取 MINIMAX_API_KEY
if (minimaxKey) {
  console.log("\n[方式 1] MiniMax 国际版 (api.minimax.io)");
  const model = getModel("minimax", "MiniMax-M2.5");
  console.log(`  provider: ${model.provider}, baseUrl: ${model.baseUrl}`);
  try {
    const reply = await completeSimple(model, context, { apiKey: minimaxKey });
    const text = reply.content.filter((c) => c.type === "text").map((c: any) => c.text).join("");
    console.log("  回答:", text);
  } catch (err: any) {
    console.error("  调用失败:", err.message);
  }
} else {
  console.log("\n[方式 1] 跳过 MiniMax 国际版（未设置 MINIMAX_API_KEY）");
}

// ─────────────────────────────────────────────────────────────
// 方式 2: 内置 MiniMax-CN（国内版）Provider
// baseUrl: https://api.minimaxi.com/anthropic
// 适合国内网络直连，无需代理
// ─────────────────────────────────────────────────────────────
const minimaxCnKey = getEnvApiKey("minimax-cn");  // 读取 MINIMAX_CN_API_KEY
if (minimaxCnKey) {
  console.log("\n[方式 2] MiniMax 国内版 (api.minimaxi.com)");
  const model = getModel("minimax-cn", "MiniMax-M2.5");
  console.log(`  provider: ${model.provider}, baseUrl: ${model.baseUrl}`);

  // 使用流式输出
  process.stdout.write("  回答: ");
  const stream = streamSimple(model, context, { apiKey: minimaxCnKey });
  for await (const event of stream) {
    if (event.type === "text_delta") {
      process.stdout.write(event.delta);
    }
    if (event.type === "done") {
      process.stdout.write("\n");
      console.log(`  (tokens: ${event.message.usage.input} in / ${event.message.usage.output} out)`);
    }
    if (event.type === "error") {
      console.error("\n  API 错误:", event.error.errorMessage);
    }
  }
} else {
  console.log("\n[方式 2] 跳过 MiniMax 国内版（未设置 MINIMAX_CN_API_KEY）");
}

// ─────────────────────────────────────────────────────────────
// 方式 3: 完全自定义 Model 对象
// 适合：DeepSeek、Qwen、本地 Ollama、任何 OpenAI 兼容接口
//
// 常用 OpenAI 兼容接口 base_url：
//   DeepSeek:   https://api.deepseek.com/v1
//   Qwen:       https://dashscope.aliyuncs.com/compatible-mode/v1
//   Ollama:     http://localhost:11434/v1
//   自定义:     process.env.CUSTOM_BASE_URL
// ─────────────────────────────────────────────────────────────

// 从环境变量读取自定义配置（也可以直接硬编码）
const customBaseUrl = process.env.CUSTOM_BASE_URL || "https://api.deepseek.com/v1";
const customApiKey  = process.env.CUSTOM_API_KEY  || process.env.DEEPSEEK_API_KEY;
const customModelId = process.env.CUSTOM_MODEL_ID || "deepseek-chat";

if (customApiKey) {
  console.log(`\n[方式 3] 自定义 Provider`);
  console.log(`  baseUrl: ${customBaseUrl}`);
  console.log(`  modelId: ${customModelId}`);

  // 手动构造 Model 对象（openai-completions API 兼容绝大多数自托管接口）
  const customModel: Model<"openai-completions"> = {
    id: customModelId,
    name: customModelId,
    api: "openai-completions",          // OpenAI 兼容格式
    provider: "custom",                  // 任意字符串，用于日志标识
    baseUrl: customBaseUrl,              // 自定义接口地址
    reasoning: false,
    input: ["text"],
    cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
    contextWindow: 65536,
    maxTokens: 8192,
    compat: {
      supportsStore: false,              // 不支持 OpenAI store 字段
      supportsDeveloperRole: false,      // 使用 system 而非 developer role
      supportsUsageInStreaming: true,    // 流式输出时包含用量统计
    },
  };

  try {
    const reply = await completeSimple(customModel, context, { apiKey: customApiKey });
    const text = reply.content.filter((c) => c.type === "text").map((c: any) => c.text).join("");
    console.log("  回答:", text);
    console.log(`  (tokens: ${reply.usage.input} in / ${reply.usage.output} out)`);
  } catch (err: any) {
    console.error("  调用失败:", err.message);
  }
} else {
  console.log("\n[方式 3] 跳过自定义 Provider");
  console.log("  设置以下环境变量来测试：");
  console.log("    CUSTOM_BASE_URL=https://api.deepseek.com/v1");
  console.log("    CUSTOM_API_KEY=sk-...");
  console.log("    CUSTOM_MODEL_ID=deepseek-chat");
  console.log("\n  或直接设置 DeepSeek:");
  console.log("    DEEPSEEK_API_KEY=sk-... tsx 01-pi-ai/06-custom-provider.ts");
}

console.log("\n" + "═".repeat(60));
console.log("提示: 方式 3 适用于任何 OpenAI 兼容接口（DeepSeek/Qwen/Ollama 等）");
