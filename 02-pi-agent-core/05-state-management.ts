/**
 * 示例 02-05: Agent 状态管理 (State Management)
 *
 * pi-agent-core 的状态管理分三类：
 *
 *  ① 读取状态   —— agent.state.*（只读快照）
 *  ② 修改配置   —— setModel / setSystemPrompt / setTools / setThinkingLevel
 *  ③ 操控消息   —— clearMessages / replaceMessages / appendMessage / abort / reset
 *
 * 场景：模拟一个"客服 Agent"在不同阶段切换角色和上下文。
 *
 * 运行:
 *   MINIMAX_CN_API_KEY=... tsx 02-pi-agent-core/05-state-management.ts
 *   npm run 02:state
 */

import { Agent } from "@mariozechner/pi-agent-core";
import { getModel, Type } from "@mariozechner/pi-ai";
import type { AgentTool, AgentMessage } from "@mariozechner/pi-agent-core";
import { autoSelectModel } from "../_utils/auto-model.js";

const { model, apiKey, label } = autoSelectModel();

// ─────────────────────────────────────────────────────────────
// 工具集：两套不同业务场景
// ─────────────────────────────────────────────────────────────

const salesTools: AgentTool[] = [
  {
    name: "get_product_price",
    label: "查询产品价格",
    description: "查询产品的价格和促销信息",
    parameters: Type.Object({ product: Type.String() }),
    async execute(_id, params) {
      const { product } = params as { product: string };
      const prices: Record<string, string> = {
        "基础版": "¥99/月",
        "专业版": "¥299/月",
        "企业版": "¥999/月",
      };
      return {
        content: [{ type: "text" as const, text: prices[product] ?? "产品不存在" }],
        details: {},
      };
    },
  },
];

const supportTools: AgentTool[] = [
  {
    name: "get_ticket_status",
    label: "查询工单状态",
    description: "根据工单号查询处理状态",
    parameters: Type.Object({ ticketId: Type.String() }),
    async execute(_id, params) {
      const { ticketId } = params as { ticketId: string };
      return {
        content: [{ type: "text" as const, text: `工单 ${ticketId}: 处理中，预计 2 小时内完成` }],
        details: {},
      };
    },
  },
];

// ─────────────────────────────────────────────────────────────
// 辅助函数
// ─────────────────────────────────────────────────────────────

function printState(agent: Agent, tag: string) {
  const s = agent.state;
  console.log(`\n[状态快照 - ${tag}]`);
  console.log(`  systemPrompt : "${s.systemPrompt.slice(0, 30)}..."`);
  console.log(`  model        : ${s.model.id} (${s.model.provider})`);
  console.log(`  tools        : [${s.tools.map((t) => t.name).join(", ")}]`);
  console.log(`  messages     : ${s.messages.length} 条`);
  console.log(`  isStreaming  : ${s.isStreaming}`);
  console.log(`  thinkingLevel: ${s.thinkingLevel}`);
  if (s.error) console.log(`  error        : ${s.error}`);
}

function streamOutput(agent: Agent) {
  return agent.subscribe((event) => {
    if (event.type === "message_update" && event.assistantMessageEvent.type === "text_delta") {
      process.stdout.write(event.assistantMessageEvent.delta);
    }
    if (event.type === "message_end" && event.message.role === "assistant") {
      process.stdout.write("\n");
    }
  });
}

// ─────────────────────────────────────────────────────────────
// 创建 Agent
// ─────────────────────────────────────────────────────────────

const agent = new Agent({
  getApiKey: () => apiKey,
  initialState: {
    systemPrompt: "你是一个销售顾问，专注于介绍产品和价格。回答简洁。",
    model,
    thinkingLevel: "off",
    tools: salesTools,
    messages: [],
    isStreaming: false,
    streamMessage: null,
    pendingToolCalls: new Set(),
  },
});

const unsubscribe = streamOutput(agent);

console.log(`使用模型: ${label}`);
console.log("═".repeat(60));

// ─────────────────────────────────────────────────────────────
// ① 读取状态：agent.state 是只读快照
// ─────────────────────────────────────────────────────────────

printState(agent, "初始化后");

// ─────────────────────────────────────────────────────────────
// ② 正常对话，积累消息历史
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 1] 销售模式 —— 用户咨询产品\n");
process.stdout.write("AI: ");
await agent.prompt("你们的专业版多少钱？包含哪些功能？");

printState(agent, "第一轮对话后");

// ─────────────────────────────────────────────────────────────
// ③ 修改配置：setSystemPrompt + setTools
//    场景：用户转接到售后支持，角色切换，但保留对话历史
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 2] 切换角色：销售 → 售后（保留历史记录）");

