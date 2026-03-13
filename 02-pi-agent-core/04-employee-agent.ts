/**
 * 示例 02-04: Agent 就像"雇了一个员工"
 *
 * 三个核心特征：
 *
 *  ① 记忆  —— Agent 记住所有对话，后续任务可以引用之前的信息
 *  ② 工具  —— Agent 自主决定用哪些工具完成任务，无需你手动调用
 *  ③ 持续工作 —— Agent 在内部自动循环（工具调用 → 整合结果 → 再调用），
 *               直到任务完成才返回，你只需 await agent.prompt(...)
 *
 * 场景：你雇了一个"项目助理"，让他调研三家公司，汇总报告，
 *       然后再追问他之前的调研细节——他都记得。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 02-pi-agent-core/04-employee-agent.ts
 *   npm run 02:employee
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { Type } from "@mariozechner/pi-ai";
import type { AgentTool } from "@mariozechner/pi-agent-core";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();

// ─────────────────────────────────────────────────────────────
// 工具箱：员工能力边界
// ─────────────────────────────────────────────────────────────

// 模拟公司数据库
const companyDB: Record<string, { founded: number; employees: number; revenue: string; product: string }> = {
  "OpenAI":    { founded: 2015, employees: 1700, revenue: "$2B",  product: "ChatGPT / GPT-4" },
  "Anthropic": { founded: 2021, employees:  900, revenue: "$0.5B",product: "Claude" },
  "MiniMax":   { founded: 2021, employees:  600, revenue: "$0.3B",product: "MiniMax-M2 / Talkie" },
};

// 内存便签（员工的草稿本）
const notepad: string[] = [];

const tools: AgentTool[] = [
  // 工具 1：查公司信息
  {
    name: "lookup_company",
    label: "查询公司信息",
    description: "从数据库查询一家公司的基本信息（成立年份、员工数、营收、主要产品）",
    parameters: Type.Object({
      name: Type.String({ description: "公司名称，如 OpenAI" }),
    }),
    async execute(_id, params) {
      const { name } = params as { name: string };
      console.log(`    [工具] lookup_company: ${name}`);
      const data = companyDB[name];
      if (!data) {
        return {
          content: [{ type: "text" as const, text: `未找到公司: ${name}` }],
          details: null,
        };
      }
      const result = `${name}: 成立于${data.founded}年，${data.employees}人，营收${data.revenue}，主要产品: ${data.product}`;
      return {
        content: [{ type: "text" as const, text: result }],
        details: data,
      };
    },
  },

  // 工具 2：写便签（跨工具调用共享状态）
  {
    name: "write_note",
    label: "写便签",
    description: "在草稿本上记录一条笔记，方便后续整合",
    parameters: Type.Object({
      note: Type.String({ description: "要记录的内容" }),
    }),
    async execute(_id, params) {
      const { note } = params as { note: string };
      notepad.push(note);
      console.log(`    [工具] write_note: "${note.slice(0, 40)}..."`);
      return {
        content: [{ type: "text" as const, text: `已记录（共 ${notepad.length} 条笔记）` }],
        details: { noteCount: notepad.length },
      };
    },
  },

  // 工具 3：读便签
  {
    name: "read_notes",
    label: "读便签",
    description: "读取草稿本上所有笔记",
    parameters: Type.Object({}),
    async execute() {
      console.log(`    [工具] read_notes: ${notepad.length} 条`);
      const content = notepad.length === 0
        ? "便签本是空的"
        : notepad.map((n, i) => `${i + 1}. ${n}`).join("\n");
      return {
        content: [{ type: "text" as const, text: content }],
        details: { notes: notepad },
      };
    },
  },

  // 工具 4：计算（比较数据）
  {
    name: "calculate",
    label: "计算",
    description: "执行简单数学计算",
    parameters: Type.Object({
      expression: Type.String({ description: "数学表达式，如 1700 / 900" }),
    }),
    async execute(_id, params) {
      const { expression } = params as { expression: string };
      console.log(`    [工具] calculate: ${expression}`);
      const result = Function(`"use strict"; return (${expression})`)();
      return {
        content: [{ type: "text" as const, text: `${expression} = ${result}` }],
        details: { result },
      };
    },
  },
];

// ─────────────────────────────────────────────────────────────
// 创建 Agent —— 你的"项目助理"
// ─────────────────────────────────────────────────────────────

const agent = new Agent({
  getApiKey: () => apiKey,
  initialState: {
    // 员工的"工作职责说明书"（System Prompt）
    systemPrompt: `你是一个专业的市场调研助理。
执行任务时请：
1. 先用 lookup_company 逐一查询每家公司
2. 用 write_note 记录关键数据
3. 用 calculate 对比数字（如员工数比值）
4. 最后读取便签，整合成完整报告
工作要系统、严谨，不要跳过步骤。`,
    model,
    thinkingLevel: "off",
    tools,
    messages: [],          // 记忆从空开始
    isStreaming: false,
    streamMessage: null,
    pendingToolCalls: new Set(),
  },
});

// 打印 AI 输出
agent.subscribe((event) => {
  if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
    process.stdout.write(event.assistantMessageEvent.delta);
  }
  if (event.type === "message_end" && event.message.role === "assistant") {
    process.stdout.write("\n");
  }
});

// ─────────────────────────────────────────────────────────────
// ① 特征：持续工作
//    Agent 会自动执行：查A → 查B → 查C → 记笔记 → 计算 → 整合报告
//    你只需要 await 一行代码，内部可能经历 5-10 次工具调用
// ─────────────────────────────────────────────────────────────

console.log(`\n使用模型: ${label}`);
console.log("═".repeat(60));
console.log("\n[任务 1] 调研三家 AI 公司，整合成对比报告\n");
console.log("  Agent 工具调用过程:");

await agent.prompt(
  "请调研 OpenAI、Anthropic、MiniMax 三家公司，" +
  "对比它们的员工数量和营收，整合成一份简洁的对比报告。"
);

console.log("\n" + "─".repeat(60));
console.log(`对话历史: ${agent.state.messages.length} 条消息`);

// ─────────────────────────────────────────────────────────────
// ② 特征：记忆
//    第二个问题不需要重新说明背景——Agent 记得刚才调研的内容
// ─────────────────────────────────────────────────────────────

console.log("\n[任务 2] 追问（不重复背景，Agent 靠记忆回答）\n");

await agent.prompt("在这三家公司里，哪家成立最晚？它的主要产品是什么？");

console.log("\n" + "─".repeat(60));
console.log(`对话历史: ${agent.state.messages.length} 条消息（Agent 一直在积累记忆）`);

// ─────────────────────────────────────────────────────────────
// ③ 特征：工具留下副作用（便签）跨轮次保留
// ─────────────────────────────────────────────────────────────

console.log("\n[任务 3] 让 Agent 读取它自己之前写下的便签\n");

await agent.prompt("请读一下你之前记的便签，列出所有条目。");

console.log("\n" + "═".repeat(60));
console.log("【总结】");
console.log(`  最终对话消息数: ${agent.state.messages.length}`);
console.log(`  便签本条数:      ${notepad.length}`);
console.log("\n  员工的三个特征：");
console.log("  ① 记忆 —— messages 数组贯穿所有任务，后问知前答");
console.log("  ② 工具 —— Agent 自主决定调用顺序和次数，你不干预");
console.log("  ③ 持续工作 —— 一次 prompt() 内部完成多轮工具循环");
