import { afterEach, expect } from "vitest";
import { resetLogCounts } from "./src/utils/Logger";
import ImageData from "@canvas/image-data";
// @ts-expect-error: Global type missing
global.ImageData = ImageData;


// this is to prevent tests failing because of floating point differences
// between different CI and local
expect.addSnapshotSerializer({
  serialize(val, config, indentation, depth, refs, printer) {
    if (typeof val === 'number') {
      return val.toFixed(10)
    }
    return printer(val, config, indentation, depth, refs)
  },
  test(val) {
    return typeof val === 'number'
  },
})
// the messages logged only once are counted for the whole SDK, so each test starts with no message logged
afterEach(() => {
  resetLogCounts();
});
