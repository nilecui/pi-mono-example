/**
 * 示例 01-04: 多轮对话 (Multi-turn Conversation)
 *
 * 演示如何维护对话历史，实现连续的多轮问答。
 * 通过 readline 从终端读取用户输入（输入 exit 退出）。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 01-pi-ai/04-multi-turn.ts
 *   npm run 01:multiturn
 */

import * as readline from "node:readline";
import { streamSimple } from "@mariozechner/pi-ai";
import type { Context, UserMessage, AssistantMessage } from "@mariozechner/pi-ai";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}`);
console.log('多轮对话示例（输入 "exit" 退出）\n');

const context: Context = {
  systemPrompt: "你是一个友好的 AI 助手。记住对话历史，保持连贯回答。",
  messages: [],
};

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });

function ask(prompt: string): Promise<string> {
  return new Promise((resolve) => rl.question(prompt, resolve));
}

while (true) {
  const userInput = await ask("你: ");

  if (userInput.toLowerCase() === "exit") {
    console.log(`\n对话结束，共 ${context.messages.length} 条消息。`);
    rl.close();
    break;
  }

  const userMsg: UserMessage = { role: "user", content: userInput, timestamp: Date.now() };
  context.messages.push(userMsg);

  process.stdout.write("AI: ");
  const stream = streamSimple(model, context, { apiKey });
  for await (const event of stream) {
    if (event.type === "text_delta") process.stdout.write(event.delta);
    if (event.type === "done") {
      process.stdout.write("\n");
      context.messages.push(event.message as AssistantMessage);
    }
    if (event.type === "error") console.error("\nAPI 错误:", event.error.errorMessage);
  }

  console.log(`  [历史: ${context.messages.length} 条]\n`);
}
