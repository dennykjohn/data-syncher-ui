import { describe, expect, it } from "vitest";

import {
  WS_CLOSE_FORBIDDEN,
  WS_CLOSE_NORMAL,
  WS_CLOSE_UNAUTHENTICATED,
  shouldReconnectAfterWebSocketClose,
} from "@/helpers/websocket";

function closeEvent(code: number): CloseEvent {
  return { code } as CloseEvent;
}

describe("shouldReconnectAfterWebSocketClose", () => {
  it("does not reconnect on normal close", () => {
    expect(
      shouldReconnectAfterWebSocketClose(closeEvent(WS_CLOSE_NORMAL)),
    ).toBe(false);
  });

  it("does not reconnect on auth or tenant denial codes", () => {
    expect(
      shouldReconnectAfterWebSocketClose(closeEvent(WS_CLOSE_UNAUTHENTICATED)),
    ).toBe(false);
    expect(
      shouldReconnectAfterWebSocketClose(closeEvent(WS_CLOSE_FORBIDDEN)),
    ).toBe(false);
  });

  it("reconnects on abnormal disconnects", () => {
    expect(shouldReconnectAfterWebSocketClose(closeEvent(1006))).toBe(true);
    expect(shouldReconnectAfterWebSocketClose(closeEvent(1011))).toBe(true);
  });
});
