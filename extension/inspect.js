import axe from "axe-core";
async function inspect() {
  const nav = performance.getEntriesByType("navigation")[0];
  const files = performance.getEntriesByType("resource");
  const { violations } = await axe.run(document, {
    resultTypes: ["violations"],
  });
  return {
    load: nav?.loadEventEnd || 0,
    requests: files.length,
    slow: files.filter((x) => x.duration > 1000).length,
    elements: document.querySelectorAll("*").length,
    issues: violations.map((v) => ({
      message: v.help,
      count: v.nodes.length,
      severity: v.impact,
      selector: v.nodes[0]?.target[0],
    })),
  };
}
globalThis.pagepulseResult = inspect();
