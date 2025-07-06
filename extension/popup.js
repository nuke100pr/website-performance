const run = document.querySelector("#run"),
  status = document.querySelector("p"),
  list = document.querySelector("ul"),
  footer = document.querySelector("footer");
run.onclick = async () => {
  run.disabled = true;
  footer.hidden = true;
  list.replaceChildren();
  status.textContent = "Checking the current document…";
  try {
    const [tab] = await chrome.tabs.query({
      active: true,
      currentWindow: true,
    });
    const url = new URL(tab.url);
    if (!["https:", "http:"].includes(url.protocol)) throw Error();
    const target = { tabId: tab.id };
    await chrome.scripting.executeScript({ target, files: ["inspect.js"] });
    const [{ result: r }] = await chrome.scripting.executeScript({
      target,
      func: () => globalThis.pagepulseResult,
    });
    status.textContent =
      "Current navigation · " +
      (r.load ? Math.round(r.load) + " ms" : "still loading") +
      " · " +
      r.requests +
      " recorded resources (" +
      r.slow +
      " over 1 s) · " +
      r.elements +
      " elements · " +
      r.issues.length +
      " accessibility checks failed";
    for (const x of r.issues) {
      const li = document.createElement("li");
      li.textContent = x.message + " · " + x.severity + " (" + x.count + ")";
      if (typeof x.selector === "string") {
        const button = document.createElement("button");
        button.textContent = "Highlight first";
        button.onclick = () =>
          chrome.scripting
            .executeScript({
              target,
              args: [x.selector],
              func: (selector) => {
                const el = document.querySelector(selector);
                if (!el) return;
                el.scrollIntoView({ block: "center" });
                el.animate(
                  [
                    { outline: "5px solid #ff2060" },
                    { outline: "5px solid #ff2060" },
                  ],
                  3500,
                );
              },
            })
            .catch(
              () =>
                (status.textContent = "Run the check again after navigating."),
            );
        li.append(button);
      }
      list.append(li);
    }
    footer.hidden = false;
    document.querySelector("#open").onclick = () =>
      chrome.tabs.create({
        url: DASHBOARD + "/?url=" + encodeURIComponent(url.origin),
      });
  } catch {
    status.textContent =
      "Cannot inspect this tab. Open a regular webpage and try again.";
  } finally {
    run.disabled = false;
  }
};
