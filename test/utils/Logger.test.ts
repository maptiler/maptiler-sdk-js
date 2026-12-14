import { describe, it, expect, vi, beforeEach, afterEach, type MockInstance } from "vitest";

import { config } from "../../src/config";
import { Logger, getDefaultLogLevel, getLogLevel, resetLogCounts } from "../../src/utils/Logger";

describe("Logger", () => {
  let log: MockInstance<typeof console.log>;
  let info: MockInstance<typeof console.info>;
  let warn: MockInstance<typeof console.warn>;
  let error: MockInstance<typeof console.error>;

  beforeEach(() => {
    resetLogCounts();
    config.logLevel = "debug";
    log = vi.spyOn(console, "log").mockImplementation(() => undefined);
    info = vi.spyOn(console, "info").mockImplementation(() => undefined);
    warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    error = vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    config.logLevel = undefined;
    config.logStackTraces = false;
    vi.restoreAllMocks();
  });

  describe("format", () => {
    it("prefixes the message with the SDK, the level and the scope", () => {
      new Logger("Module").warn("Hey! I'm warning you");
      expect(warn).toHaveBeenCalledWith("[MapTiler][WARN][Module]: Hey! I'm warning you");
    });

    it("adds the nested scopes", () => {
      new Logger("Module").scope("doSomething()").error("Failed");
      expect(error).toHaveBeenCalledWith("[MapTiler][ERROR][Module][doSomething()]: Failed");
    });

    it("passes the other arguments to the console", () => {
      const err = new Error("cause");
      new Logger("Module").error("Failed", err, 42);
      expect(error).toHaveBeenCalledWith("[MapTiler][ERROR][Module]: Failed", err, 42);
    });

    it("logs each level with the matching console method, and debug with console.log", () => {
      const logger = new Logger("Module");
      logger.debug("d");
      logger.info("i");
      logger.warn("w");
      logger.error("e");
      expect(log).toHaveBeenCalledWith("[MapTiler][DEBUG][Module]: d");
      expect(info).toHaveBeenCalledWith("[MapTiler][INFO][Module]: i");
      expect(warn).toHaveBeenCalledWith("[MapTiler][WARN][Module]: w");
      expect(error).toHaveBeenCalledWith("[MapTiler][ERROR][Module]: e");
    });
  });

  describe("levels", () => {
    it("defaults to warn in the test environment", () => {
      config.logLevel = undefined;
      expect(getDefaultLogLevel()).toBe("warn");
      expect(getLogLevel()).toBe("warn");
    });

    it("does not log the messages under config.logLevel", () => {
      config.logLevel = "warn";
      const logger = new Logger("Module");
      logger.debug("d");
      logger.info("i");
      logger.warn("w");
      logger.error("e");
      expect(log).not.toHaveBeenCalled();
      expect(info).not.toHaveBeenCalled();
      expect(warn).toHaveBeenCalledTimes(1);
      expect(error).toHaveBeenCalledTimes(1);
    });

    it("logs nothing when silent", () => {
      config.logLevel = "silent";
      new Logger("Module").error("e");
      expect(error).not.toHaveBeenCalled();
    });
  });

  describe("once", () => {
    it("logs a message only one time", () => {
      const logger = new Logger("Module");
      for (let i = 0; i < 5; i++) logger.once().warn("Texture is undefined");
      expect(warn).toHaveBeenCalledTimes(1);
      expect(warn).toHaveBeenCalledWith("[MapTiler][WARN][Module]: Texture is undefined");
    });

    it("counts different messages separately", () => {
      const logger = new Logger("Module");
      logger.once().warn("a");
      logger.once().warn("b");
      logger.once().warn("a");
      expect(warn).toHaveBeenCalledTimes(2);
    });

    it("counts the same message in different scopes separately", () => {
      new Logger("A").once().warn("a");
      new Logger("B").once().warn("a");
      expect(warn).toHaveBeenCalledTimes(2);
    });

    it("uses the key, when given, to identify the message", () => {
      const logger = new Logger("Module");
      logger.once("zoom").warn("zoom is 1");
      logger.once("zoom").warn("zoom is 2");
      expect(warn).toHaveBeenCalledTimes(1);
    });

    it("counts the message even when the level does not log it", () => {
      config.logLevel = "error";
      const logger = new Logger("Module");
      logger.once().warn("a");
      config.logLevel = "warn";
      logger.once().warn("a");
      expect(warn).not.toHaveBeenCalled();
    });
  });

  describe("limit", () => {
    it("logs a message up to the limit, then says that no more will be logged", () => {
      const logger = new Logger("crazyModule");
      for (let i = 0; i < 25; i++) logger.limit(20).warn("Texture initiation has been called");
      expect(warn).toHaveBeenCalledTimes(21);
      expect(warn).toHaveBeenLastCalledWith("[MapTiler][WARN][crazyModule]: Texture initiation has been called (logged 20 times, no more will be logged)");
    });
  });

  describe("stack", () => {
    it("does not add the stack by default", () => {
      new Logger("Module").warn("w");
      expect(warn.mock.calls[0]).toHaveLength(1);
    });

    it("adds the stack, from the code that called the logger, with withStack()", () => {
      function callerOfTheLogger() {
        new Logger("Module").withStack().warn("w", 1);
      }
      callerOfTheLogger();

      const [message, arg, stack] = warn.mock.calls[0] as [string, number, string];
      expect(message).toBe("[MapTiler][WARN][Module]: w");
      expect(arg).toBe(1);
      expect(stack).toMatch(/^\nStack:\n/);
      expect(stack.split("\n")[2]).toContain("callerOfTheLogger");
    });

    it("adds the stack to all the messages with config.logStackTraces", () => {
      config.logStackTraces = true;
      new Logger("Module").error("e");
      expect(error.mock.calls[0][1]).toMatch(/^\nStack:\n/);
    });
  });
});
