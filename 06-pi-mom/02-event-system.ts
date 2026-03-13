/**
 * 示例 06-02: pi-mom 事件系统
 *
 * pi-mom 支持三种事件类型，通过 JSON 文件驱动：
 *
 *  1. immediate  —— 文件一出现立即触发（外部系统通知）
 *  2. one-shot   —— 指定时间触发一次（提醒）
 *  3. periodic   —— Cron 表达式周期性触发（定期检查）
 *
 * 本示例用 mock SlackBot 演示事件的创建、触发和生命周期。
 * 不需要真实 Slack，不需要 API Key。
 *
 * 运行:
 *   tsx 06-pi-mom/02-event-system.ts
 *   npm run 06:events
 */

import { existsSync, mkdirSync, readdirSync, statSync, unlinkSync, watch, writeFileSync } from "fs";
import { readFile } from "fs/promises";
import { join } from "path";
import { tmpdir } from "os";

// ─────────────────────────────────────────────────────────────
// 事件数据结构（与 packages/mom/src/events.ts 一致）
// ─────────────────────────────────────────────────────────────

interface ImmediateEvent {
  type: "immediate";
  channelId: string;
  text: string;
}

interface OneShotEvent {
  type: "one-shot";
  channelId: string;
  text: string;
  at: string; // ISO 8601 含时区偏移
}

interface PeriodicEvent {
  type: "periodic";
  channelId: string;
  text: string;
  schedule: string; // cron 语法
  timezone: string; // IANA 时区名
}

type MomEvent = ImmediateEvent | OneShotEvent | PeriodicEvent;

// ─────────────────────────────────────────────────────────────
// 模拟 SlackBot（不需要真实 Slack）
// ─────────────────────────────────────────────────────────────

interface SlackEvent {
  channelId: string;
  text: string;
  eventFile?: string;
  eventType?: string;
}

class MockSlackBot {
  private receivedEvents: Array<{ time: string; event: SlackEvent }> = [];

  async sendEvent(event: SlackEvent): Promise<void> {
    const time = new Date().toISOString().slice(11, 23);
    this.receivedEvents.push({ time, event });
    console.log(`\n[Slack ${time}] 频道 #${event.channelId} 收到事件:`);
    console.log(`  来源: ${event.eventFile ?? "(直接触发)"} [${event.eventType ?? "?"}]`);
    console.log(`  内容: ${event.text}`);
    console.log(`  → Agent 开始处理...`);
  }

  getSummary() {
    return this.receivedEvents;
  }
}

// ─────────────────────────────────────────────────────────────
// 简化版 EventsWatcher（与 packages/mom/src/events.ts 逻辑一致）
// ─────────────────────────────────────────────────────────────

const DEBOUNCE_MS = 100;

class SimpleEventsWatcher {
  private timers   = new Map<string, NodeJS.Timeout>();
  private cronJobs = new Map<string, NodeJS.Timeout>(); // 用 setInterval 模拟 cron
  private debounce = new Map<string, NodeJS.Timeout>();
  private watcher: ReturnType<typeof watch> | null = null;
  private known    = new Set<string>();
  private startTime = Date.now();

  constructor(
    private eventsDir: string,
    private slack: MockSlackBot,
  ) {}

  start(): void {
    mkdirSync(this.eventsDir, { recursive: true });
    console.log(`\n[EventsWatcher] 开始监听目录: ${this.eventsDir}`);

    // 扫描已有文件
    this.scanExisting();

    // 监听新文件
    this.watcher = watch(this.eventsDir, (_type, filename) => {
      if (!filename?.endsWith(".json")) return;
      const existing = this.debounce.get(filename);
      if (existing) clearTimeout(existing);
      this.debounce.set(filename, setTimeout(() => {
        this.debounce.delete(filename);
        this.handleFileChange(filename);
      }, DEBOUNCE_MS));
    });
  }

  stop(): void {
    this.watcher?.close();
    for (const t of this.timers.values()) clearTimeout(t);
    for (const t of this.cronJobs.values()) clearInterval(t);
    for (const t of this.debounce.values()) clearTimeout(t);
    console.log("[EventsWatcher] 已停止");
  }

  private scanExisting(): void {
    const files = readdirSync(this.eventsDir).filter((f) => f.endsWith(".json"));
    for (const f of files) {
      this.known.add(f);
      this.processEvent(f).catch(console.error);
    }
    console.log(`[EventsWatcher] 扫描到 ${files.length} 个已有事件文件`);
  }

  private async handleFileChange(filename: string): Promise<void> {
    const filePath = join(this.eventsDir, filename);
    if (!existsSync(filePath)) {
      // 文件被删除 — 取消对应的调度
      if (this.timers.has(filename)) {
        clearTimeout(this.timers.get(filename)!);
        this.timers.delete(filename);
        console.log(`[EventsWatcher] 事件已取消: ${filename}`);
      }
      if (this.cronJobs.has(filename)) {
        clearInterval(this.cronJobs.get(filename)!);
        this.cronJobs.delete(filename);
        console.log(`[EventsWatcher] 周期任务已取消: ${filename}`);
      }
      this.known.delete(filename);
      return;
    }
    if (this.known.has(filename)) return; // 已处理
    this.known.add(filename);
    await this.processEvent(filename);
  }

