function formatLog(
  level: string,
  agent: string,
  message: string,
  data?: Record<string, unknown>,
) {
  const entry = {
    level,
    agent,
    message,
    timestamp: new Date().toISOString(),
    ...data,
  };
  return JSON.stringify(entry);
}

export const log = {
  info(agent: string, message: string, data?: Record<string, unknown>) {
    console.log(formatLog("info", agent, message, data));
  },

  warn(agent: string, message: string, data?: Record<string, unknown>) {
    console.warn(formatLog("warn", agent, message, data));
  },

  error(agent: string, error: unknown, context?: Record<string, unknown>) {
    const err = error instanceof Error ? error : new Error(String(error));
    console.error(
      formatLog("error", agent, err.message, {
        stack: err.stack,
        ...context,
      }),
    );
  },
};
