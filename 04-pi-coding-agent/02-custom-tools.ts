/**
 * 示例 04-02: 自定义工具 + 内联扩展 (Custom Tools via Extensions)
 *
 * 演示如何通过扩展系统为 Coding Agent 注册自定义工具。
 * 这是 pi-coding-agent 的推荐方式（相比直接传 tools 数组）。
 *
 * 运行:
 *   ANTHROPIC_API_KEY=sk-... tsx 04-pi-coding-agent/02-custom-tools.ts
 */

import {
  createAgentSession,
  DefaultResourceLoader,
  SessionManager,
} from "@mariozechner/pi-coding-agent";
import { Type } from "@mariozechner/pi-ai";

// ① 用 DefaultResourceLoader + extensionFactories 注册内联扩展
const resourceLoader = new DefaultResourceLoader({
  // 不加载磁盘文件，仅使用代码中定义的扩展
  extensionFactories: [
    (pi) => {
      // ② 通过 pi.registerTool 注册自定义工具
      pi.registerTool({
        name: "get_system_info",
        label: "获取系统信息",
        description: "获取当前系统的基本信息（Node.js 版本、平台等）",
        parameters: Type.Object({}),
        async execute(_toolCallId, _params, _signal, _onUpdate) {
          const info = {
            platform: process.platform,
            nodeVersion: process.version,
            arch: process.arch,
            cwd: process.cwd(),
            pid: process.pid,
          };
          console.log("  [自定义工具执行] get_system_info");
          return {
            content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }],
            details: info,
          };
        },
      });

      pi.registerTool({
        name: "reverse_string",
        label: "反转字符串",
        description: "将输入字符串反转",
        parameters: Type.Object({
          text: Type.String({ description: "要反转的字符串" }),
        }),
        async execute(_toolCallId, params, _signal, _onUpdate) {
          const { text } = params as { text: string };
          const reversed = text.split("").reverse().join("");
          return {
            content: [{ type: "text" as const, text: reversed }],
            details: { original: text, reversed },
          };
        },
      });

      // ③ 也可以监听 Agent 事件
      pi.on("agent_start", async () => {
        console.log("  [扩展] Agent 开始运行");
      });
      pi.on("agent_end", async (event: any) => {
        console.log(`  [扩展] Agent 结束，共 ${event.messages.length} 条消息`);
      });
    },
  ],
});

await resourceLoader.reload();

// ④ 创建 Agent 会话
const { session } = await createAgentSession({
  resourceLoader,
  sessionManager: SessionManager.inMemory(),
});

session.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
});

// ⑤ 发送使用自定义工具的任务
const task = "请获取当前系统信息，并把字符串 'Hello World' 反转一下。";
console.log(`用户: ${task}\n`);
console.log("AI: ");

await session.prompt(task);

console.log("\n");