agent.setSystemPrompt("你是一个售后支持专员，帮助用户解决使用问题。回答简洁。");
agent.setTools(supportTools);

printState(agent, "切换角色后（历史仍在）");

console.log("\nAI: ");
await agent.prompt("我有个工单 TK-20240301，帮我查一下进度。");

// ─────────────────────────────────────────────────────────────
// ④ 修改配置：setModel
//    场景：切换到更强的模型处理复杂问题
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 3] 切换到更强模型处理复杂分析");

// 尝试切换到 M2（更强推理能力），失败则保持原模型
try {
  const strongerModel = getModel("minimax-cn", "MiniMax-M2");
  agent.setModel(strongerModel);
  console.log(`  已切换模型 → ${strongerModel.id}`);
} catch {
  console.log(`  保持原模型: ${agent.state.model.id}`);
}

// ─────────────────────────────────────────────────────────────
// ⑤ 操控消息：appendMessage —— 手动注入系统通知
//    场景：后台系统往对话注入一条提示（不通过 LLM）
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 4] 手动注入一条系统消息（appendMessage）");

const systemNotice: AgentMessage = {
  role: "user",
  content: "[系统通知] 用户账户已升级为企业版，VIP 标识已激活。",
  timestamp: Date.now(),
};
agent.appendMessage(systemNotice);

console.log(`  已注入系统通知，当前消息数: ${agent.state.messages.length}`);
console.log("\nAI: ");
await agent.prompt("我的账户现在是什么等级？");

// ─────────────────────────────────────────────────────────────
// ⑥ 操控消息：clearMessages —— 清空历史，开启新会话
//    场景：用户会话结束，新用户接入
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 5] 清空历史，开启新会话（clearMessages）");

const historyBefore = agent.state.messages.length;
agent.clearMessages();

console.log(`  清空前: ${historyBefore} 条  →  清空后: ${agent.state.messages.length} 条`);

// 配置也可以同步重置
agent.setSystemPrompt("你是一个销售顾问，专注于介绍产品和价格。回答简洁。");
agent.setTools(salesTools);

printState(agent, "清空后（新会话开始）");

console.log("\nAI: ");
await agent.prompt("你好，我想了解一下你们的产品。");

// ─────────────────────────────────────────────────────────────
// ⑦ abort + waitForIdle —— 中止正在运行的请求
//    场景：用户点击"停止"按钮
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 6] 模拟用户中止请求（abort）");

// 启动一个慢任务（不 await，让它在后台跑）
const slowTask = agent.prompt("请详细列举所有产品的完整功能清单，越详细越好。");

// 短暂等待后中止
await new Promise((r) => setTimeout(r, 300));

if (agent.state.isStreaming) {
  console.log("  [中止] 用户点击了停止按钮...");
  agent.abort();
}

// 等待 Agent 完全停止
await agent.waitForIdle();
console.log(`  中止完成，isStreaming = ${agent.state.isStreaming}`);
if (agent.state.error) {
  console.log(`  中止原因: ${agent.state.error}`);
}

// ─────────────────────────────────────────────────────────────
// ⑧ reset —— 重置所有状态（消息 + 流状态 + 错误）
// ─────────────────────────────────────────────────────────────

console.log("\n[阶段 7] 完全重置（reset）");
agent.reset();
printState(agent, "reset() 后");

// ─────────────────────────────────────────────────────────────
// 总结
// ─────────────────────────────────────────────────────────────

unsubscribe();
console.log("\n" + "═".repeat(60));
console.log("【状态管理 API 总结】");
console.log("");
console.log("  读取状态（只读）:");
console.log("    agent.state.messages      → 对话历史");
console.log("    agent.state.isStreaming   → 是否正在生成");
console.log("    agent.state.error         → 最近的错误");
console.log("");
console.log("  修改配置（运行中也可调用）:");
console.log("    agent.setSystemPrompt()   → 切换角色/职责");
console.log("    agent.setModel()          → 切换模型");
console.log("    agent.setTools()          → 切换工具集");
console.log("    agent.setThinkingLevel()  → 调整推理深度");
console.log("");
console.log("  操控消息:");
console.log("    agent.appendMessage()     → 注入消息（不触发 LLM）");
console.log("    agent.clearMessages()     → 清空历史，开新会话");
console.log("    agent.replaceMessages()   → 替换整段历史（上下文压缩）");
console.log("");
console.log("  流程控制:");
console.log("    agent.abort()             → 中止当前请求");
console.log("    agent.waitForIdle()       → 等待 Agent 完全停止");
console.log("    agent.reset()             → 重置消息+流状态+错误");
