const LOG_COLORS = {
  info: "#ffc857",
  error: "#ff927a",
  warn: "#ffb070",
  log: "#a9c4bb",
};

const logImpl = (
  type: "log" | "info" | "warn" | "error",
  ...text: unknown[]
) => {
  console[type](
    "%cLive BE",
    `background: ${LOG_COLORS[type]}; color: #000; padding: 0 4px;border-radius: 4px;font-weight: bold;`,
    ...text,
  );
};

export default {
  log: (...text: unknown[]) => logImpl("log", ...text),
  info: (...text: unknown[]) => logImpl("info", ...text),
  warn: (...text: unknown[]) => logImpl("warn", ...text),
  error: (...text: unknown[]) => logImpl("error", ...text),
};
