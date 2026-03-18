/**
 * 示例 07-01: 连接本地 vLLM 服务器
 *
 * 演示如何用 pi-ai 连接到自己部署的 vLLM 服务器（OpenAI 兼容接口）。
 * 这是 pi-pods 的核心使用场景：用 OpenAI 兼容 API 调用自托管模型。
 *
 * 前置条件:
 *   - vLLM 服务器已启动（本地或远程 GPU 服务器）
 *   - 设置 VLLM_BASE_URL 环境变量（默认 http://192.168.12.178:8383/v1）
 *
 * 运行:
 *   tsx 07-pi-pods/01-connect-vllm.ts
 *   VLLM_BASE_URL=http://your-gpu:8000/v1 tsx 07-pi-pods/01-connect-vllm.ts
 */

import { completeSimple } from "@mariozechner/pi-ai";
import type { Model, Context } from "@mariozechner/pi-ai";

// ① 配置 vLLM 服务器地址和模型
const VLLM_BASE_URL = process.env.VLLM_BASE_URL || "http://192.168.12.178:8383/v1";
const MODEL_ID = process.env.VLLM_MODEL_ID || "Qwen2.5-32B-Instruct";

console.log(`vLLM 服务器: ${VLLM_BASE_URL}`);
console.log(`模型: ${MODEL_ID}\n`);

// ② 构造自定义 Model 对象 —— 指向 vLLM 的 OpenAI 兼容接口
const vllmModel: Model<"openai-completions"> = {
  id: MODEL_ID,
  name: MODEL_ID,
  api: "openai-completions",           // ← vLLM 兼容 OpenAI 格式
  provider: "vllm",
  baseUrl: VLLM_BASE_URL,             // ← 指向你的 vLLM 服务器
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },  // 自托管无 API 费用
  contextWindow: 32768,
  maxTokens: 4096,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsUsageInStreaming: true,
  },
};

// ③ 构造对话上下文
const context: Context = {
  systemPrompt: "你是一个运行在本地 GPU 服务器上的 AI 助手，回答简洁准确。",
  messages: [
    {
      role: "user",
      content: "用一句话解释：什么是 vLLM？它和 Ollama 有什么区别？",
      timestamp: Date.now(),
    },
  ],
};

console.log("问题: 什么是 vLLM？它和 Ollama 有什么区别？\n");
console.log("正在调用本地 vLLM...\n");

// ④ 调用 —— 和调用 Claude/GPT 完全相同的 API！
const reply = await completeSimple(vllmModel, context, {
  apiKey: "not-needed",                // vLLM 默认不需要 API Key
});

const text = reply.content
  .filter((c) => c.type === "text")
  .map((c) => (c as { type: "text"; text: string }).text)
  .join("");

console.log("AI 回复:", text);
console.log("\n--- 使用量 ---");
console.log(`输入 tokens: ${reply.usage.input}`);
console.log(`输出 tokens: ${reply.usage.output}`);
console.log("费用: $0（自托管，零 API 费用！）");
