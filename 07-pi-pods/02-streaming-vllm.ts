/**
 * 示例 07-02: vLLM 流式输出
 *
 * 演示如何从 vLLM 服务器逐字接收回复（流式），实现打字机效果。
 * 流式在长回复场景下体验更好，用户不必等待完整响应。
 *
 * 运行:
 *   tsx 07-pi-pods/02-streaming-vllm.ts
 */

import { streamSimple } from "@mariozechner/pi-ai";
import type { Model, Context } from "@mariozechner/pi-ai";

const VLLM_BASE_URL = process.env.VLLM_BASE_URL || "http://192.168.12.178:8383/v1";
const MODEL_ID = process.env.VLLM_MODEL_ID || "Qwen2.5-32B-Instruct";

// ① 构造 vLLM Model（和 01 相同）
const vllmModel: Model<"openai-completions"> = {
  id: MODEL_ID,
  name: MODEL_ID,
  api: "openai-completions",
  provider: "vllm",
  baseUrl: VLLM_BASE_URL,
  reasoning: false,
  input: ["text"],
  cost: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
  contextWindow: 32768,
  maxTokens: 4096,
  compat: {
    supportsStore: false,
    supportsDeveloperRole: false,
    supportsUsageInStreaming: true,
  },
};

// ② 问一个需要较长回复的问题
const context: Context = {
  systemPrompt: "你是一个技术教练，擅长用简洁的中文解释复杂概念。",
  messages: [
    {
      role: "user",
      content: "请用 5 个要点，解释为什么企业要自己部署大语言模型而不是直接用云 API？",
      timestamp: Date.now(),
    },
  ],
};

console.log(`vLLM: ${VLLM_BASE_URL} | 模型: ${MODEL_ID}\n`);
console.log("问题: 为什么企业要自己部署大语言模型？\n");
console.log("AI 正在输出（流式）:\n");

// ③ 流式调用 —— 逐字输出
const eventStream = streamSimple(vllmModel, context, { apiKey: "not-needed" });

for await (const event of eventStream) {
  switch (event.type) {
    case "text_delta":
      process.stdout.write(event.delta);       // ← 逐字打印，不换行
      break;

    case "done":
      const msg = event.message;
      console.log("\n\n--- 完成 ---");
      console.log(`停止原因: ${event.reason}`);
      console.log(`tokens: ${msg.usage.input} in / ${msg.usage.output} out`);
      break;

    case "error":
      console.error("\nvLLM 错误:", event.error.errorMessage);
      break;
  }
}