  private async processEvent(filename: string): Promise<void> {
    const filePath = join(this.eventsDir, filename);
    let event: MomEvent;
    try {
      const raw = await readFile(filePath, "utf-8");
      event = JSON.parse(raw) as MomEvent;
    } catch {
      console.error(`[EventsWatcher] 解析失败: ${filename}`);
      return;
    }

    console.log(`\n[EventsWatcher] 处理事件文件: ${filename} (type=${event.type})`);

    if (event.type === "immediate") {
      // 立即触发并删除文件
      unlinkSync(filePath);
      this.known.delete(filename);
      await this.slack.sendEvent({ channelId: event.channelId, text: event.text, eventFile: filename, eventType: "immediate" });

    } else if (event.type === "one-shot") {
      const targetTime = new Date(event.at).getTime();
      const delay      = targetTime - Date.now();
      if (delay <= 0) {
        // 过期的一次性事件也立即触发
        console.log(`  [one-shot] 已过期，立即触发`);
        unlinkSync(filePath);
        this.known.delete(filename);
        await this.slack.sendEvent({ channelId: event.channelId, text: event.text, eventFile: filename, eventType: "one-shot(expired)" });
      } else {
        console.log(`  [one-shot] 将在 ${(delay / 1000).toFixed(1)} 秒后触发`);
        const timer = setTimeout(async () => {
          this.timers.delete(filename);
          if (existsSync(filePath)) unlinkSync(filePath);
          this.known.delete(filename);
          await this.slack.sendEvent({ channelId: event.channelId, text: event.text, eventFile: filename, eventType: "one-shot" });
        }, delay);
        this.timers.set(filename, timer);
      }

    } else if (event.type === "periodic") {
      // 用 setInterval 模拟 cron（真实实现用 croner 库）
      // 这里为演示方便，每 3 秒触发一次
      const intervalMs = 3000;
      console.log(`  [periodic] schedule="${event.schedule}" → 演示模式: 每 ${intervalMs / 1000} 秒触发`);
      const interval = setInterval(async () => {
        if (!existsSync(filePath)) {
          clearInterval(this.cronJobs.get(filename)!);
          this.cronJobs.delete(filename);
          return;
        }
        await this.slack.sendEvent({ channelId: event.channelId, text: event.text, eventFile: filename, eventType: "periodic" });
      }, intervalMs);
      this.cronJobs.set(filename, interval);
    }
  }
}

// ─────────────────────────────────────────────────────────────
// 主演示程序
// ─────────────────────────────────────────────────────────────

const demoDir   = join(tmpdir(), "mom-events-demo");
const eventsDir = join(demoDir, "events");

const slack   = new MockSlackBot();
const watcher = new SimpleEventsWatcher(eventsDir, slack);

console.log("═".repeat(60));
console.log("【pi-mom 事件系统演示】");
console.log("═".repeat(60));

watcher.start();

// ── 延迟写入各类型事件文件 ──

// 1. 立即触发事件（1 秒后写入）
setTimeout(() => {
  console.log("\n>>> 写入 immediate 事件文件...");
  const event: ImmediateEvent = {
    type: "immediate",
    channelId: "general",
    text: "GitHub CI 构建失败：main 分支 #1234 构建红灯，请立即查看",
  };
  writeFileSync(join(eventsDir, "ci-failure-1234.json"), JSON.stringify(event, null, 2));
}, 1000);

// 2. 一次性提醒（2 秒后触发，触发时间设为 3 秒后）
setTimeout(() => {
  console.log("\n>>> 写入 one-shot 事件文件（3 秒后触发）...");
  const triggerTime = new Date(Date.now() + 3000).toISOString().replace("Z", "+08:00").slice(0, 22) + ":00";
  const event: OneShotEvent = {
    type: "one-shot",
    channelId: "dev",
    text: "提醒：Sprint 评审会议 15 分钟后开始，请确认你的演示内容已就绪",
    at: triggerTime,
  };
  writeFileSync(join(eventsDir, "sprint-review-reminder.json"), JSON.stringify(event, null, 2));
}, 2000);

// 3. 周期性事件（3 秒后写入，每 3 秒触发一次）
setTimeout(() => {
  console.log("\n>>> 写入 periodic 事件文件（每 3 秒触发一次）...");
  const event: PeriodicEvent = {
    type: "periodic",
    channelId: "general",
    text: "定期检查：扫描未处理的 Slack 消息并汇总，无需上报时回复 [SILENT]",
    schedule: "0 9 * * 1-5",  // 真实：每周一到五早 9 点
    timezone: "Asia/Shanghai",
  };
  writeFileSync(join(eventsDir, "daily-inbox-check.json"), JSON.stringify(event, null, 2));
}, 3000);

// 4. 取消周期事件（11 秒后删除文件）
setTimeout(() => {
  const file = join(eventsDir, "daily-inbox-check.json");
  if (existsSync(file)) {
    console.log("\n>>> 删除 periodic 事件文件（取消任务）...");
    unlinkSync(file);
  }
}, 11000);

// 5. 程序总结并退出
setTimeout(() => {
  watcher.stop();

  console.log("\n" + "═".repeat(60));
  console.log("【事件系统总结】");
  console.log("─".repeat(60));
  console.log(`
事件文件驱动设计的优势：

  immediate  → 外部脚本/Webhook 写入 JSON 文件 → 即时通知 Agent
              文件触发后自动删除，避免重复触发

  one-shot   → Agent 自己创建提醒文件 → 定时唤醒自身
              触发后自动删除，实现"一次性闹钟"

  periodic   → Cron 表达式驱动 → 定期巡检/汇报
              持久存在，直到手动删除（或 Agent 自己 rm）

[SILENT] 响应：
  周期事件触发后若无异常，Agent 回复 [SILENT]
  → SlackBot 检测到 [SILENT] → 删除"正在处理..."消息
  → 不向频道发送任何内容（避免噪音）

事件文件位置：
  <workspace>/events/<unique-name>.json
  使用唯一文件名（加时间戳或随机后缀）避免冲突
`);

  const summary = slack.getSummary();
  console.log(`共触发了 ${summary.length} 次 Slack 事件`);
  process.exit(0);
}, 14000);
