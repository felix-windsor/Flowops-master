import React from "react";
import arcoReactDom from "@arco-design/web-react/lib/_util/react-dom.js";

const { callbackOriginRef } = arcoReactDom;
const originalError = console.error;
const capturedErrors = [];

try {
  console.error = (...args) => capturedErrors.push(args.map(String).join(" "));
  callbackOriginRef(React.createElement("div", { ref: () => {} }), {});
} finally {
  console.error = originalError;
}

const refWarnings = capturedErrors.filter((message) =>
  message.includes("Accessing element.ref was removed in React 19")
);

if (refWarnings.length > 0) {
  console.error(`Arco React 19 ref compatibility check failed with ${refWarnings.length} warning(s).`);
  process.exit(1);
}

console.log(`Arco React ${React.version} ref compatibility check passed.`);
