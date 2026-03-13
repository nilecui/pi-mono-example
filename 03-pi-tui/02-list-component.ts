/**
 * 示例 03-02: 内置组件 —— SelectList + Text
 *
 * 演示 pi-tui SelectList 和 Text 内置组件的使用方式。
 *
 * 运行:
 *   tsx 03-pi-tui/02-list-component.ts
 *   ↑↓ 选择，Enter 确认，Q 退出
 *
 * 注意: TUI 需要真实终端（TTY）。
 */

import {
  TUI,
  ProcessTerminal,
  SelectList,
  Text,
  Container,
  type SelectItem,
  type SelectListTheme,
} from "@mariozechner/pi-tui";

// ① 列表数据
const items: SelectItem[] = [
  { label: "Anthropic Claude",  value: "anthropic",  description: "Claude Haiku / Sonnet / Opus" },
  { label: "Google Gemini",     value: "google",     description: "Gemini 2.0 Flash / Pro" },
  { label: "OpenAI GPT",        value: "openai",     description: "GPT-4o / GPT-4o Mini" },
  { label: "MiniMax",           value: "minimax-cn", description: "MiniMax-M2 / M2.5" },
  { label: "DeepSeek",          value: "deepseek",   description: "DeepSeek-V3 / R1" },
];

// ② SelectList 主题（必须显式传入，无默认值）
const listTheme: SelectListTheme = {
  selectedPrefix: (t) => t,
  selectedText:   (t) => `\x1b[32m${t}\x1b[0m`,  // 选中: 绿色
  description:    (t) => `\x1b[90m${t}\x1b[0m`,  // 描述: 灰色
  scrollInfo:     (t) => `\x1b[90m${t}\x1b[0m`,  // 滚动提示: 灰色
  noMatch:        (t) => `\x1b[31m${t}\x1b[0m`,  // 无匹配: 红色
};

// ③ 组件
//    Text 构造: (text, paddingX, paddingY)
const title  = new Text("  选择你的 AI Provider:", 0, 0);
const status = new Text("  尚未选择，使用 ↑↓ 选择，Enter 确认，Q 退出", 0, 0);

//    SelectList 构造: (items, maxVisible, theme)
const list = new SelectList(items, 8, listTheme);

// ④ Container 垂直排列组件
const container = new Container();
container.addChild(title);
container.addChild(list);
container.addChild(new Text("", 0, 0)); // 空行
container.addChild(status);

// ⑤ TUI 启动
const terminal = new ProcessTerminal();
const tui = new TUI(terminal);
tui.addChild(container);
tui.setFocus(list);
tui.start();

// ⑥ 选择事件（属性赋值，不是方法调用）
list.onSelect = (item: SelectItem) => {
  status.setText(`  已选择: ${item.label} (${item.value})  — 1 秒后退出`);
  tui.requestRender();

  setTimeout(() => {
    tui.stop();
    terminal.stop();
    console.log(`\n你选择了: ${item.label} (${item.value})`);
    process.exit(0);
  }, 1000);
};

// ⑦ 全局退出键
tui.addInputListener((data: string) => {
  if (data === "q" || data === "Q" || data === "\x03") {
    tui.stop();
    terminal.stop();
    process.exit(0);
  }
  return undefined;
});
