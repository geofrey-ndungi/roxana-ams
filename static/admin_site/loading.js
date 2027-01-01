/*
 * Shows that the next page is on its way. Every page of the admin site is a new one
 * from the server, and until it arrives the browser leaves the old one on screen,
 * which looks frozen.
 *
 * Another page: a skeleton of it. The same list with another filter: the list gets
 * lighter. Saving: the button turns. A browser without the Navigation API goes on as
 * before.
 */
(() => {
  // Unfold hides a page until Alpine has started, which was a white flash after
  // every click. This shows it at once: in the right theme, with the menu, and
  // without the parts that open later.
  const root = document.documentElement;
  const setting = localStorage.getItem("_x_adminTheme") ?? '"auto"';
  const isDark =
    setting === '"dark"' ||
    (setting === '"auto"' && matchMedia("(prefers-color-scheme: dark)").matches);
  const hasMenu = innerWidth > 1280 && localStorage.getItem("sidebarOpen") !== "0";
  const early = [isDark ? "dark" : "light", "rx-starting", ...(hasMenu ? ["rx-menu"] : [])];
  if (root.hasAttribute("x-cloak")) {
    root.classList.add(...early);
    root.removeAttribute("x-cloak");
    // Alpine only takes away a theme that it has put there itself
    document.addEventListener("alpine:init", () => root.classList.remove(early[0]));
    document.addEventListener("alpine:initialized", () =>
      root.classList.remove("rx-starting", "rx-menu"),
    );
  }

  // A page that is faster than this doesn't flash
  const WAIT = 120;

  let timer = null;
  let undo = []; // puts the page back, for when the person stays on it
  let pressed = null; // the button that sent the form

  const stop = () => {
    clearTimeout(timer);
    timer = null;
    pressed = null;
    undo.reverse().forEach((back) => back());
    undo = [];
  };

  const addClass = (element, ...names) => {
    const added = names.filter((name) => !element.classList.contains(name));
    element.classList.add(...added);
    undo.push(() => element.classList.remove(...added));
  };

  const showProgress = () => {
    const bar = document.createElement("div");
    bar.className = "rx-progress";
    bar.setAttribute("role", "status");
    bar.setAttribute("aria-label", "Loading");
    document.body.append(bar);
    undo.push(() => bar.remove());
  };

  const repeat = (count, html) => html.repeat(count);
  const ROW = '<div class="is-row"><i></i><i></i><i></i><i></i></div>';
  const TOOLS = '<div class="is-tools"><i></i><i></i></div>';
  const FIELD = '<div class="is-field"><i></i><i></i></div>';

  // /admin/ is the front page, /admin/academics/term/ a list, and longer a form
  const skeletonOf = (path) => {
    const depth = path.split("/").filter(Boolean).length;
    return depth <= 3 ? TOOLS + repeat(12, ROW) : repeat(8, FIELD);
  };

  const showSkeleton = (path, title) => {
    const main = document.getElementById("main");
    const top = window.scrollY;
    const skeleton = document.createElement("div");
    skeleton.className = "rx-skeleton";
    skeleton.setAttribute("aria-hidden", "true");
    skeleton.innerHTML = `<h1><i></i></h1>${skeletonOf(path)}`;
    if (title) skeleton.querySelector("h1").textContent = title;
    main.append(skeleton);
    undo.push(() => {
      skeleton.remove();
      window.scrollTo(0, top);
    });
    addClass(document.body, "rx-leaving");
    window.scrollTo(0, 0);
  };

  // The menu answers at once, without waiting
  const chooseInMenu = (url) => {
    const links = [...document.querySelectorAll("#nav-sidebar-apps a[href]")];
    const chosen = links.find((link) => link.href === url.href);
    if (!chosen) return "";
    links
      .filter((link) => link !== chosen && link.classList.contains("active"))
      .forEach((link) => {
        link.classList.remove("active");
        undo.push(() => link.classList.add("active"));
      });
    addClass(chosen, "active");
    return chosen.querySelector("span:not(.material-symbols-outlined)")?.textContent.trim();
  };

  window.navigation?.addEventListener("navigate", (event) => {
    const url = new URL(event.destination.url);
    if (
      event.hashChange ||
      event.destination.sameDocument ||
      event.downloadRequest !== null ||
      url.origin !== location.origin
    )
      return;

    const button = pressed;
    stop();
    const sends = Boolean(event.formData);
    const main = document.querySelector(".rx-bar") && document.getElementById("main");
    const title = main && !sends ? chooseInMenu(url) : "";

    timer = setTimeout(() => {
      showProgress();
      if (sends) {
        if (button?.matches("button")) {
          const { color } = getComputedStyle(button);
          button.style.setProperty("--rx-busy", color);
          addClass(button, "rx-busy");
        }
      } else if (main && url.pathname !== location.pathname) {
        showSkeleton(url.pathname, title);
      } else {
        addClass(document.body, "rx-waiting");
      }
    }, WAIT);
  });

  window.addEventListener("submit", (event) => {
    if (event.defaultPrevented) return;
    // A second press would save it twice
    if (document.querySelector(".rx-busy")) event.preventDefault();
    else pressed = event.submitter;
  });

  // The browser stops loading on Escape, and can bring an old page back as it was
  window.addEventListener("keydown", (event) => {
    if (event.key === "Escape") stop();
  });
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) stop();
  });

  // The window for adding a teacher to a class, and others like it, only opens once
  // it has loaded
  window.addEventListener(
    "click",
    (event) => {
      if (!event.target.closest?.("a.related-widget-wrapper-link[href], a.related-lookup"))
        return;
      stop();
      timer = setTimeout(showProgress, WAIT);
    },
    true,
  );
  document.addEventListener(
    "load",
    (event) => {
      if (event.target.matches?.("iframe.related-modal-frame")) stop();
    },
    true,
  );
})();
