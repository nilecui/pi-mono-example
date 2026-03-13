/**
 * 示例 01-02: 流式输出 (Streaming)
 *
 * 演示如何逐字接收 AI 回复，实现打字机效果。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 01-pi-ai/02-streaming.ts
 *   npm run 01:stream
 */

import { streamSimple } from "@mariozechner/pi-ai";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}\n`);

const context = {
  systemPrompt: "你是一个会写故事的 AI，回答要有创意。",
  messages: [
    {
      role: "user" as const,
      content: "写一个关于程序员和 AI 的三句话短故事。",
      timestamp: Date.now(),
    },
  ],
};

console.log("AI 正在输出（流式）:\n");

// streamSimple 返回一个异步可迭代的事件流
const eventStream = streamSimple(model, context, { apiKey });

for await (const event of eventStream) {
  switch (event.type) {
    case "start":
      process.stdout.write("[开始]\n");
      break;

    case "text_delta":
      // 收到一个文字片段，立即打印（不换行）
      process.stdout.write(event.delta);
      break;

    case "text_end":
      process.stdout.write("\n");
      break;

    case "thinking_delta":
      // 思考过程（支持推理的模型才有，如 MiniMax-M2）
      process.stdout.write(`[思考] ${event.delta}`);
      break;

    case "done":
      const msg = event.message;
      console.log("\n--- 完成 ---");
      console.log(`停止原因: ${event.reason}`);
      console.log(`tokens: ${msg.usage.input} in / ${msg.usage.output} out`);
      break;

    case "error":
      console.error("\nAPI 错误:", event.error.errorMessage);
      break;
  }
}
