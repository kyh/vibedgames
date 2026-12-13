import { widthOf } from "tui";

const tint = (code: number, value: string) =>
  process.stdout.isTTY ? `\u001B[${code}m${value}\u001B[39m` : value;

const write = (line: string) => {
  process.stdout.write(`${line}\n`);
};

const writeError = (line: string) => {
  process.stderr.write(`${line}\n`);
};

const box = (message: string) => {
  const lines = message.split("\n");
  const width = Math.max(...lines.map((line) => widthOf(line)));
  const rule = "─".repeat(width + 2);

  write("");
  write(`╭${rule}╮`);

  for (const line of lines) {
    write(`│ ${line}${" ".repeat(width - widthOf(line))} │`);
  }

  write(`╰${rule}╯`);
  write("");
};

/** The factory's console output: a mark and a colour for each kind of line, and a boxed note. */
export const log = {
  box,
  error: (message: string) => {
    writeError(`${tint(31, "✖")} ${message}`);
  },
  info: (message: string) => {
    write(`${tint(36, "ℹ")} ${message}`);
  },
  log: write,
  start: (message: string) => {
    write(`${tint(35, "◐")} ${message}`);
  },
  success: (message: string) => {
    write(`${tint(32, "✔")} ${message}`);
  },
  warn: (message: string) => {
    writeError(`${tint(33, "⚠")} ${message}`);
  },
};
