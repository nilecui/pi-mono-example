/**
 * 示例 03-01: Hello TUI
 *
 * 演示如何用 pi-tui 创建终端 UI，包含：
 * - 自定义 Component（实现 render + handleInput + invalidate）
 * - TUI 的启动/停止流程
 * - 定时刷新（计时器）
 * - 键盘输入处理
 *
 * 运行:
 *   tsx 03-pi-tui/01-hello-tui.ts
 *   按 Q 键或 Ctrl+C 退出
 */

import { TUI, ProcessTerminal, visibleWidth, truncateToWidth, type Component } from "@mariozechner/pi-tui";

// ① 实现 Component 接口
class HelloComponent implements Component {
  private count = 0;
  private startTime = Date.now();

  /**
   * render(width) 必须确保每行的 visibleWidth <= width
   * 中文字符是双宽（每字 2 列），必须用 visibleWidth() 度量、truncateToWidth() 裁剪
   */
  render(width: number): string[] {
    const elapsed = ((Date.now() - this.startTime) / 1000).toFixed(1);
    const innerWidth = width - 2; // 去掉左右边框各 1 列

    // 构造一行内容：左边框 + 内容（补空格填满 innerWidth 列）+ 右边框
    function boxLine(content: string): string {
      const truncated = truncateToWidth(content, innerWidth);
      const vw = visibleWidth(truncated);
      const pad = Math.max(0, innerWidth - vw);
      return `│${truncated}${" ".repeat(pad)}│`;
    }

    // 进度条：innerWidth 里去掉 "  进度: [" 和 "]" 的占位
    const prefix = "  进度: [";
    const prefixVw = visibleWidth(prefix);
    const barMax = Math.max(1, innerWidth - prefixVw - 1); // -1 for "]"
    const barLen = this.count % (barMax + 1);
    const bar = "█".repeat(barLen);

    const sep = "─".repeat(Math.max(0, width - 2));

    return [
      `┌${sep}┐`,
      boxLine("  Hello, pi-tui!"),
      boxLine(`  运行时间: ${elapsed}s`),
      boxLine(`  刷新次数: ${this.count}`),
      boxLine(`${prefix}${bar}]`),
      `└${sep}┘`,
      "",
      "  操作: [Q / Ctrl+C] 退出  [R] 重置计数",
    ];
  }

  handleInput(data: string): void {
    if (data === "r" || data === "R") {
      this.count = 0;
      this.startTime = Date.now();
    }
  }

  invalidate(): void {}

  tick(): void {
    this.count++;
  }
}

// ② 创建终端和 TUI
const terminal = new ProcessTerminal();
const tui = new TUI(terminal);
const hello = new HelloComponent();
tui.addChild(hello);
tui.setFocus(hello);

// ③ 启动 TUI
tui.start();

// ④ 全局退出键
tui.addInputListener((data: string) => {
  if (data === "q" || data === "Q" || data === "\x03") {
    clearInterval(timer);
    tui.stop();
    terminal.stop();
    process.exit(0);
  }
  return undefined;
});

// ⑤ 定时刷新
const timer = setInterval(() => {
  hello.tick();
  tui.requestRender();
}, 200);
