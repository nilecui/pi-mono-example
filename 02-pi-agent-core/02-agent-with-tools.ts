/**
 * 示例 02-02: Agent 使用工具 (Agent with Tools)
 *
 * 演示如何给 Agent 配置工具，让它自动决定何时调用工具、
 * 处理结果并继续对话。整个工具循环由 Agent 自动管理。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 02-pi-agent-core/02-agent-with-tools.ts
 *   npm run 02:tools
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { Type } from "@mariozechner/pi-ai";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();
console.log(`使用: ${label}\n`);

// ① 定义工具
const tools: AgentTool[] = [
  {
    name: "read_file",
    label: "读取文件",
    description: "读取指定路径的文件内容（模拟）",
    parameters: Type.Object({
      path: Type.String({ description: "文件路径" }),
    }),
    async execute(_id, params) {
      const { path } = params as { path: string };
      console.log(`  [工具执行] read_file: ${path}`);
      const files: Record<string, string> = {
        "config.json": '{"version": "1.0", "debug": true, "port": 3000}',
        "data.txt":    "Hello World\nLine 2\nLine 3",
        "README.md":   "# My Project\n这是一个示例项目。",
      };
      const content = files[path] ?? `错误：文件 "${path}" 不存在`;
      return {
        content: [{ type: "text" as const, text: content }],
        details: { path, found: path in files },
      };
    },
  },
  {
    name: "list_files",
    label: "列出文件",
    description: "列出目录中的文件",
    parameters: Type.Object({
      directory: Type.String({ description: "目录路径" }),
    }),
    async execute(_id, params) {
      const { directory } = params as { directory: string };
      console.log(`  [工具执行] list_files: ${directory}`);
      const result = "config.json, data.txt, README.md";
      return {
        content: [{ type: "text" as const, text: result }],
        details: { directory, files: result.split(", ") },
      };
    },
  },
];

// ② 创建配置了工具的 Agent
const agent = new Agent({
  getApiKey: () => apiKey,
  initialState: {
    systemPrompt: "你是一个代码助手，可以读取文件来回答用户的问题。",
    model,
    thinkingLevel: "off",
    tools,
    messages: [],
    isStreaming: false,
    streamMessage: null,
    pendingToolCalls: new Set(),
  },
});

// ③ 订阅事件
agent.subscribe((event) => {
  switch (event.type) {
    case "message_update":
      if (event.assistantMessageEvent.type === "text_delta") {
        process.stdout.write(event.assistantMessageEvent.delta);
      }
      break;
    case "message_end":
      if (event.message.role === "assistant") process.stdout.write("\n");
      break;
    case "tool_execution_start":
      console.log(`\n  [开始工具: ${event.toolName}]`);
      break;
    case "tool_execution_end":
      console.log(`  [工具完成: ${event.toolName}]`);
      break;
  }
});

const question = "当前目录有哪些文件？请读取 config.json 并告诉我端口号是多少？";
console.log(`用户: ${question}\n`);
process.stdout.write("AI: ");
await agent.prompt(question);

console.log(`\n总共 ${agent.state.messages.length} 条消息（含工具调用结果）`);
